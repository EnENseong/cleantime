-- 11-3A 포인트 순환 DB 검증 (마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/11-3a-points.sql
-- 트랜잭션 안에서만 있는 사용자(UUID 00000000-0000-4000-8000-00000013a…): 제작자 C1·C2, 회원 M1·M2, 구매 B1·B2,
--   가입 N·G·X, 충전 K·L, 묶음 구매 D1·D2·D3, 운영자 A. 실제 계정은 읽기만 하고 끝에서 그대로인지 비교한다.
-- 실제 묶음(bundle-first-weekend)은 이 트랜잭션 안에서만 500P로 바꿔 본다(운영 SQL과 같은 변경, rollback).

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
create temp table v (k text primary key, j jsonb) on commit drop;
grant all on r, v to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

-- 실제 데이터 보존 비교용(시험 사용자 제외)
create temp table before_wallets on commit drop as
  select user_id, balance from public.member_wallets where user_id::text not like '00000000-0000-4000-8000-%';
create temp table before_ledger on commit drop as
  select id, user_id, delta, kind from public.point_ledger where user_id::text not like '00000000-0000-4000-8000-%';
create temp table before_buys on commit drop as
  select id, buyer_id, pack_id, price_points, fee_points, creator_points, device from public.purchases;
create temp table before_members on commit drop as
  select id, next_due_date, round_no, cycle_days from public.member_schedules;
create temp table before_logs on commit drop as select count(*) as n from public.member_schedule_logs;
create temp table bundle0 on commit drop as
  select id, price_points, creator_id from public.packs where id = 'bundle-first-weekend';

create function pg_temp.u(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-00000013a' || s)::uuid $$;
create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
end $$;
create function pg_temp.bal(u uuid) returns integer language sql security definer as $$
  select coalesce((select balance from public.member_wallets where user_id = u), 0) $$;
create function pg_temp.n(u uuid, k text) returns bigint language sql security definer as $$
  select count(*) from public.point_ledger where user_id = u and kind = k $$;
create function pg_temp.draft(t text, price int) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'summary', '한 달에 한 번 끝내는 관리', 'category', 'washer',
    'condition_label', '드럼 세탁기', 'price_points', price, 'cycle_days', 30, 'source_note', '11-3A 시험 출처',
    'supplies', jsonb_build_array(jsonb_build_object('name', '마른 수건', 'purpose', '물기', 'criteria', ''),
                                  jsonb_build_object('name', '고무장갑', 'purpose', '손 보호', 'criteria', '')),
    'steps', jsonb_build_array('패킹을 닦는다', '문을 열어 말린다')) $$;
create function pg_temp.ok_checks() returns jsonb language sql as $$
  select '{"safety":true,"source":true,"completeness":true,"theme_fit":true}'::jsonb $$;
create function pg_temp.items(variadic ids text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('routine_id', x, 'first_due', ((now() at time zone 'Asia/Seoul')::date)::text, 'cycle', '30'))
  from unnest(ids) x $$;
grant execute on function pg_temp.bal(uuid), pg_temp.n(uuid, text) to authenticated, anon;

---------------------------------------------------------------------------
-- ① 신규 가입 500P · 재로그인/Google 연결 0P · 보상 실패해도 가입 성공 · 기존 회원 소급 없음
---------------------------------------------------------------------------
-- 12-L: 가입 보상은 인증된 회원에게만 → 시험 회원은 인증된 채로 만든다(Google 가입과 같은 경로)
insert into auth.users (id, email, email_confirmed_at) values
  (pg_temp.u('c01'), 's113a-c1@example.invalid', now()), (pg_temp.u('c02'), 's113a-c2@example.invalid', now()),
  (pg_temp.u('101'), 's113a-m1@example.invalid', now()), (pg_temp.u('102'), 's113a-m2@example.invalid', now()),
  (pg_temp.u('b01'), 's113a-b1@example.invalid', now()), (pg_temp.u('b02'), 's113a-b2@example.invalid', now()),
  (pg_temp.u('201'), 's113a-k@example.invalid', now()), (pg_temp.u('202'), 's113a-l@example.invalid', now()),
  (pg_temp.u('d01'), 's113a-d1@example.invalid', now()), (pg_temp.u('d02'), 's113a-d2@example.invalid', now()),
  (pg_temp.u('d03'), 's113a-d3@example.invalid', now()), (pg_temp.u('a01'), 's113a-a@example.invalid', now()),
  (pg_temp.u('e01'), 's113a-g@example.invalid', now());
update public.profiles set role = 'creator' where id in (pg_temp.u('c01'), pg_temp.u('c02'));
update public.profiles set role = 'admin' where id = pg_temp.u('a01');
insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
select id, public.creator_terms_current(), now(), 'studio' from public.profiles where id in (pg_temp.u('c01'), pg_temp.u('c02'));

insert into r (name, ok, detail)
select '① 가입: 새 회원마다 500P 한 번, 원장 1줄(거래 후 500)',
  (select count(*) from public.member_wallets where user_id::text like '00000000-0000-4000-8000-00000013a%' and balance = 500) = 13
  and (select count(*) from public.point_ledger where user_id::text like '00000000-0000-4000-8000-00000013a%'
       and kind = 'signup_bonus' and delta = 500 and balance_after = 500 and event_key = 'signup:' || user_id) = 13,
  (select count(*) from public.point_ledger where user_id::text like '00000000-0000-4000-8000-00000013a%')::text;

-- 같은 계정에 Google 연결·재로그인: auth.users 행이 새로 생기지 않는다(트리거 없음). 연결만 추가
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  (pg_temp.u('e01'), 'email', 's113a-g', '{}'::jsonb), (pg_temp.u('e01'), 'google', 'g-s113a', '{}'::jsonb);
-- 트리거 본문이 다시 불려도(가정) 같은 키라 0P
do $$ #variable_conflict use_column
declare j jsonb; begin
  j := public.point_post(pg_temp.u('e01'), 500, 'signup_bonus', 'signup:' || pg_temp.u('e01'), null, null, null, '재시도');
  insert into v values ('signup_again', j);
end $$;
insert into r (name, ok, detail)
select '① Google 연결·재로그인·가입 보상 재호출: 추가 0P(duplicate)',
  pg_temp.bal(pg_temp.u('e01')) = 500 and pg_temp.n(pg_temp.u('e01'), 'signup_bonus') = 1
  and (select j->>'reason' from v where k = 'signup_again') = 'duplicate',
  (select j::text from v where k = 'signup_again');

-- 보상 처리가 실패해도 가입은 성공(프로필 생성), 보상만 없음
alter table public.point_ledger add constraint zz_block_signup check (kind <> 'signup_bonus') not valid;
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.u('301'), 's113a-x@example.invalid', now());
alter table public.point_ledger drop constraint zz_block_signup;
insert into r (name, ok, detail)
select '① 가입 보상 실패 → 가입·프로필은 성공, 지급 0·원장 0',
  exists (select 1 from auth.users where id = pg_temp.u('301'))
  and exists (select 1 from public.profiles where id = pg_temp.u('301') and role = 'user')
  and pg_temp.bal(pg_temp.u('301')) = 0 and pg_temp.n(pg_temp.u('301'), 'signup_bonus') = 0, '';

insert into r (name, ok, detail)
select '① 기존 회원 소급 없음: 개편 전 회원은 모두 소급 제외 키, 가입 보상 0',
  not exists (select 1 from auth.users u where u.id::text not like '00000000-0000-4000-8000-%'
              and u.created_at < (select min(created_at) from public.point_reward_legacy)
              and (not exists (select 1 from public.point_reward_legacy g where g.event_key = 'signup:' || u.id)
                   or exists (select 1 from public.point_ledger l where l.user_id = u.id and l.kind = 'signup_bonus'))),
  (select count(*) from public.point_reward_legacy where event_key like 'signup:%')::text;

---------------------------------------------------------------------------
-- ② 제작자 첫 승인 100P (반려 → 재신청 → 승인), 두 번째 승인·재요청 0P, 개편 전 승인 제작자 0P
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare j jsonb; begin
  perform pg_temp.as_user(pg_temp.u('c01'));
  perform public.submit_creator_pack('00000000-0000-4000-8000-00000013af01', pg_temp.draft('11-3A 무료 고무패킹 관리', 0));
  perform public.submit_creator_pack('00000000-0000-4000-8000-00000013af02', pg_temp.draft('11-3A 무료 두 번째 팩', 0));
  perform pg_temp.as_user(pg_temp.u('c02'));
  perform public.submit_creator_pack('00000000-0000-4000-8000-00000013af03', pg_temp.draft('11-3A 유료 통살균 팩', 500));
  perform pg_temp.as_user(pg_temp.u('a01'));
  j := public.review_creator_pack('00000000-0000-4000-8000-00000013af01', 1, 'rejected', '출처를 보완해 주세요', null, '{}');
  insert into v values ('reject1', j);
  perform pg_temp.as_user(pg_temp.u('c01'));
  perform public.submit_creator_pack('00000000-0000-4000-8000-00000013af01', pg_temp.draft('11-3A 무료 고무패킹 관리', 0));
  perform pg_temp.as_user(pg_temp.u('a01'));
  j := public.review_creator_pack('00000000-0000-4000-8000-00000013af01', 2, 'approved', null, 'overdue', pg_temp.ok_checks());
  insert into v values ('approve1', j);
  j := public.review_creator_pack('00000000-0000-4000-8000-00000013af01', 2, 'approved', null, 'overdue', pg_temp.ok_checks());
  insert into v values ('approve1_again', j);
  j := public.review_creator_pack('00000000-0000-4000-8000-00000013af02', 1, 'approved', null, 'starter', pg_temp.ok_checks());
  insert into v values ('approve2', j);
  j := public.review_creator_pack('00000000-0000-4000-8000-00000013af03', 1, 'approved', null, 'starter', pg_temp.ok_checks());
  insert into v values ('approve3', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '② 첫 승인(반려 뒤 2차) → C1 +100P 한 번, 원장 근거 = 공개 팩',
  (select j->>'status' from v where k = 'reject1') = 'rejected'
  and (select j->>'status' from v where k = 'approve1') = 'approved'
  and pg_temp.bal(pg_temp.u('c01')) = 600 and pg_temp.n(pg_temp.u('c01'), 'first_approval') = 1
  and (select pack_id from public.point_ledger where user_id = pg_temp.u('c01') and kind = 'first_approval')
      = 'creator-00000000-0000-4000-8000-00000013af01',
  pg_temp.bal(pg_temp.u('c01'))::text;
insert into r (name, ok, detail)
select '② 같은 차수 재요청 already · 두 번째 팩 승인 → 추가 0P',
  (select j->>'status' from v where k = 'approve1_again') = 'already'
  and (select j->>'status' from v where k = 'approve2') = 'approved'
  and pg_temp.bal(pg_temp.u('c01')) = 600 and pg_temp.n(pg_temp.u('c01'), 'first_approval') = 1,
  (select j::text from v where k = 'approve1_again');
insert into r (name, ok, detail)
select '② 개편 전 승인 이력 제작자: 소급 제외 키 있음, 첫 승인 보상 0',
  not exists (select 1 from public.creator_pack_reviews rv join public.creator_packs c on c.id = rv.pack_id
              where rv.decision = 'approved' and c.owner_id::text not like '00000000-0000-4000-8000-%'
                and (not exists (select 1 from public.point_reward_legacy g where g.event_key = 'first_approval:' || c.owner_id)
                     or exists (select 1 from public.point_ledger l where l.user_id = c.owner_id and l.kind = 'first_approval'))),
  (select count(*) from public.point_reward_legacy where event_key like 'first_approval:%')::text;

---------------------------------------------------------------------------
-- ③ 무료 팩 등록 10P · 완료 20P (팩 × 회원 한 번), 반복·재등록·본인·운영 기본 팩 0P
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; f1 text := 'creator-00000000-0000-4000-8000-00000013af01'; begin
  perform pg_temp.as_user(pg_temp.u('101'));
  j := public.add_member_schedule(f1, '{}', t, 7);                insert into v values ('m1_add', j);
  j := public.add_member_schedule(f1, '{}', t + 3, 14);           insert into v values ('m1_add_again', j);
  j := public.complete_member_schedule((select (j->>'id')::uuid from v where k = 'm1_add'), 1);
  insert into v values ('m1_done1', j);
  j := public.complete_member_schedule((select (j->>'id')::uuid from v where k = 'm1_add'), 1);
  insert into v values ('m1_done1_again', j);
  -- 운영 기본 팩(원 제작자 없음)
  j := public.add_member_schedule('washer-drum', '{}', t, 30);    insert into v values ('m1_system', j);
  j := public.complete_member_schedule((j->>'id')::uuid, 1);      insert into v values ('m1_system_done', j);
  -- 본인 팩
  perform pg_temp.as_user(pg_temp.u('c01'));
  j := public.add_member_schedule(f1, '{}', t, 7);                insert into v values ('c1_own', j);
  j := public.complete_member_schedule((j->>'id')::uuid, 1);      insert into v values ('c1_own_done', j);
  -- 다른 회원은 따로 한 번씩
  perform pg_temp.as_user(pg_temp.u('102'));
  j := public.add_member_schedule(f1, '{}', t, 7);                insert into v values ('m2_add', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '③ M1 최초 등록 → C1 +10P(근거: 팩·이용 회원), 재요청 exists 0P',
  (select j->>'status' from v where k = 'm1_add') = 'created' and (select j->>'status' from v where k = 'm1_add_again') = 'exists'
  and (select count(*) from public.point_ledger where user_id = pg_temp.u('c01') and kind = 'free_add'
       and actor_id = pg_temp.u('101') and delta = 10 and pack_id = 'creator-00000000-0000-4000-8000-00000013af01') = 1,
  pg_temp.bal(pg_temp.u('c01'))::text;
insert into r (name, ok, detail)
select '③ M1 최초 완료 → C1 +20P, 같은 회차 재요청 already 0P',
  (select j->>'status' from v where k = 'm1_done1') = 'completed' and (select j->>'status' from v where k = 'm1_done1_again') = 'already'
  and (select count(*) from public.point_ledger where user_id = pg_temp.u('c01') and kind = 'free_complete' and actor_id = pg_temp.u('101')) = 1,
  pg_temp.bal(pg_temp.u('c01'))::text;

-- 다음 날 반복 완료(시각 고정) → 0P
do $$ #variable_conflict use_column
declare j jsonb; begin
  j := public.member_complete_core(pg_temp.u('101'), (select (j->>'id')::uuid from v where k = 'm1_add'), 2, now() + interval '1 day');
  insert into v values ('m1_done2', j);
end $$;
-- 일정 삭제(앞으로의 삭제·보관 기능 가정) → 재등록 → 완료: 같은 팩×회원 키라 0P
delete from public.member_schedules where id = (select (j->>'id')::uuid from v where k = 'm1_add');
do $$ #variable_conflict use_column
declare j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; begin
  perform pg_temp.as_user(pg_temp.u('101'));
  j := public.add_member_schedule('creator-00000000-0000-4000-8000-00000013af01', '{}', t, 7);
  insert into v values ('m1_readd', j);
  j := public.complete_member_schedule((j->>'id')::uuid, 1);
  insert into v values ('m1_readd_done', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '③ 반복 완료·삭제 뒤 재등록·재완료 → 추가 0P (C1 = 600 + 10 + 20 + M2 10)',
  (select j->>'status' from v where k = 'm1_done2') = 'completed'
  and (select j->>'status' from v where k = 'm1_readd') = 'created' and (select j->>'status' from v where k = 'm1_readd_done') = 'completed'
  and pg_temp.n(pg_temp.u('c01'), 'free_add') = 2 and pg_temp.n(pg_temp.u('c01'), 'free_complete') = 1
  and pg_temp.bal(pg_temp.u('c01')) = 640,
  concat_ws(',', pg_temp.bal(pg_temp.u('c01')), pg_temp.n(pg_temp.u('c01'), 'free_add'), pg_temp.n(pg_temp.u('c01'), 'free_complete'));
insert into r (name, ok, detail)
select '③ 본인 팩 등록·완료 0P, 운영 기본 팩 등록·완료는 누구에게도 0P',
  (select j->>'status' from v where k = 'c1_own') = 'created' and (select j->>'status' from v where k = 'c1_own_done') = 'completed'
  and (select j->>'status' from v where k = 'm1_system_done') = 'completed'
  and not exists (select 1 from public.point_ledger where actor_id = pg_temp.u('c01'))
  and not exists (select 1 from public.point_ledger where kind in ('free_add', 'free_complete') and pack_id = 'washer-drum'),
  '';
insert into r (name, ok, detail)
select '③ 이용 회원 본인 잔액은 그대로(개인 청소 완료 자체 보상 없음)',
  pg_temp.bal(pg_temp.u('101')) = 500 and pg_temp.bal(pg_temp.u('102')) = 500, pg_temp.bal(pg_temp.u('101'))::text;

---------------------------------------------------------------------------
-- ④ 유료 500P: 구매자 -500 · 제작자 +400 · 수수료 100, 중복 0, 부족·가격 변경 쓰기 0
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; p text := 'creator-00000000-0000-4000-8000-00000013af03'; begin
  perform pg_temp.as_user(pg_temp.u('b01'));
  j := public.purchase_pack(p, t, 30, 700);          insert into v values ('b1_price', j);   -- 확인 가격 다름
  j := public.purchase_pack(p, t, 30, 500);          insert into v values ('b1_buy', j);
  j := public.purchase_pack(p, t + 5, 14, 500);      insert into v values ('b1_again', j);
  j := public.purchase_pack(p, t, 30, 900);          insert into v values ('b1_again_price', j); -- 이미 산 팩은 가격 비교 전에 exists
end $$;
reset role;
-- B2: 499P (가입 보상을 지우고 499P 지급)
delete from public.point_ledger where user_id = pg_temp.u('b02');
update public.member_wallets set balance = 0 where user_id = pg_temp.u('b02');
select public.grant_demo_points(pg_temp.u('b02'), 499);
do $$ #variable_conflict use_column
declare j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; begin
  perform pg_temp.as_user(pg_temp.u('b02'));
  j := public.purchase_pack('creator-00000000-0000-4000-8000-00000013af03', t, 30, 500);
  insert into v values ('b2_short', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '④ 확인 가격 다름 → price_changed(차감·구매·적립 0)',
  (select j->>'status' from v where k = 'b1_price') = 'price_changed', (select j::text from v where k = 'b1_price');
insert into r (name, ok, detail)
select '④ 500P 구매: B1 500→0, C2 600→1,000(+400, 가입 500·첫 승인 100 뒤), 구매 행 100/400, 원장 purchase·sale 각 1(같은 구매 ID)',
  (select j->>'status' from v where k = 'b1_buy') = 'purchased'
  and pg_temp.bal(pg_temp.u('b01')) = 0 and pg_temp.bal(pg_temp.u('c02')) = 1000
  and exists (select 1 from public.purchases b where b.buyer_id = pg_temp.u('b01') and b.price_points = 500
              and b.fee_points = 100 and b.creator_points = 400 and b.creator_id = pg_temp.u('c02'))
  and (select count(*) from public.point_ledger l join public.purchases b on b.id = l.purchase_id
       where b.buyer_id = pg_temp.u('b01') and ((l.kind = 'purchase' and l.user_id = pg_temp.u('b01') and l.delta = -500)
         or (l.kind = 'sale' and l.user_id = pg_temp.u('c02') and l.delta = 400 and l.actor_id = pg_temp.u('b01')))) = 2,
  concat_ws(',', pg_temp.bal(pg_temp.u('b01')), pg_temp.bal(pg_temp.u('c02')));
insert into r (name, ok, detail)
select '④ 재요청(다른 날짜·다른 확인 가격) → exists, 추가 차감·적립 0',
  (select j->>'status' from v where k = 'b1_again') = 'exists' and (select j->>'status' from v where k = 'b1_again_price') = 'exists'
  and pg_temp.bal(pg_temp.u('b01')) = 0 and pg_temp.bal(pg_temp.u('c02')) = 1000 and pg_temp.n(pg_temp.u('c02'), 'sale') = 1,
  (select j->>'status' from v where k = 'b1_again_price');
insert into r (name, ok, detail)
select '④ 499P → insufficient(부족 1), 구매·원장·적립 0',
  (select j->>'status' from v where k = 'b2_short') = 'insufficient' and (select (j->>'shortfall')::int from v where k = 'b2_short') = 1
  and pg_temp.bal(pg_temp.u('b02')) = 499 and pg_temp.n(pg_temp.u('b02'), 'purchase') = 0
  and pg_temp.bal(pg_temp.u('c02')) = 1000,
  (select j::text from v where k = 'b2_short');

do $$ declare e text; begin
  perform pg_temp.as_user(pg_temp.u('c02'));
  insert into v values ('c2_sales', (select jsonb_agg(to_jsonb(s)) from public.my_sales() s));
end $$;
reset role;
insert into r (name, ok, detail)
select '④ my_sales: 새 판매는 creator_points 400 = credited_points 400',
  (select count(*) from jsonb_array_elements((select j from v where k = 'c2_sales')) x
   where (x->>'creator_points')::int = 400 and (x->>'credited_points')::int = 400) = 1,
  (select j::text from v where k = 'c2_sales');
insert into r (name, ok, detail)
select '④ 개편 전 판매: 기록 그대로, 실제 적립 0(소급 제외 키)',
  not exists (select 1 from before_buys b where not exists (select 1 from public.point_reward_legacy g where g.event_key = 'sale:' || b.id))
  and not exists (select 1 from public.point_ledger l join before_buys b on b.id = l.purchase_id where l.kind = 'sale'),
  (select count(*) from before_buys)::text;

---------------------------------------------------------------------------
-- ⑤ 거래 도중 실패: 적립 단계에서 실패하면 차감·구매·일정까지 전부 취소, 완료 보상 실패면 완료도 취소
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare e text; j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; begin
  begin
    alter table public.point_ledger add constraint zz_block_sale check (kind <> 'sale') not valid;
    perform pg_temp.as_user(pg_temp.u('102'));
    perform public.purchase_pack('creator-00000000-0000-4000-8000-00000013af03', t, 30, 500);
  exception when others then e := sqlstate;
  end;
  reset role;
  insert into v values ('fail_sale', jsonb_build_object('e', e));
  begin
    alter table public.point_ledger add constraint zz_block_done check (kind <> 'free_complete') not valid;
    perform pg_temp.as_user(pg_temp.u('102'));
    perform public.complete_member_schedule((select (j->>'id')::uuid from v where k = 'm2_add'), 1);
    e := 'none';
  exception when others then e := sqlstate;
  end;
  reset role;
  insert into v values ('fail_done', jsonb_build_object('e', e));
end $$;
-- 실패를 일으킨 임시 제약은 위 하위 블록과 함께 되돌아간다(남아 있으면 여기서 지운다)
alter table public.point_ledger drop constraint if exists zz_block_sale;
alter table public.point_ledger drop constraint if exists zz_block_done;
insert into r (name, ok, detail)
select '⑤ 판매 적립 실패 → M2 잔액 500 그대로, 구매·일정·원장 0, C2 1,000 그대로',
  (select j->>'e' from v where k = 'fail_sale') = '23514'
  and pg_temp.bal(pg_temp.u('102')) = 500 and pg_temp.n(pg_temp.u('102'), 'purchase') = 0
  and not exists (select 1 from public.purchases where buyer_id = pg_temp.u('102'))
  and not exists (select 1 from public.member_schedules where user_id = pg_temp.u('102') and routine_id = 'creator-00000000-0000-4000-8000-00000013af03')
  and pg_temp.bal(pg_temp.u('c02')) = 1000,
  (select j::text from v where k = 'fail_sale');
insert into r (name, ok, detail)
select '⑤ 완료 보상 실패 → 완료 기록·회차도 취소(1회차 그대로), 보상 0',
  (select j->>'e' from v where k = 'fail_done') = '23514'
  and not exists (select 1 from public.member_schedule_logs where user_id = pg_temp.u('102'))
  and (select round_no from public.member_schedules where id = (select (j->>'id')::uuid from v where k = 'm2_add')) = 1
  and (select count(*) from public.point_ledger where kind = 'free_complete' and actor_id = pg_temp.u('102')) = 0,
  (select j::text from v where k = 'fail_done');

---------------------------------------------------------------------------
-- ⑥ 묶음: 실제 묶음을 이 트랜잭션에서만 500P로 → 신규 500(제작자 +400), 일부 보유도 500, 전부 보유 0P,
--    0P 재적용, 옛 2,500P 확인 → price_changed, 기존 2,500P 구매자 권한 유지. 묶음으로 생긴 제작자 무료 루틴은 보상 0
---------------------------------------------------------------------------
update public.packs set price_points = 500 where id = 'bundle-first-weekend';
-- 시험 묶음: 제작자 C2 정산, 구성에 C1의 제작자 무료 팩 포함(묶음으로 추가된 루틴 보상 제외 확인)
insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order,
                          source_note, is_demo_content, theme, creator_id, preview_supplies, supply_count, step_count)
values ('zz-113a-bundle', '11-3A 시험 묶음', '시험', 'bundle', '시험', 500, null, 'approved', 999, '시험', true, 'starter',
        pg_temp.u('c02'), '{}', 0, 0);
insert into public.pack_bundle_items (bundle_id, routine_id, device, sort_order) values
  ('zz-113a-bundle', 'washer-drum', 'drum', 1), ('zz-113a-bundle', 'washer-top', 'top', 2),
  ('zz-113a-bundle', 'creator-00000000-0000-4000-8000-00000013af02', null, 3);

do $$ #variable_conflict use_column
declare j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; c0 integer; begin
  c0 := pg_temp.bal((select creator_id from bundle0));
  insert into v values ('bundle_creator0', to_jsonb(c0));
  -- D1: 아무것도 없음 → 실제 묶음 500P
  perform pg_temp.as_user(pg_temp.u('d01'));
  j := public.purchase_bundle('bundle-first-weekend', 'drum', array['washer-drum','bedding-long','drain-deep'],
                              pg_temp.items('washer-drum','bedding-long','drain-deep'), 2500);
  insert into v values ('d1_old_confirm', j);
  j := public.purchase_bundle('bundle-first-weekend', 'drum', array['washer-drum','bedding-long','drain-deep'],
                              pg_temp.items('washer-drum','bedding-long','drain-deep'), 500);
  insert into v values ('d1_buy', j);
  j := public.purchase_bundle('bundle-first-weekend', 'drum', array['washer-drum','bedding-long','drain-deep'],
                              pg_temp.items('washer-drum','bedding-long','drain-deep'), 500);
  insert into v values ('d1_again', j);
  j := public.reapply_bundle('bundle-first-weekend', 'top', array['washer-top'], pg_temp.items('washer-top'));
  insert into v values ('d1_reapply', j);
  -- D2: 침구 보유 → 새 2개, 그래도 500P
  perform pg_temp.as_user(pg_temp.u('d02'));
  perform public.add_member_schedule('bedding-long', '{}', t, 90);
  j := public.purchase_bundle('bundle-first-weekend', 'top', array['washer-top','drain-deep'],
                              pg_temp.items('washer-top','drain-deep'), 500);
  insert into v values ('d2_buy', j);
  -- D3: 전부 보유 → all_exist 0P. 이어서 시험 묶음 구매(제작자 무료 루틴이 묶음으로 추가)
  perform pg_temp.as_user(pg_temp.u('d03'));
  perform public.add_member_schedule('washer-drum', '{}', t, 30);
  perform public.add_member_schedule('bedding-long', '{}', t, 90);
  perform public.add_member_schedule('drain-deep', '{}', t, 30);
  j := public.purchase_bundle('bundle-first-weekend', 'drum', '{}', '[]', 500);
  insert into v values ('d3_all', j);
  j := public.purchase_bundle('zz-113a-bundle', 'top', array['washer-top','creator-00000000-0000-4000-8000-00000013af02'],
                              pg_temp.items('washer-top','creator-00000000-0000-4000-8000-00000013af02'), 500);
  insert into v values ('d3_test_bundle', j);
  j := public.complete_member_schedule((select s.id from public.member_schedules s
        where s.user_id = pg_temp.u('d03') and s.routine_id = 'creator-00000000-0000-4000-8000-00000013af02'), 1);
  insert into v values ('d3_bundle_routine_done', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '⑥ 옛 2,500P 확인 → price_changed(현재 500), 쓰기 0',
  (select j->>'status' from v where k = 'd1_old_confirm') = 'price_changed' and (select (j->>'price')::int from v where k = 'd1_old_confirm') = 500,
  (select j::text from v where k = 'd1_old_confirm');
insert into r (name, ok, detail)
select '⑥ 신규 묶음 500P: D1 500→0, 묶음 제작자 +400, 구매 100/400, 일정 3 added',
  (select j->>'status' from v where k = 'd1_buy') = 'purchased' and pg_temp.bal(pg_temp.u('d01')) = 0
  and exists (select 1 from public.purchases where buyer_id = pg_temp.u('d01') and pack_id = 'bundle-first-weekend'
              and price_points = 500 and fee_points = 100 and creator_points = 400)
  and (select count(*) from public.purchase_schedules l join public.purchases b on b.id = l.purchase_id
       where b.buyer_id = pg_temp.u('d01') and l.link = 'added') = 3,
  pg_temp.bal(pg_temp.u('d01'))::text;
insert into r (name, ok, detail)
select '⑥ 재전송 exists · 0P 재적용(통돌이 reapplied) → 추가 차감·적립 0',
  (select j->>'status' from v where k = 'd1_again') = 'exists' and (select j->>'status' from v where k = 'd1_reapply') = 'reapplied'
  and pg_temp.bal(pg_temp.u('d01')) = 0 and pg_temp.n(pg_temp.u('d01'), 'purchase') = 1,
  (select j->>'status' from v where k = 'd1_reapply');
insert into r (name, ok, detail)
select '⑥ 일부 보유(침구) → 새 2·기존 1, 가격은 같은 500P, 침구 일정 그대로(kept)',
  (select j->>'status' from v where k = 'd2_buy') = 'purchased' and pg_temp.bal(pg_temp.u('d02')) = 0
  and jsonb_array_length((select j->'added' from v where k = 'd2_buy')) = 2
  and jsonb_array_length((select j->'kept' from v where k = 'd2_buy')) = 1,
  (select j::text from v where k = 'd2_buy');
insert into r (name, ok, detail)
select '⑥ 전부 보유 → all_exist 0P, 구매 0',
  (select j->>'status' from v where k = 'd3_all') = 'all_exist'
  and not exists (select 1 from public.purchases where buyer_id = pg_temp.u('d03') and pack_id = 'bundle-first-weekend'),
  (select j->>'status' from v where k = 'd3_all');
insert into r (name, ok, detail)
select '⑥ 묶음 제작자 적립 = 신규 구매 2건 × 400 = +800 (판매 원장 2)',
  pg_temp.bal((select creator_id from bundle0)) - (select (j #>> '{}')::int from v where k = 'bundle_creator0') = 800
  and (select count(*) from public.point_ledger l join public.purchases b on b.id = l.purchase_id
       where l.kind = 'sale' and b.pack_id = 'bundle-first-weekend' and b.buyer_id::text like '00000000-0000-4000-8000-00000013a%') = 2,
  (pg_temp.bal((select creator_id from bundle0)) - (select (j #>> '{}')::int from v where k = 'bundle_creator0'))::text;
insert into r (name, ok, detail)
select '⑥ 묶음으로 추가된 제작자 무료 루틴: 등록·완료 보상 0, 묶음 판매 400은 C2에',
  (select j->>'status' from v where k = 'd3_test_bundle') = 'purchased'
  and (select j->>'status' from v where k = 'd3_bundle_routine_done') = 'completed'
  and (select count(*) from public.point_ledger where actor_id = pg_temp.u('d03') and kind in ('free_add', 'free_complete')) = 0
  and pg_temp.bal(pg_temp.u('c02')) = 1400,
  concat_ws(',', pg_temp.bal(pg_temp.u('c01')), pg_temp.bal(pg_temp.u('c02')));

-- 기존 구매자(개편 전 가격) 권한: 각 구매자로 본문 열람
do $$ declare b record; ok boolean := true; begin
  for b in select * from before_buys loop
    perform pg_temp.as_user(b.buyer_id);
    ok := ok and public.can_read_pack_body(b.pack_id);
    reset role;
  end loop;
  insert into v values ('legacy_access', to_jsonb(ok));
end $$;
insert into r (name, ok, detail)
select '⑥ 기존 구매(2,500P 묶음 포함) 구매 행·당시 금액 그대로, 구매자 본문 권한 유지',
  (select (j #>> '{}')::boolean from v where k = 'legacy_access')
  and (select count(*) from before_buys b join public.purchases p using (id)
       where p.price_points = b.price_points and p.fee_points = b.fee_points and p.creator_points = b.creator_points
         and p.device is not distinct from b.device) = (select count(*) from before_buys),
  (select count(*) from before_buys)::text;

---------------------------------------------------------------------------
-- ⑦ 모의 충전: 정해진 단위만, 같은 요청 한 번, 하루 5회, 잔액 50,000P 상한
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare j jsonb; e1 text; e2 text; e3 text; begin
  perform pg_temp.as_user(pg_temp.u('201'));
  j := public.charge_points(1000, '11111111-0000-4000-8000-00000013a001'); insert into v values ('k_charge', j);
  j := public.charge_points(1000, '11111111-0000-4000-8000-00000013a001'); insert into v values ('k_again', j);
  j := public.charge_points(5000, '11111111-0000-4000-8000-00000013a001'); insert into v values ('k_again_other', j);
  begin perform public.charge_points(1234, '11111111-0000-4000-8000-00000013a002'); exception when others then e1 := sqlerrm; end;
  begin perform public.charge_points(-1000, '11111111-0000-4000-8000-00000013a003'); exception when others then e2 := sqlerrm; end;
  begin perform public.charge_points(1000, null); exception when others then e3 := sqlerrm; end;
  insert into v values ('k_invalid', jsonb_build_array(e1, e2, e3));
  perform public.charge_points(3000, '11111111-0000-4000-8000-00000013a004');
  perform public.charge_points(5000, '11111111-0000-4000-8000-00000013a005');
  perform public.charge_points(1000, '11111111-0000-4000-8000-00000013a006');
  perform public.charge_points(1000, '11111111-0000-4000-8000-00000013a007');
  j := public.charge_points(1000, '11111111-0000-4000-8000-00000013a008'); insert into v values ('k_daily', j);
end $$;
reset role;
select public.grant_demo_points(pg_temp.u('202'), 47000);
do $$ #variable_conflict use_column
declare j jsonb; begin
  perform pg_temp.as_user(pg_temp.u('202'));
  j := public.charge_points(3000, '22222222-0000-4000-8000-00000013a001'); insert into v values ('l_cap', j);
  j := public.charge_points(1000, '22222222-0000-4000-8000-00000013a002'); insert into v values ('l_ok', j);
end $$;
reset role;

insert into r (name, ok, detail)
select '⑦ 1,000P 충전 → 1,500, 같은 요청 재전송(금액 바꿔도) already 원래 금액, 원장 1',
  (select j->>'status' from v where k = 'k_charge') = 'charged'
  and (select j->>'status' from v where k = 'k_again') = 'already'
  and (select j->>'status' from v where k = 'k_again_other') = 'already' and (select (j->>'amount')::int from v where k = 'k_again_other') = 1000
  and (select count(*) from public.point_ledger where user_id = pg_temp.u('201') and kind = 'charge' and event_key like '%00013a001') = 1,
  (select j::text from v where k = 'k_again_other');
insert into r (name, ok, detail)
select '⑦ 임의 금액·음수·요청 ID 없음 거절',
  (select j from v where k = 'k_invalid') = '["invalid_amount", "invalid_amount", "invalid_request"]'::jsonb,
  (select j::text from v where k = 'k_invalid');
insert into r (name, ok, detail)
select '⑦ 하루 5회 뒤 daily_limit, 잔액 = 500 + 1,000 + 3,000 + 5,000 + 1,000 + 1,000',
  (select j->>'status' from v where k = 'k_daily') = 'daily_limit' and pg_temp.bal(pg_temp.u('201')) = 11500
  and pg_temp.n(pg_temp.u('201'), 'charge') = 5,
  pg_temp.bal(pg_temp.u('201'))::text;
insert into r (name, ok, detail)
select '⑦ 잔액 상한: 47,500 + 3,000 → balance_limit, + 1,000 → 48,500 충전',
  (select j->>'status' from v where k = 'l_cap') = 'balance_limit' and (select j->>'status' from v where k = 'l_ok') = 'charged'
  and pg_temp.bal(pg_temp.u('202')) = 48500,
  pg_temp.bal(pg_temp.u('202'))::text;

---------------------------------------------------------------------------
-- ⑧ 권한: 지급·내부 함수·표 직접 쓰기·숨은 열·남의 내역·비회원 차단
---------------------------------------------------------------------------
do $$ declare e text[] := '{}'; x text; n bigint; begin
  perform pg_temp.as_user(pg_temp.u('101'));
  begin perform public.point_post(pg_temp.u('101'), 99999, 'charge', 'hack', null, null, null, ''); x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform public.point_reward_free_use(pg_temp.u('101'), null, 'free_add'); x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform public.grant_demo_points(pg_temp.u('101'), 1000); x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin update public.member_wallets set balance = 99999; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin insert into public.point_ledger (user_id, delta, kind, event_key, balance_after) values (pg_temp.u('101'), 1, 'charge', 'h', 1); x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform count(*) from public.point_reward_legacy; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform event_key from public.point_ledger limit 1; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform actor_id from public.point_ledger limit 1; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  insert into v values ('auth_errors', to_jsonb(e));
  select count(*) into n from public.point_ledger where user_id <> pg_temp.u('101');
  insert into v values ('auth_other_rows', to_jsonb(n));
  select count(*) into n from public.member_wallets where user_id <> pg_temp.u('101');
  insert into v values ('auth_other_wallets', to_jsonb(n));
  -- 제작자는 본인 원장 행(판매·보상)을 읽되 이용 회원·사건 키는 없다
  perform pg_temp.as_user(pg_temp.u('c01'));
  select count(*) into n from public.point_ledger where kind in ('first_approval', 'free_add', 'free_complete');
  insert into v values ('creator_rows', to_jsonb(n));
  perform pg_temp.as_anon();
  e := '{}';
  begin perform public.charge_points(1000, '44444444-0000-4000-8000-00000013a001'); x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform count(*) from public.point_ledger; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  begin perform count(*) from public.member_wallets; x := 'ok'; exception when others then x := sqlstate; end; e := e || x;
  insert into v values ('anon_errors', to_jsonb(e));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑧ 회원: point_post·보상 함수·시연 지급·지갑 수정·원장 삽입·소급 목록·사건 키·이용 회원 열 모두 42501',
  (select j from v where k = 'auth_errors') = '["42501","42501","42501","42501","42501","42501","42501","42501"]'::jsonb,
  (select j::text from v where k = 'auth_errors');
insert into r (name, ok, detail)
select '⑧ 남의 원장·지갑 0행, 제작자는 본인 보상 행 4줄(승인 1·등록 2·완료 1)',
  (select (j #>> '{}')::int from v where k = 'auth_other_rows') = 0 and (select (j #>> '{}')::int from v where k = 'auth_other_wallets') = 0
  and (select (j #>> '{}')::int from v where k = 'creator_rows') = 4,
  concat_ws(',', (select j::text from v where k = 'auth_other_rows'), (select j::text from v where k = 'creator_rows'));
insert into r (name, ok, detail)
select '⑧ 비회원: 충전·원장·지갑 42501',
  (select j from v where k = 'anon_errors') = '["42501","42501","42501"]'::jsonb, (select j::text from v where k = 'anon_errors');

---------------------------------------------------------------------------
-- ⑨ 날짜 변경은 보상과 무관 · 원장 불변식 · 실제 데이터 보존
---------------------------------------------------------------------------
do $$ #variable_conflict use_column
declare j jsonb; s public.member_schedules%rowtype; begin
  select * into s from public.member_schedules where user_id = pg_temp.u('102') and routine_id = 'creator-00000000-0000-4000-8000-00000013af01';
  perform pg_temp.as_user(pg_temp.u('102'));
  j := public.move_member_schedule(s.id, s.round_no, s.due_version, gen_random_uuid(), s.next_due_date + 3);
  insert into v values ('m2_move', j);
end $$;
reset role;
insert into r (name, ok, detail)
select '⑨ 날짜 변경 moved, 보상 원장 변화 없음(M2 이용 보상은 등록 10P 한 줄)',
  (select j->>'status' from v where k = 'm2_move') = 'moved'
  and (select count(*) from public.point_ledger where actor_id = pg_temp.u('102')) = 1,
  (select j->>'status' from v where k = 'm2_move');

-- 구매자 계정 삭제(대시보드 삭제 가정) → 구매자 행·구매는 지워져도 제작자 판매 원장·잔액은 남는다
create temp table c2_before on commit drop as select pg_temp.bal(pg_temp.u('c02')) as b;
delete from auth.users where id = pg_temp.u('b01');
insert into r (name, ok, detail)
select '⑨ 구매자 계정 삭제 → C2 잔액 그대로, 판매 원장 행 유지(구매 연결 null, 사건 키로 근거)',
  pg_temp.bal(pg_temp.u('c02')) = (select b from c2_before)
  and (select count(*) from public.point_ledger where user_id = pg_temp.u('c02') and kind = 'sale'
       and purchase_id is null and actor_id = pg_temp.u('b01') and event_key like 'sale:%') = 1,
  pg_temp.bal(pg_temp.u('c02'))::text;

insert into r (name, ok, detail)
select '⑨ 불변식: 모든 지갑 잔액 = 원장 합 = 마지막 거래 후 잔액, 음수 0, 사건 키 중복 0',
  not exists (
    select 1 from public.member_wallets w
    left join (select user_id, sum(delta) s from public.point_ledger group by user_id) l using (user_id)
    left join lateral (select balance_after from public.point_ledger x where x.user_id = w.user_id order by x.created_at desc, x.id desc limit 1) last on true
    where w.balance <> coalesce(l.s, 0) or w.balance <> coalesce(last.balance_after, 0) or w.balance < 0)
  and (select count(*) from public.point_ledger) = (select count(distinct event_key) from public.point_ledger),
  (select count(*) from public.member_wallets)::text;

insert into r (name, ok, detail)
select '⑨ 보존: 실제 회원 잔액·원장, 기존 구매, 기존 일정, 완료 기록 수(시험분 제외) 그대로',
  (select count(*) from before_wallets b join public.member_wallets w using (user_id) where w.balance = b.balance
     or (user_id = (select creator_id from bundle0))) = (select count(*) from before_wallets)
  and (select count(*) from before_ledger b join public.point_ledger l using (id) where l.delta = b.delta and l.kind = b.kind)
      = (select count(*) from before_ledger)
  and (select count(*) from before_members b join public.member_schedules m using (id)
       where m.next_due_date = b.next_due_date and m.round_no = b.round_no and m.cycle_days = b.cycle_days) = (select count(*) from before_members)
  and (select count(*) from public.member_schedule_logs where user_id::text not like '00000000-0000-4000-8000-%') = (select n from before_logs),
  concat_ws(',', (select count(*) from before_wallets), (select count(*) from before_ledger), (select count(*) from before_members));

select no, name, ok, detail from r order by no;

rollback;
