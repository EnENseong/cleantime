-- 11-3A: 포인트 순환 개편 — 가입 보상·제작자 첫 승인 보상·무료 팩 이용 보상·판매 적립·모의 충전.
--
-- 기존 구조의 문제
--   1) 판매 수익 80%는 purchases.creator_points에 ‘기록’만 되고 제작자 지갑에는 들어가지 않았다(개편 전 판매 2건).
--   2) 원장(point_ledger)은 grant·purchase 두 종류뿐이고, 같은 사건의 중복 지급을 막는 일반 키가 없었다.
--   3) 잔액이 바뀌는 곳마다 지갑 갱신·원장 기록을 따로 적어, 둘이 어긋날 여지가 있었다.
--
-- 이번 구조
--   - 잔액이 바뀌는 모든 일은 내부 함수 point_post() 하나를 거친다:
--       지갑 행 잠금 → 원장 한 줄(사건 키 event_key 유일, 거래 후 잔액) → 지갑 잔액. 호출한 거래와 같은 트랜잭션이라
--       원래 거래(구매·등록·완료·승인)가 실패하면 지급도 함께 취소된다.
--   - 같은 사건은 event_key로 한 번만: signup:<회원> · first_approval:<제작자> · free_add:<팩>:<회원>
--     · free_complete:<팩>:<회원> · purchase:<구매> · sale:<구매> · charge:<회원>:<요청> · grant:<회원>(시연 지급).
--     키가 일정 ID가 아니라 (팩, 회원)이라 일정 삭제·보관·복구·재등록 뒤에도 다시 지급되지 않는다.
--   - 개편 전에 이미 일어난 일(가입·승인·무료 팩 이용·판매)은 point_reward_legacy에 키를 넣어 소급 지급하지 않는다.
--   - 지급 금액·대상은 DB 함수 안의 상수와 DB가 읽은 팩·구매 행에서만 나온다(요청 값으로 정하지 않는다).
--
-- 앱 호환: 공개 RPC의 이름·인자·반환 형식은 그대로다. my_sales()만 열 하나(credited_points)를 더 돌려준다.
-- 기존 구매·판매·일정·완료 기록은 바꾸지 않는다. 묶음 가격 변경(2,500 → 500P)은 운영 SQL로 따로 한다.

---------------------------------------------------------------------------
-- 1. 원장 확장
---------------------------------------------------------------------------

alter table public.point_ledger
  -- 같은 사건을 한 번만 반영하는 키(중복 지급·중복 차감 차단의 기준)
  add column event_key text,
  -- 근거가 된 공개 팩(구매·판매·무료 팩 보상·첫 승인)
  add column pack_id text references public.packs (id),
  -- 지급을 일으킨 회원(무료 팩 이용자·구매자). 기록 보존을 위해 외래 키를 두지 않고, 회원에게 열지 않는다(열 권한)
  add column actor_id uuid,
  -- 이 거래 직후의 잔액(내역 화면·대조용)
  add column balance_after integer;

-- 기존 행(시연 지급 grant·구매 purchase): 사건 키·팩·거래 후 잔액을 채운다(금액·시각·사유는 그대로)
update public.point_ledger l
set event_key = case l.kind when 'grant' then 'grant:' || l.user_id else 'purchase:' || l.purchase_id end;
update public.point_ledger l set pack_id = b.pack_id from public.purchases b where b.id = l.purchase_id;
update public.point_ledger l
set balance_after = x.running
from (select id, sum(delta) over (partition by user_id order by created_at, id) as running from public.point_ledger) x
where x.id = l.id;

alter table public.point_ledger
  alter column event_key set not null,
  alter column balance_after set not null,
  add constraint point_ledger_event_key_unique unique (event_key),
  add constraint point_ledger_balance_after_check check (balance_after >= 0);

-- 구매 행이 지워져도(구매자 계정 삭제 → purchases cascade) 제작자의 판매 원장 행은 남아야 잔액과 원장이 맞는다.
-- 구매 연결은 null이 되고, 근거는 사건 키(sale:<구매 ID>)로 남는다. 구매자 본인의 행은 회원 삭제와 함께 지워진다(지갑도 함께)
alter table public.point_ledger drop constraint point_ledger_purchase_fk;
alter table public.point_ledger
  add constraint point_ledger_purchase_fk foreign key (purchase_id) references public.purchases (id) on delete set null;

alter table public.point_ledger drop constraint point_ledger_kind_check;
alter table public.point_ledger drop constraint point_ledger_kind_sign;
alter table public.point_ledger
  add constraint point_ledger_kind_check check (kind in (
    'grant',           -- 운영 시연 지급(개편 전, 운영 SQL만)
    'purchase',        -- 구매 차감
    'sale',            -- 판매 적립(제작자, 가격의 80%)
    'signup_bonus',    -- 신규 가입 500P
    'first_approval',  -- 제작자 첫 팩 승인 100P
    'free_add',        -- 내 무료 팩을 다른 회원이 처음 등록 10P
    'free_complete',   -- 내 무료 팩을 다른 회원이 처음 완료 20P
    'charge')),        -- 모의 충전(1,000·3,000·5,000P)
  add constraint point_ledger_kind_sign check (
    (kind = 'purchase' and delta < 0 and event_key like 'purchase:%'
       and (purchase_id is null or event_key = 'purchase:' || purchase_id))
    or (kind = 'sale' and delta > 0 and pack_id is not null and event_key like 'sale:%'
       and (purchase_id is null or event_key = 'sale:' || purchase_id))
    or (kind in ('free_add', 'free_complete') and delta > 0 and purchase_id is null and pack_id is not null and actor_id is not null)
    or (kind = 'first_approval' and delta > 0 and purchase_id is null and pack_id is not null)
    or (kind in ('grant', 'signup_bonus', 'charge') and delta > 0 and purchase_id is null));

create unique index point_ledger_one_sale on public.point_ledger (purchase_id) where kind = 'sale';
create index point_ledger_user_idx on public.point_ledger (user_id, created_at desc, id desc);

-- 회원은 본인 행만(기존 정책), 그리고 아래 열만 읽는다. 사건 키·지급을 일으킨 회원은 내보내지 않는다
revoke select on public.point_ledger from authenticated;
grant select (id, user_id, delta, kind, purchase_id, pack_id, memo, balance_after, created_at)
  on public.point_ledger to authenticated;

---------------------------------------------------------------------------
-- 2. 소급 제외 목록 (개편 전에 이미 일어난 사건)
---------------------------------------------------------------------------

create table public.point_reward_legacy (
  event_key text primary key,
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.point_reward_legacy enable row level security;
-- 정책·권한 없음: 회원은 읽거나 쓸 수 없다(내부 함수만)

insert into public.point_reward_legacy (event_key, reason)
select 'signup:' || u.id, '개편 전 가입(가입 보상 소급 없음)' from auth.users u
union
select distinct 'first_approval:' || c.owner_id, '개편 전 승인 이력(첫 승인 보상 소급 없음)'
from public.creator_pack_reviews r join public.creator_packs c on c.id = r.pack_id where r.decision = 'approved'
union
select distinct 'free_add:' || s.routine_id || ':' || s.user_id, '개편 전 무료 팩 등록(보상 소급 없음)'
from public.member_schedules s join public.packs p on p.id = s.routine_id
where p.creator_id is not null and p.price_points = 0
union
select distinct 'free_complete:' || s.routine_id || ':' || s.user_id, '개편 전 무료 팩 완료(보상 소급 없음)'
from public.member_schedule_logs l join public.member_schedules s on s.id = l.schedule_id
join public.packs p on p.id = s.routine_id
where p.creator_id is not null and p.price_points = 0
union
select 'sale:' || b.id, '개편 전 판매(기록만, 지갑 적립 없음)' from public.purchases b;

---------------------------------------------------------------------------
-- 3. 잔액 변경의 유일한 입구
---------------------------------------------------------------------------

/*
 * 지갑 행 잠금 → (소급 제외·이미 반영된 키면 아무것도 바꾸지 않음) → 원장 한 줄 → 잔액.
 * 호출한 함수와 같은 트랜잭션이다. 잔액이 음수가 되면 오류로 전체를 되돌린다(호출 측이 먼저 부족을 판정한다).
 * 반환: { posted: true, balance } | { posted: false, reason: 'legacy' | 'duplicate', balance }
 */
create function public.point_post(
  p_user uuid, p_delta integer, p_kind text, p_key text,
  p_pack text, p_purchase uuid, p_actor uuid, p_memo text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
  v_id bigint;
begin
  if p_user is null or p_key is null or p_delta is null or p_delta = 0 then
    raise exception 'invalid_post' using errcode = 'P0001';
  end if;

  insert into public.member_wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  select w.balance into v_balance from public.member_wallets w where w.user_id = p_user for update;

  if exists (select 1 from public.point_reward_legacy g where g.event_key = p_key) then
    return jsonb_build_object('posted', false, 'reason', 'legacy', 'balance', v_balance);
  end if;
  if v_balance + p_delta < 0 then
    raise exception 'insufficient' using errcode = 'P0001';
  end if;

  insert into public.point_ledger (user_id, delta, kind, event_key, pack_id, purchase_id, actor_id, memo, balance_after)
  values (p_user, p_delta, p_kind, p_key, p_pack, p_purchase, p_actor, coalesce(p_memo, ''), v_balance + p_delta)
  on conflict (event_key) do nothing
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('posted', false, 'reason', 'duplicate', 'balance', v_balance);
  end if;

  update public.member_wallets set balance = v_balance + p_delta, updated_at = now() where user_id = p_user;
  return jsonb_build_object('posted', true, 'balance', v_balance + p_delta);
end;
$$;
revoke execute on function public.point_post(uuid, integer, text, text, text, uuid, uuid, text) from public, anon, authenticated;

/*
 * 무료 팩 이용 보상(free_add 10P · free_complete 20P). 받는 사람은 팩의 원 제작자(DB가 읽은 값).
 * 지급하지 않는 경우: 운영 기본 팩(원 제작자 없음) · 유료 팩 · 묶음 · 본인 팩 · 묶음 구매로 생긴 일정(added·reapplied).
 */
create function public.point_reward_free_use(p_member uuid, p_schedule uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pack public.packs%rowtype;
begin
  if p_kind not in ('free_add', 'free_complete') then
    raise exception 'invalid_reward' using errcode = 'P0001';
  end if;
  select p.* into v_pack from public.member_schedules s join public.packs p on p.id = s.routine_id
  where s.id = p_schedule and s.user_id = p_member;
  if not found or v_pack.creator_id is null or v_pack.price_points <> 0 or v_pack.category = 'bundle'
     or v_pack.status <> 'approved' or v_pack.creator_id = p_member then
    return;
  end if;
  if exists (select 1 from public.purchase_schedules l where l.schedule_id = p_schedule and l.link in ('added', 'reapplied')) then
    return;
  end if;
  perform public.point_post(v_pack.creator_id, case p_kind when 'free_add' then 10 else 20 end, p_kind,
                            p_kind || ':' || v_pack.id || ':' || p_member, v_pack.id, null, p_member, v_pack.title);
end;
$$;
revoke execute on function public.point_reward_free_use(uuid, uuid, text) from public, anon, authenticated;

---------------------------------------------------------------------------
-- 4. 신규 가입 500P (프로필 생성 트리거)
---------------------------------------------------------------------------

/*
 * 가입(auth.users 생성) 때 프로필 + 가입 보상. Google을 같은 계정에 연결하면 auth.users 행이 새로 생기지 않으므로
 * 다시 지급되지 않는다(키 signup:<회원>도 한 번만). 보상 처리에 문제가 생겨도 가입 자체는 실패시키지 않는다
 * (하위 블록이 보상만 되돌리고 경고를 남긴다 → 운영 대조 SQL로 확인).
 */
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  begin
    perform public.point_post(new.id, 500, 'signup_bonus', 'signup:' || new.id, null, null, null, '가입 환영 포인트');
  exception when others then
    raise warning 'signup_bonus_failed user=% err=%', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

---------------------------------------------------------------------------
-- 5. 무료 팩 등록 보상 (add_member_schedule: 6회차 본문 + 새로 만들었을 때 보상 한 줄)
---------------------------------------------------------------------------

create or replace function public.add_member_schedule(
  p_routine_id text,
  p_area_ids text[],
  p_first_due_date date,
  p_cycle_days integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_areas text[] := coalesce(p_area_ids, '{}');
  v_has_areas boolean;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.packs p
    where p.id = p_routine_id and p.status = 'approved' and p.price_points = 0
  ) then
    raise exception 'pack_unavailable' using errcode = 'P0001';
  end if;

  if p_cycle_days is null or p_cycle_days < 1 or p_cycle_days > 365 then
    raise exception 'invalid_cycle' using errcode = 'P0001';
  end if;

  if p_first_due_date is null or p_first_due_date < v_today - 365 or p_first_due_date > v_today + 365 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;

  select exists (select 1 from public.pack_areas a where a.pack_id = p_routine_id) into v_has_areas;
  if v_has_areas and cardinality(v_areas) = 0 then
    raise exception 'areas_required' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(v_areas) as x(area_id)
    where not exists (select 1 from public.pack_areas a where a.pack_id = p_routine_id and a.id = x.area_id)
  ) then
    raise exception 'invalid_area' using errcode = 'P0001';
  end if;

  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (v_user, p_routine_id, p_first_due_date, p_first_due_date, p_cycle_days)
  on conflict (user_id, routine_id) do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.member_schedules s
    where s.user_id = v_user and s.routine_id = p_routine_id;
    return jsonb_build_object('status', 'exists', 'id', v_id);
  end if;

  insert into public.member_schedule_areas (schedule_id, pack_id, area_id)
  select distinct v_id, p_routine_id, x.area_id from unnest(v_areas) as x(area_id);

  -- 11-3A: 제작자 무료 팩이면 원 제작자에게 최초 등록 10P(본인·운영 기본 팩 제외, 팩×회원 한 번)
  perform public.point_reward_free_use(v_user, v_id, 'free_add');

  return jsonb_build_object('status', 'created', 'id', v_id);
end;
$$;

---------------------------------------------------------------------------
-- 6. 무료 팩 완료 보상 (member_complete_core: 7회차 본문 + 새 완료일 때 보상 한 줄)
---------------------------------------------------------------------------

create or replace function public.member_complete_core(
  p_user uuid,
  p_schedule_id uuid,
  p_round_no integer,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  v_s public.member_schedules%rowtype;
  v_log public.member_schedule_logs%rowtype;
begin
  if p_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_s from public.member_schedules s
  where s.id = p_schedule_id and s.user_id = p_user
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select * into v_log from public.member_schedule_logs l
  where l.schedule_id = v_s.id and l.round_no = p_round_no;
  if found then
    return jsonb_build_object('status', 'already', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
      'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
  end if;

  if p_round_no is distinct from v_s.round_no then
    return jsonb_build_object('status', 'stale', 'round_no', v_s.round_no);
  end if;

  if v_s.last_done_date = v_today then
    select * into v_log from public.member_schedule_logs l
    where l.schedule_id = v_s.id and l.done_date = v_today;
    return jsonb_build_object('status', 'done_today', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
      'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
  end if;

  insert into public.member_schedule_logs (schedule_id, user_id, round_no, due_date, done_date, next_due_date)
  values (v_s.id, p_user, v_s.round_no, v_s.next_due_date, v_today, v_today + v_s.cycle_days)
  returning * into v_log;

  update public.member_schedules
  set next_due_date = v_log.next_due_date, last_done_date = v_today, round_no = v_s.round_no + 1
  where id = v_s.id;

  -- 11-3A: 제작자 무료 팩이면 원 제작자에게 최초 완료 20P(반복 완료·재등록 뒤 완료는 같은 키라 0P)
  perform public.point_reward_free_use(p_user, v_s.id, 'free_complete');

  return jsonb_build_object('status', 'completed', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
    'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
end;
$$;

---------------------------------------------------------------------------
-- 7. 제작자 첫 승인 100P (review_creator_pack: 10-C 본문 + 승인 뒤 보상 한 줄)
---------------------------------------------------------------------------

create or replace function public.review_creator_pack(
  p_id uuid,
  p_revision integer,
  p_decision text,
  p_reason text,
  p_theme text,
  p_checks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.creator_packs%rowtype;
  r public.creator_pack_reviews%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_public text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v from public.creator_packs where id = p_id for update;
  if not found or v.status = 'draft' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select * into r from public.creator_pack_reviews where pack_id = p_id and revision = p_revision;
  if found then
    return jsonb_build_object('status', 'already', 'decision', r.decision, 'revision', r.revision,
      'public_pack_id', r.public_pack_id, 'pack_status', v.status, 'current_revision', v.revision);
  end if;
  if v.status <> 'in_review' or p_revision is distinct from v.revision then
    return jsonb_build_object('status', 'stale', 'pack_status', v.status, 'current_revision', v.revision);
  end if;

  if p_decision = 'rejected' then
    if v_reason is null then
      raise exception 'reason_required' using errcode = 'P0001';
    end if;
    insert into public.creator_pack_reviews (pack_id, revision, decision, reason, checks, reviewer_id)
    values (p_id, v.revision, 'rejected', v_reason, coalesce(p_checks, '{}'::jsonb), auth.uid());
    update public.creator_packs set status = 'rejected', reject_reason = v_reason, updated_at = now() where id = p_id;
    return jsonb_build_object('status', 'rejected', 'revision', v.revision);
  end if;

  if p_decision is distinct from 'approved' then
    raise exception 'invalid_decision' using errcode = 'P0001';
  end if;
  if p_theme is null or p_theme not in ('starter', 'overdue') then
    raise exception 'theme_required' using errcode = 'P0001';
  end if;
  if not (coalesce((p_checks->>'safety')::boolean, false) and coalesce((p_checks->>'source')::boolean, false)
          and coalesce((p_checks->>'completeness')::boolean, false) and coalesce((p_checks->>'theme_fit')::boolean, false)) then
    raise exception 'checks_required' using errcode = 'P0001';
  end if;
  if cardinality(public.creator_pack_missing(p_id)) > 0 then
    raise exception 'incomplete' using errcode = 'P0001';
  end if;

  v_public := public.creator_pack_publish(v, p_theme);
  insert into public.creator_pack_reviews (pack_id, revision, decision, theme, checks, reviewer_id, public_pack_id)
  values (p_id, v.revision, 'approved', p_theme, p_checks, auth.uid(), v_public);
  update public.creator_packs
  set status = 'approved', theme = p_theme, public_pack_id = v_public, reject_reason = null, updated_at = now()
  where id = p_id;

  -- 11-3A: 제작자 계정의 첫 승인에만 100P(키 first_approval:<제작자>, 개편 전 승인 이력이 있으면 소급 제외)
  perform public.point_post(v.owner_id, 100, 'first_approval', 'first_approval:' || v.owner_id, v_public, null, null, v.title);

  return jsonb_build_object('status', 'approved', 'revision', v.revision, 'public_pack_id', v_public);
end;
$$;

---------------------------------------------------------------------------
-- 8. 구매: 차감과 판매 적립을 같은 트랜잭션에서 (11회차 본문, 원장·지갑 쓰기만 point_post로)
---------------------------------------------------------------------------

/* 단일 유료 팩. 바깥 입구는 확인 가격을 받는 4인자 함수(11-2C)이고 이 3인자 함수는 앱이 직접 부를 수 없다 */
create or replace function public.purchase_pack(p_pack_id text, p_first_due_date date, p_cycle_days integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_pack public.packs%rowtype;
  v_balance integer;
  v_buy public.purchases%rowtype;
  v_schedule uuid;
  v_purchase uuid;
  v_fee integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.member_wallets (user_id) values (v_user) on conflict (user_id) do nothing;
  select w.balance into v_balance from public.member_wallets w where w.user_id = v_user for update;

  select * into v_buy from public.purchases b where b.buyer_id = v_user and b.pack_id = p_pack_id;
  if found then
    return jsonb_build_object('status', 'exists', 'purchase_id', v_buy.id, 'schedule_id', v_buy.schedule_id,
                              'price', v_buy.price_points, 'balance', v_balance);
  end if;

  select * into v_pack from public.packs p where p.id = p_pack_id and p.status = 'approved';
  if not found or v_pack.price_points <= 0 or v_pack.creator_id is null or v_pack.category = 'bundle' then
    raise exception 'pack_unavailable' using errcode = 'P0001';
  end if;
  if v_pack.creator_id = v_user then
    raise exception 'own_pack' using errcode = 'P0001';
  end if;

  if p_cycle_days is null or p_cycle_days < 1 or p_cycle_days > 365 then
    raise exception 'invalid_cycle' using errcode = 'P0001';
  end if;
  if p_first_due_date is null or p_first_due_date < v_today - 365 or p_first_due_date > v_today + 365 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;

  select s.id into v_schedule from public.member_schedules s where s.user_id = v_user and s.routine_id = p_pack_id;
  if found then
    return jsonb_build_object('status', 'schedule_exists', 'schedule_id', v_schedule, 'balance', v_balance);
  end if;

  if v_balance < v_pack.price_points then
    return jsonb_build_object('status', 'insufficient', 'balance', v_balance, 'price', v_pack.price_points,
                              'shortfall', v_pack.price_points - v_balance);
  end if;

  -- 가격은 5P 단위(테이블 제약)라 수수료 20%·제작자 80%가 항상 정수다
  v_fee := v_pack.price_points / 5;

  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (v_user, p_pack_id, p_first_due_date, p_first_due_date, p_cycle_days)
  returning id into v_schedule;

  insert into public.purchases (buyer_id, pack_id, creator_id, price_points, fee_points, creator_points, schedule_id)
  values (v_user, p_pack_id, v_pack.creator_id, v_pack.price_points, v_fee, v_pack.price_points - v_fee, v_schedule)
  returning id into v_purchase;

  perform public.point_post(v_user, -v_pack.price_points, 'purchase', 'purchase:' || v_purchase,
                            p_pack_id, v_purchase, null, v_pack.title);
  perform public.point_post(v_pack.creator_id, v_pack.price_points - v_fee, 'sale', 'sale:' || v_purchase,
                            p_pack_id, v_purchase, v_user, v_pack.title);

  return jsonb_build_object('status', 'purchased', 'purchase_id', v_purchase, 'schedule_id', v_schedule,
                            'price', v_pack.price_points, 'balance', v_balance - v_pack.price_points);
end;
$$;

/* 묶음. 바깥 입구는 확인 가격을 받는 5인자 함수(11-2C). 0P 재적용(reapply_bundle)은 바꾸지 않는다 */
create or replace function public.purchase_bundle(p_bundle text, p_device text, p_expected text[], p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_pack public.packs%rowtype;
  v_balance integer;
  v_buy public.purchases%rowtype;
  v_routines text[];
  v_missing text[];
  v_purchase uuid;
  v_fee integer;
  v_added jsonb;
  v_kept jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.member_wallets (user_id) values (v_user) on conflict (user_id) do nothing;
  select w.balance into v_balance from public.member_wallets w where w.user_id = v_user for update;

  select * into v_buy from public.purchases b where b.buyer_id = v_user and b.pack_id = p_bundle;
  if found then
    return jsonb_build_object('status', 'exists', 'purchase_id', v_buy.id, 'device', v_buy.device,
                              'price', v_buy.price_points, 'links', public.bundle_links(v_buy.id), 'balance', v_balance);
  end if;

  select * into v_pack from public.packs p where p.id = p_bundle and p.status = 'approved' and p.category = 'bundle';
  if not found or v_pack.creator_id is null then
    raise exception 'pack_unavailable' using errcode = 'P0001';
  end if;
  if v_pack.creator_id = v_user then
    raise exception 'own_pack' using errcode = 'P0001';
  end if;
  if p_device is null or not exists (select 1 from public.pack_bundle_items i where i.bundle_id = p_bundle and i.device = p_device) then
    raise exception 'invalid_device' using errcode = 'P0001';
  end if;

  v_routines := public.bundle_routines(p_bundle, p_device);
  select coalesce(array_agg(r.id order by r.ord), '{}') into v_missing
  from unnest(v_routines) with ordinality as r(id, ord)
  where not exists (select 1 from public.member_schedules s where s.user_id = v_user and s.routine_id = r.id);

  if cardinality(v_missing) = 0 then
    return jsonb_build_object('status', 'all_exist', 'kept', public.bundle_kept(v_user, v_routines), 'balance', v_balance);
  end if;
  if (select coalesce(array_agg(x order by x), '{}') from unnest(coalesce(p_expected, '{}')) x)
     <> (select array_agg(x order by x) from unnest(v_missing) x) then
    return jsonb_build_object('status', 'changed', 'missing', to_jsonb(v_missing),
                              'kept', public.bundle_kept(v_user, v_routines), 'balance', v_balance);
  end if;

  perform public.bundle_check_items(v_missing, p_items);

  if v_balance < v_pack.price_points then
    return jsonb_build_object('status', 'insufficient', 'balance', v_balance, 'price', v_pack.price_points,
                              'shortfall', v_pack.price_points - v_balance);
  end if;

  v_kept := public.bundle_kept(v_user, v_routines);
  v_fee := v_pack.price_points / 5;

  insert into public.purchases (buyer_id, pack_id, creator_id, price_points, fee_points, creator_points, device)
  values (v_user, p_bundle, v_pack.creator_id, v_pack.price_points, v_fee, v_pack.price_points - v_fee, p_device)
  returning id into v_purchase;

  perform public.point_post(v_user, -v_pack.price_points, 'purchase', 'purchase:' || v_purchase,
                            p_bundle, v_purchase, null, v_pack.title);
  perform public.point_post(v_pack.creator_id, v_pack.price_points - v_fee, 'sale', 'sale:' || v_purchase,
                            p_bundle, v_purchase, v_user, v_pack.title);

  insert into public.purchase_schedules (purchase_id, routine_id, schedule_id, link, device)
  select v_purchase, k->>'routine_id', (k->>'schedule_id')::uuid, 'kept', p_device from jsonb_array_elements(v_kept) k;

  -- 그사이 다른 요청이 같은 루틴을 담았으면 composition_changed로 차감·적립까지 전부 되돌린다
  v_added := public.bundle_add_schedules(v_user, v_purchase, p_items, 'added', p_device);

  return jsonb_build_object('status', 'purchased', 'purchase_id', v_purchase, 'device', p_device,
                            'added', v_added, 'kept', v_kept, 'price', v_pack.price_points,
                            'balance', v_balance - v_pack.price_points);
end;
$$;

---------------------------------------------------------------------------
-- 9. 판매 내역: 실제 적립액을 함께 (개편 전 판매는 0 = 기록만)
---------------------------------------------------------------------------

drop function public.my_sales();
create function public.my_sales()
returns table (purchase_id uuid, pack_id text, pack_title text, sold_at timestamptz,
               price_points integer, fee_points integer, creator_points integer, credited_points integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.pack_id, p.title, b.created_at, b.price_points, b.fee_points, b.creator_points,
         coalesce((select l.delta from public.point_ledger l where l.purchase_id = b.id and l.kind = 'sale'), 0)
  from public.purchases b join public.packs p on p.id = b.pack_id
  where b.creator_id = auth.uid()
  order by b.created_at desc, b.id;
$$;
revoke execute on function public.my_sales() from public, anon;
grant execute on function public.my_sales() to authenticated;

---------------------------------------------------------------------------
-- 10. 모의 충전 (화면은 11-3B. 실제 결제 없음)
---------------------------------------------------------------------------

/*
 * 금액은 1,000·3,000·5,000P 중 하나만. p_request는 화면이 충전 시도마다 만드는 UUID(재전송·응답 유실 뒤 같은 값).
 * 순서: 로그인 → 금액·요청 → 지갑 잠금(같은 회원 직렬화) → 같은 요청이 이미 반영됐으면 already(그때 금액)
 *      → 한국 날짜 하루 5회 → 충전 뒤 잔액 50,000P 이하 → 원장·잔액.
 * 반환 status: charged | already | daily_limit | balance_limit
 */
create function public.charge_points(p_amount integer, p_request uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_key text;
  v_balance integer;
  v_done public.point_ledger%rowtype;
  v_day_start timestamptz := ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
  v_count integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_request is null then
    raise exception 'invalid_request' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount not in (1000, 3000, 5000) then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  v_key := 'charge:' || v_user || ':' || p_request;
  insert into public.member_wallets (user_id) values (v_user) on conflict (user_id) do nothing;
  select w.balance into v_balance from public.member_wallets w where w.user_id = v_user for update;

  select * into v_done from public.point_ledger l where l.event_key = v_key;
  if found then
    return jsonb_build_object('status', 'already', 'amount', v_done.delta, 'balance', v_balance);
  end if;

  select count(*) into v_count from public.point_ledger l
  where l.user_id = v_user and l.kind = 'charge' and l.created_at >= v_day_start;
  if v_count >= 5 then
    return jsonb_build_object('status', 'daily_limit', 'limit', 5, 'balance', v_balance);
  end if;
  if v_balance + p_amount > 50000 then
    return jsonb_build_object('status', 'balance_limit', 'limit', 50000, 'balance', v_balance);
  end if;

  perform public.point_post(v_user, p_amount, 'charge', v_key, null, null, null, '모의 충전');
  return jsonb_build_object('status', 'charged', 'amount', p_amount, 'balance', v_balance + p_amount);
end;
$$;
revoke execute on function public.charge_points(integer, uuid) from public, anon;
grant execute on function public.charge_points(integer, uuid) to authenticated;

---------------------------------------------------------------------------
-- 11. 운영 시연 지급(개편 전 함수, 운영 SQL 전용)도 같은 입구로
---------------------------------------------------------------------------

create or replace function public.grant_demo_points(p_user uuid, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  v := public.point_post(p_user, p_amount, 'grant', 'grant:' || p_user, null, null, null, 'R09 시연 지급');
  if not (v->>'posted')::boolean then
    return jsonb_build_object('status', 'already');
  end if;
  return jsonb_build_object('status', 'granted', 'balance', (v->>'balance')::integer);
end;
$$;
revoke execute on function public.grant_demo_points(uuid, integer) from public, anon, authenticated;
