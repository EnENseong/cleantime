-- 11회차: 운영자가 준비하는 고정 묶음 팩(첫 자취 주말 청소 팩) · 기기 선택 · 부분 중복 · 묶음 구매/무료 재적용.
--
-- 구매 단위 = 묶음 팩 1개(purchases 한 행, 구매자 × 팩 유일 그대로). 일정 단위 = 기존 루틴 ID 각각(member_schedules).
-- 묶음 구성(루틴·기기)은 공개(구성 루틴은 모두 무료 팩), 묶음 전용 본문(주말 작업 순서·상세 출처)은 구매자만(D14, can_read_pack_body).
-- 묶음 행·구성·작업 순서의 실제 내용은 운영 SQL(supabase/ops/11-publish-bundle.sql)로 넣는다.

---------------------------------------------------------------------------
-- 1. 묶음 분류와 구성
---------------------------------------------------------------------------

-- 묶음은 별도 분류. 묶음은 무료일 수 없다(무료 등록 함수 add_member_schedule은 무료 팩만 받으므로 묶음을 등록할 수 없다)
alter table public.packs drop constraint packs_category_check;
alter table public.packs add constraint packs_category_check
  check (category = any (array['washer', 'bedding', 'bathroom', 'drain', 'bundle']));
alter table public.packs add constraint packs_bundle_paid check (category <> 'bundle' or price_points > 0);

-- 묶음 구성: device가 null이면 공통, 'drum'/'top'이면 그 기기를 골랐을 때만. 구성 루틴은 묶음이 아닌 공개 팩
create table public.pack_bundle_items (
  bundle_id text not null references public.packs (id) on delete cascade,
  routine_id text not null references public.packs (id),
  device text check (device in ('drum', 'top')),
  sort_order integer not null,
  primary key (bundle_id, routine_id),
  constraint pack_bundle_items_not_self check (bundle_id <> routine_id)
);

-- 묶음 전용 본문: 주말 작업 순서. routine_id가 있으면 그 루틴의 상세·내 일정으로 이어진다. device가 있으면 그 기기만
create table public.pack_bundle_steps (
  bundle_id text not null references public.packs (id) on delete cascade,
  step_no integer not null check (step_no > 0),
  day text not null check (day in ('sat', 'sun')),
  routine_id text references public.packs (id),
  device text check (device in ('drum', 'top')),
  body text not null check (char_length(body) between 1 and 500),
  primary key (bundle_id, step_no)
);

alter table public.pack_bundle_items enable row level security;
alter table public.pack_bundle_steps enable row level security;

-- 구성은 승인된 묶음이면 누구나(구매 전 미리보기: 세 루틴 이름·조건·기본 주기)
create policy "승인된 묶음 구성 읽기" on public.pack_bundle_items
  for select to anon, authenticated
  using (exists (select 1 from public.packs p where p.id = bundle_id and p.status = 'approved'));
-- 작업 순서 원문은 구매자만(무료 묶음은 없다)
create policy "열람 가능한 묶음 작업 순서 읽기" on public.pack_bundle_steps
  for select to anon, authenticated using (public.can_read_pack_body(bundle_id));

grant select on public.pack_bundle_items, public.pack_bundle_steps to anon, authenticated;

---------------------------------------------------------------------------
-- 2. 구매와 일정 연결
---------------------------------------------------------------------------

-- 묶음 구매의 현재 적용 기기(단일 팩 구매는 null). 무료 재적용으로 바뀔 수 있다
alter table public.purchases add column device text check (device in ('drum', 'top'));

-- 구매 한 건이 가리키는 일정들. 10회차 단일 구매는 purchases.schedule_id를 그대로 쓴다(읽기 호환).
-- link: added(이 구매로 새로 만든 일정) · kept(구매 때 이미 있던 일정, 바꾸지 않음) · reapplied(무료 재적용으로 추가)
create table public.purchase_schedules (
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  routine_id text not null references public.packs (id),
  schedule_id uuid references public.member_schedules (id) on delete set null,
  link text not null check (link in ('added', 'kept', 'reapplied')),
  device text check (device in ('drum', 'top')),
  created_at timestamptz not null default now(),
  primary key (purchase_id, routine_id)
);

alter table public.purchase_schedules enable row level security;
create policy "본인 구매의 일정 연결 읽기" on public.purchase_schedules
  for select to authenticated
  using (exists (select 1 from public.purchases b where b.id = purchase_id and b.buyer_id = (select auth.uid())));
grant select on public.purchase_schedules to authenticated;

---------------------------------------------------------------------------
-- 3. 내부 도우미
---------------------------------------------------------------------------

/* 기기에 맞는 구성 루틴(공통 + 그 기기), 구성 순서대로 */
create function public.bundle_routines(p_bundle text, p_device text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(i.routine_id order by i.sort_order), '{}')
  from public.pack_bundle_items i
  where i.bundle_id = p_bundle and (i.device is null or i.device = p_device);
$$;
revoke execute on function public.bundle_routines(text, text) from public, anon, authenticated;

/*
 * 새 일정 입력 검증: p_items = [{routine_id, first_due, cycle}]가 빠진 루틴(p_missing)과 정확히 같은 집합이고
 * 날짜(오늘 ±365일)·주기(1–365)가 범위 안이어야 한다. 아니면 raise(쓰기 전에 호출)
 */
create function public.bundle_check_items(p_missing text[], p_items jsonb)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_item jsonb;
  v_ids text[];
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_items' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x->>'routine_id' order by x->>'routine_id'), '{}') into v_ids from jsonb_array_elements(p_items) x;
  if v_ids <> (select coalesce(array_agg(m order by m), '{}') from unnest(p_missing) m)
     or cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x) then
    raise exception 'invalid_items' using errcode = 'P0001';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'cycle', '') !~ '^\d{1,3}$' or (v_item->>'cycle')::int not between 1 and 365 then
      raise exception 'invalid_cycle' using errcode = 'P0001';
    end if;
    if coalesce(v_item->>'first_due', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'invalid_date' using errcode = 'P0001';
    end if;
    begin
      if (v_item->>'first_due')::date not between v_today - 365 and v_today + 365 then
        raise exception 'invalid_date' using errcode = 'P0001';
      end if;
    exception when datetime_field_overflow or invalid_datetime_format then
      raise exception 'invalid_date' using errcode = 'P0001';
    end;
  end loop;
end;
$$;
revoke execute on function public.bundle_check_items(text[], jsonb) from public, anon, authenticated;

/*
 * 빠진 루틴의 일정을 만들고 구매에 연결한다. 그사이 다른 요청이 같은 루틴을 담았으면(유일 제약 충돌)
 * composition_changed로 올려 차감까지 전부 되돌린다. 반환: [{routine_id, schedule_id}]
 */
create function public.bundle_add_schedules(p_user uuid, p_purchase uuid, p_items jsonb, p_link text, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_id uuid;
  v_out jsonb := '[]';
begin
  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
    values (p_user, v_item->>'routine_id', (v_item->>'first_due')::date, (v_item->>'first_due')::date, (v_item->>'cycle')::int)
    on conflict (user_id, routine_id) do nothing
    returning id into v_id;
    if v_id is null then
      raise exception 'composition_changed' using errcode = 'P0001';
    end if;
    insert into public.purchase_schedules (purchase_id, routine_id, schedule_id, link, device)
    values (p_purchase, v_item->>'routine_id', v_id, p_link, p_device)
    on conflict (purchase_id, routine_id) do update set schedule_id = excluded.schedule_id, link = excluded.link,
                                                          device = excluded.device, created_at = now();
    v_out := v_out || jsonb_build_array(jsonb_build_object('routine_id', v_item->>'routine_id', 'schedule_id', v_id));
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.bundle_add_schedules(uuid, uuid, jsonb, text, text) from public, anon, authenticated;

/* 구성 루틴 중 이미 있는 내 일정 [{routine_id, schedule_id}] (구성 순서) */
create function public.bundle_kept(p_user uuid, p_routines text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('routine_id', r.id, 'schedule_id', s.id) order by r.ord), '[]')
  from unnest(p_routines) with ordinality as r(id, ord)
  join public.member_schedules s on s.user_id = p_user and s.routine_id = r.id;
$$;
revoke execute on function public.bundle_kept(uuid, text[]) from public, anon, authenticated;

/* 구매에 연결된 일정 [{routine_id, schedule_id, link, device}] (저장된 결과 반환용) */
create function public.bundle_links(p_purchase uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('routine_id', l.routine_id, 'schedule_id', l.schedule_id,
                                               'link', l.link, 'device', l.device) order by l.created_at, l.routine_id), '[]')
  from public.purchase_schedules l where l.purchase_id = p_purchase;
$$;
revoke execute on function public.bundle_links(uuid) from public, anon, authenticated;

---------------------------------------------------------------------------
-- 4. 묶음 구매 (한 트랜잭션)
---------------------------------------------------------------------------

/*
 * p_expected: 화면이 ‘새로 추가’로 보여 준 루틴 ID들. p_items: 그 루틴들의 [{routine_id, first_due, cycle}].
 * 순서: 로그인 → 지갑 잠금(같은 지갑 직렬화) → 이미 산 묶음이면 exists(저장된 결과, 잔액 판정 전)
 *      → 승인된 묶음·원 제작자 → 본인 팩 아님 → 기기 → 빠진 루틴 계산
 *      → 하나도 없으면 all_exist(차감·구매·판매 0) → 화면과 다르면 changed(새 구성, 쓰기 없음)
 *      → 입력 검증 → 잔액 부족 insufficient → 차감 + 구매(20%/80%, 기기) + 원장 + 새 일정·연결 + 기존 일정 연결(kept).
 * 반환 status: purchased | exists | all_exist | changed | insufficient
 */
create function public.purchase_bundle(p_bundle text, p_device text, p_expected text[], p_items jsonb)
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
  update public.member_wallets set balance = balance - v_pack.price_points, updated_at = now() where user_id = v_user;

  insert into public.purchases (buyer_id, pack_id, creator_id, price_points, fee_points, creator_points, device)
  values (v_user, p_bundle, v_pack.creator_id, v_pack.price_points, v_fee, v_pack.price_points - v_fee, p_device)
  returning id into v_purchase;

  insert into public.point_ledger (user_id, delta, kind, purchase_id, memo)
  values (v_user, -v_pack.price_points, 'purchase', v_purchase, v_pack.title);

  insert into public.purchase_schedules (purchase_id, routine_id, schedule_id, link, device)
  select v_purchase, k->>'routine_id', (k->>'schedule_id')::uuid, 'kept', p_device from jsonb_array_elements(v_kept) k;

  v_added := public.bundle_add_schedules(v_user, v_purchase, p_items, 'added', p_device);

  return jsonb_build_object('status', 'purchased', 'purchase_id', v_purchase, 'device', p_device,
                            'added', v_added, 'kept', v_kept, 'price', v_pack.price_points,
                            'balance', v_balance - v_pack.price_points);
end;
$$;
revoke execute on function public.purchase_bundle(text, text, text[], jsonb) from public, anon;
grant execute on function public.purchase_bundle(text, text, text[], jsonb) to authenticated;

---------------------------------------------------------------------------
-- 5. 구매한 묶음의 무료 재적용 (차감·원장·판매 없음)
---------------------------------------------------------------------------

/*
 * 이미 산 묶음에서 기기를 바꾸거나 빠진 루틴을 다시 채운다. 0P.
 * 순서: 로그인 → 내 구매 행 잠금(없으면 not_purchased) → 기기 → 빠진 루틴 → 없으면 all_exist
 *      → 화면과 다르면 changed → 입력 검증 → 새 일정·연결(reapplied) + 현재 기기 갱신.
 * 예전 기기의 일정은 지우지 않는다(사용자의 기존 일정으로 남는다).
 * 반환 status: reapplied | all_exist | changed
 */
create function public.reapply_bundle(p_bundle text, p_device text, p_expected text[], p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_buy public.purchases%rowtype;
  v_routines text[];
  v_missing text[];
  v_added jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_buy from public.purchases b where b.buyer_id = v_user and b.pack_id = p_bundle for update;
  if not found or v_buy.device is null then
    raise exception 'not_purchased' using errcode = 'P0001';
  end if;
  if p_device is null or not exists (select 1 from public.pack_bundle_items i where i.bundle_id = p_bundle and i.device = p_device) then
    raise exception 'invalid_device' using errcode = 'P0001';
  end if;

  v_routines := public.bundle_routines(p_bundle, p_device);
  select coalesce(array_agg(r.id order by r.ord), '{}') into v_missing
  from unnest(v_routines) with ordinality as r(id, ord)
  where not exists (select 1 from public.member_schedules s where s.user_id = v_user and s.routine_id = r.id);

  if cardinality(v_missing) = 0 then
    update public.purchases set device = p_device where id = v_buy.id;
    return jsonb_build_object('status', 'all_exist', 'kept', public.bundle_kept(v_user, v_routines), 'device', p_device);
  end if;
  if (select coalesce(array_agg(x order by x), '{}') from unnest(coalesce(p_expected, '{}')) x)
     <> (select array_agg(x order by x) from unnest(v_missing) x) then
    return jsonb_build_object('status', 'changed', 'missing', to_jsonb(v_missing), 'kept', public.bundle_kept(v_user, v_routines));
  end if;

  perform public.bundle_check_items(v_missing, p_items);
  v_added := public.bundle_add_schedules(v_user, v_buy.id, p_items, 'reapplied', p_device);
  update public.purchases set device = p_device where id = v_buy.id;

  return jsonb_build_object('status', 'reapplied', 'purchase_id', v_buy.id, 'device', p_device, 'added', v_added,
                            'kept', public.bundle_kept(v_user, v_routines));
end;
$$;
revoke execute on function public.reapply_bundle(text, text, text[], jsonb) from public, anon;
grant execute on function public.reapply_bundle(text, text, text[], jsonb) to authenticated;

---------------------------------------------------------------------------
-- 6. 단일 팩 구매 함수가 묶음을 받지 않게 (10회차 함수와 같고, 묶음 거절 한 줄만 더함)
---------------------------------------------------------------------------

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
  -- 11회차: 묶음은 purchase_bundle로만(묶음 자체를 일정으로 만들지 않는다)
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
