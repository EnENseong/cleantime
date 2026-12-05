-- 10회차 10-A·10-B: 유료 팩 미리보기·구매자 본문 권한(D14), 모의 포인트 지갑·구매·정산.
-- 유료 승인 보류(review_creator_pack의 paid_hold)는 그대로 둔다. 개방은 10-C 마이그레이션에서 따로 한다.
--
-- D14: 공개(비회원·비구매자)는 팩 행의 요약 필드 + 준비물 예시 이름 최대 2개 + 준비물·단계 개수.
--      본문(부위·준비물 구성·단계·상세 출처)은 승인된 무료 팩이거나, 지금 로그인한 UID가 그 공개 팩을 산 경우에만.
-- R06: 차감·구매·수익 배분·새 일정은 한 트랜잭션. 같은 팩 재시도는 재차감하지 않는다.
-- R09: 시연 회원 1명에게 5,000P를 한 번 지급(운영 SQL로만, 화면 없음).

---------------------------------------------------------------------------
-- 1. 공개 팩: 요약 필드·미리보기 필드와 본문 분리
---------------------------------------------------------------------------

alter table public.packs
  -- 원 제작자(제작자 팩에서 발행된 공개본만). 구매 정산 대상. 공개 열람 필드가 아니다
  add column creator_id uuid references auth.users (id),
  -- 구매 전 미리보기: 준비물 예시(최대 2개, 원고 순서)와 개수. 발행 시점에 고정한다
  add column preview_supplies text[] not null default '{}' check (cardinality(preview_supplies) <= 2),
  add column supply_count integer not null default 0 check (supply_count >= 0),
  add column step_count integer not null default 0 check (step_count >= 0);

update public.packs p
set creator_id = c.owner_id
from public.creator_packs c
where p.origin_creator_pack_id = c.id;

-- 기존 팩도 같은 미리보기 필드를 갖게 한다(부위가 있는 팩은 부위 전체 기준, 같은 준비물은 한 번)
update public.packs p
set preview_supplies = coalesce((
      select array_agg(x.name order by x.first_order)
      from (
        select s.name, min(ps.sort_order) as first_order
        from public.pack_supplies ps join public.supplies s on s.id = ps.supply_id
        where ps.pack_id = p.id
        group by s.id, s.name
        order by min(ps.sort_order), s.name
        limit 2
      ) x), '{}'),
    supply_count = (select count(distinct ps.supply_id) from public.pack_supplies ps where ps.pack_id = p.id),
    step_count = (select count(*) from public.pack_steps st where st.pack_id = p.id);

-- 표의 열 단위 권한: 공개 역할은 요약 필드만. 상세 출처(source_note)·원 제작자(creator_id)는 내보내지 않는다.
-- 행 단위는 기존 정책(승인된 팩만) 그대로.
revoke select on public.packs from anon, authenticated;
grant select (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order,
              is_demo_content, created_at, theme, image_path, origin_creator_pack_id,
              preview_supplies, supply_count, step_count)
  on public.packs to anon, authenticated;

---------------------------------------------------------------------------
-- 2. 지갑·원장·구매
---------------------------------------------------------------------------

-- 회원 모의 잔액. 행이 없으면 0P. 음수 불가
create table public.member_wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

-- 잔액이 바뀐 이유를 남긴다. 지급(grant)은 회원마다 한 번
create table public.point_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null check (delta <> 0),
  kind text not null check (kind in ('grant', 'purchase')),
  purchase_id uuid,
  memo text not null default '',
  created_at timestamptz not null default now(),
  constraint point_ledger_kind_sign check ((kind = 'grant' and delta > 0 and purchase_id is null)
                                        or (kind = 'purchase' and delta < 0 and purchase_id is not null))
);
create unique index point_ledger_one_grant on public.point_ledger (user_id) where kind = 'grant';
create unique index point_ledger_one_purchase on public.point_ledger (purchase_id) where kind = 'purchase';

-- 구매: 구매 당시 가격·수수료 20%·제작자 수익 80%와 원 제작자를 보존. 구매자 × 공개 팩은 하나
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id) on delete cascade,
  pack_id text not null references public.packs (id),
  creator_id uuid not null references auth.users (id),
  price_points integer not null check (price_points > 0 and price_points % 5 = 0),
  fee_points integer not null,
  creator_points integer not null,
  schedule_id uuid references public.member_schedules (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchases_buyer_pack_unique unique (buyer_id, pack_id),
  constraint purchases_split check (fee_points = price_points / 5 and creator_points = price_points - fee_points)
);
alter table public.point_ledger
  add constraint point_ledger_purchase_fk foreign key (purchase_id) references public.purchases (id) on delete cascade;

create index purchases_creator_idx on public.purchases (creator_id, created_at desc);

alter table public.member_wallets enable row level security;
alter table public.point_ledger enable row level security;
alter table public.purchases enable row level security;

-- 본인 것만 읽는다. 쓰기 정책은 없다(아래 함수로만). 제작자 판매 내역은 my_sales()로 필요한 항목만
create policy "본인 잔액 읽기" on public.member_wallets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "본인 포인트 내역 읽기" on public.point_ledger
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "본인 구매 읽기" on public.purchases
  for select to authenticated using ((select auth.uid()) = buyer_id);

grant select on public.member_wallets, public.point_ledger, public.purchases to authenticated;

---------------------------------------------------------------------------
-- 3. 본문 열람 판정과 하위 행 정책
---------------------------------------------------------------------------

/* 승인된 팩이고 (무료이거나, 지금 로그인한 UID의 구매 기록이 있으면) 본문을 읽을 수 있다. 일정만으로는 열리지 않는다 */
create function public.can_read_pack_body(p_pack text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.packs p
    where p.id = p_pack and p.status = 'approved'
      and (p.price_points = 0
           or exists (select 1 from public.purchases b where b.pack_id = p.id and b.buyer_id = auth.uid()))
  );
$$;
revoke execute on function public.can_read_pack_body(text) from public;
grant execute on function public.can_read_pack_body(text) to anon, authenticated;

drop policy "승인된 팩의 부위는 누구나 읽기" on public.pack_areas;
drop policy "승인된 팩의 준비물 연결은 누구나 읽기" on public.pack_supplies;
drop policy "승인된 팩의 방법은 누구나 읽기" on public.pack_steps;
drop policy "승인된 팩에 쓰인 준비물은 누구나 읽기" on public.supplies;

create policy "열람 가능한 팩의 부위 읽기" on public.pack_areas
  for select to anon, authenticated using (public.can_read_pack_body(pack_id));
create policy "열람 가능한 팩의 준비물 연결 읽기" on public.pack_supplies
  for select to anon, authenticated using (public.can_read_pack_body(pack_id));
create policy "열람 가능한 팩의 방법 읽기" on public.pack_steps
  for select to anon, authenticated using (public.can_read_pack_body(pack_id));
-- 공유 준비물은 무료 팩에 쓰였으면 누구나, 유료 팩 전용 준비물은 그 팩을 산 사람만
create policy "열람 가능한 팩에 쓰인 준비물 읽기" on public.supplies
  for select to anon, authenticated
  using (exists (select 1 from public.pack_supplies ps
                 where ps.supply_id = supplies.id and public.can_read_pack_body(ps.pack_id)));

/* 상세 출처: 본문과 같은 조건일 때만 돌려준다(없거나 권한이 없으면 null) */
create function public.pack_source(p_pack text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.source_note from public.packs p where p.id = p_pack and public.can_read_pack_body(p.id);
$$;
revoke execute on function public.pack_source(text) from public;
grant execute on function public.pack_source(text) to anon, authenticated;

---------------------------------------------------------------------------
-- 4. 발행: 제출본 가격·원 제작자·미리보기를 보존 (무료 발행·이미지·차수별 결정은 9회차 그대로)
---------------------------------------------------------------------------

create or replace function public.creator_pack_publish(p_pack public.creator_packs, p_theme text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_public text := 'creator-' || p_pack.id::text;
begin
  insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status,
                            sort_order, source_note, is_demo_content, theme, image_path, origin_creator_pack_id,
                            creator_id, preview_supplies, supply_count, step_count)
  values (v_public, p_pack.title, p_pack.summary, p_pack.category, p_pack.condition_label, p_pack.price_points,
          p_pack.cycle_days, 'approved', (select coalesce(max(k.sort_order), 0) + 10 from public.packs k),
          p_pack.source_note, false, p_theme, p_pack.image_path, p_pack.id, p_pack.owner_id,
          coalesce((select array_agg(s.name order by s.position) from (
                      select name, position from public.creator_pack_supplies
                      where pack_id = p_pack.id order by position limit 2) s), '{}'),
          (select count(*) from public.creator_pack_supplies where pack_id = p_pack.id),
          (select count(*) from public.creator_pack_steps where pack_id = p_pack.id));

  insert into public.supplies (id, name, purpose, criteria)
  select v_public || '-s' || s.position, s.name, s.purpose, nullif(s.criteria, '')
  from public.creator_pack_supplies s where s.pack_id = p_pack.id;

  insert into public.pack_supplies (pack_id, area_id, supply_id, sort_order)
  select v_public, null, v_public || '-s' || s.position, s.position
  from public.creator_pack_supplies s where s.pack_id = p_pack.id;

  insert into public.pack_steps (pack_id, area_id, step_no, body)
  select v_public, null, t.position, t.body
  from public.creator_pack_steps t where t.pack_id = p_pack.id;

  return v_public;
end;
$$;

revoke execute on function public.creator_pack_publish(public.creator_packs, text) from public, anon, authenticated;

---------------------------------------------------------------------------
-- 5. 구매 확정 (한 트랜잭션)
---------------------------------------------------------------------------

/*
 * 순서: 로그인 → 지갑 행 잠금(같은 지갑의 동시 구매 직렬화) → 이미 산 팩이면 exists(잔액 판정 전에 기존 결과)
 *      → 승인된 유료 팩·원 제작자 → 본인 팩 아님 → 날짜·주기 → 이미 일정에 있으면 schedule_exists(차감 없음, R05)
 *      → 잔액 부족이면 insufficient(쓰기 없음) → 차감 + 일정 + 구매(20%/80%) + 원장.
 * 반환 status: purchased | exists | schedule_exists | insufficient
 */
create function public.purchase_pack(p_pack_id text, p_first_due_date date, p_cycle_days integer)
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
  if not found or v_pack.price_points <= 0 or v_pack.creator_id is null then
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

  v_fee := v_pack.price_points / 5;
  update public.member_wallets set balance = balance - v_pack.price_points, updated_at = now() where user_id = v_user;

  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (v_user, p_pack_id, p_first_due_date, p_first_due_date, p_cycle_days)
  returning id into v_schedule;

  insert into public.purchases (buyer_id, pack_id, creator_id, price_points, fee_points, creator_points, schedule_id)
  values (v_user, p_pack_id, v_pack.creator_id, v_pack.price_points, v_fee, v_pack.price_points - v_fee, v_schedule)
  returning id into v_purchase;

  insert into public.point_ledger (user_id, delta, kind, purchase_id, memo)
  values (v_user, -v_pack.price_points, 'purchase', v_purchase, v_pack.title);

  return jsonb_build_object('status', 'purchased', 'purchase_id', v_purchase, 'schedule_id', v_schedule,
                            'price', v_pack.price_points, 'balance', v_balance - v_pack.price_points);
end;
$$;

revoke execute on function public.purchase_pack(text, date, integer) from public, anon;
grant execute on function public.purchase_pack(text, date, integer) to authenticated;

---------------------------------------------------------------------------
-- 6. 제작자 판매 내역(C04) · 시연 지급
---------------------------------------------------------------------------

/* 본인이 원 제작자인 판매만, 최신순. 구매자 정보는 내보내지 않는다 */
create function public.my_sales()
returns table (purchase_id uuid, pack_id text, pack_title text, sold_at timestamptz,
               price_points integer, fee_points integer, creator_points integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.pack_id, p.title, b.created_at, b.price_points, b.fee_points, b.creator_points
  from public.purchases b join public.packs p on p.id = b.pack_id
  where b.creator_id = auth.uid()
  order by b.created_at desc, b.id;
$$;
revoke execute on function public.my_sales() from public, anon;
grant execute on function public.my_sales() to authenticated;

/* R09 시연 지급: 회원마다 한 번(원장의 grant 유일 인덱스). 화면·앱 권한 없음, 운영 SQL로만 실행 */
create function public.grant_demo_points(p_user uuid, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.point_ledger l where l.user_id = p_user and l.kind = 'grant') then
    return jsonb_build_object('status', 'already');
  end if;
  insert into public.member_wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  perform 1 from public.member_wallets w where w.user_id = p_user for update;
  insert into public.point_ledger (user_id, delta, kind, memo) values (p_user, p_amount, 'grant', 'R09 시연 지급');
  update public.member_wallets set balance = balance + p_amount, updated_at = now() where user_id = p_user;
  return jsonb_build_object('status', 'granted',
                            'balance', (select w.balance from public.member_wallets w where w.user_id = p_user));
end;
$$;
revoke execute on function public.grant_demo_points(uuid, integer) from public, anon, authenticated;
