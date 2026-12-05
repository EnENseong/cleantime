-- 11회차 묶음 팩(기기 선택·부분 중복·묶음 구매·무료 재적용·정산) DB 검증. 마지막 rollback으로 아무것도 남지 않는다.
-- 실행: supabase db query --remote --yes -f supabase/tests/11-bundle-purchases.sql
-- 트랜잭션 안에서만 있는 묶음 'zqx-bundle'(제작자 C)과 사용자: 제작자 C·D, 보유 0개 U0(2,500P 정확), 침구 보유 U1(4,500P),
-- 2개 보유 U2, 3개 보유 U3, 2,499P U4, 중간 실패 U5, 구성 변경 U6, 비구매 N.
-- 판정에 쓰는 고유 문구: 'ZQX-묶음단계', 'ZQX-묶음출처' (테스트 묶음에만 있다)

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

create temp table before_packs on commit drop as select id, title, status, price_points from public.packs;
create temp table before_members on commit drop as select id, next_due_date, round_no, cycle_days from public.member_schedules;
create temp table before_purchases on commit drop as select id, price_points, device, schedule_id from public.purchases;
create temp table before_wallets on commit drop as select user_id, balance from public.member_wallets;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000b1c01', 's11-c@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1d01', 's11-d@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1000', 's11-u0@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1001', 's11-u1@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1002', 's11-u2@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1003', 's11-u3@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1004', 's11-u4@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1005', 's11-u5@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1006', 's11-u6@example.invalid'),
  ('00000000-0000-4000-8000-0000000b1009', 's11-n@example.invalid');
update public.profiles set role = 'creator'
  where id in ('00000000-0000-4000-8000-0000000b1c01', '00000000-0000-4000-8000-0000000b1d01');

-- 11-1회차부터 제작 쓰기(저장·신청·이미지)에는 현재 제작자 약관 동의가 필요하다. 시험 제작자는 동의한 상태로 둔다
do $$ begin
  if to_regclass('public.creator_terms_agreements') is not null then
    execute $q$insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
      select id, public.creator_terms_current(), now(), 'studio' from public.profiles
      where role = 'creator' and id::text like '00000000-0000-4000-8000-%' on conflict do nothing$q$;
  end if;
end $$;


-- 11-3A부터 가입 때 500P(signup_bonus)가 지급된다. 이 시험은 개편 전처럼 시험 사용자를 0P에서 시작한다
-- (가입 보상 자체는 11-3a-points.sql이 본다. 개편 전 DB에서는 지울 행이 없어 결과가 같다)
delete from public.point_ledger where kind = 'signup_bonus' and user_id::text like '00000000-0000-4000-8000-%';
update public.member_wallets set balance = 0 where user_id::text like '00000000-0000-4000-8000-%';

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- 11-2C-2A 보완: 구매 함수는 화면이 확인한 가격을 함께 받는다(20261203120000_expected_price_checks.sql).
-- 회귀 시험은 ‘지금 가격 = 확인 가격’으로 부른다(가격 불일치·구버전 권한 회수는 11-2c-expected-price.sql이 따로 본다)
create function pg_temp.price(p text) returns integer language sql security definer as $$
  select coalesce((select price_points from public.packs where id = p), 0);
$$;
grant execute on function pg_temp.price(text) to authenticated, anon;


create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
end $$;

/* 시험용 일정(운영 데이터 경로로 직접 만든다): 사용자, 루틴, 다음 예정일, 주기 */
create function pg_temp.sched(u text, routine text, due date, cycle int) returns uuid language sql as $$
  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (u::uuid, routine, due, due, cycle) returning id;
$$;

/* 지금 세션이 보는 묶음: 행·구성·작업 순서 수·출처·고유 문구 */
create function pg_temp.view_of(p text) returns jsonb language sql as $$
  select jsonb_build_object(
    'row', (select count(*) from public.packs where id = p),
    'items', (select count(*) from public.pack_bundle_items where bundle_id = p),
    'steps', (select count(*) from public.pack_bundle_steps where bundle_id = p),
    'zqx', (select count(*) from public.pack_bundle_steps where bundle_id = p and body like 'ZQX-묶음단계%'),
    'source', public.pack_source(p));
$$;

/* 화면이 새 일정 입력으로 보내는 값 */
create function pg_temp.item(routine text, due date, cycle int) returns jsonb language sql as $$
  select jsonb_build_object('routine_id', routine, 'first_due', due::text, 'cycle', cycle::text);
$$;

-- 테스트 묶음(롤백 안): 드럼/통돌이 중 하나 + 침구 + 배수구, 작업 순서 3단계(기기별 1개씩 + 공통 1개)
insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order,
                          source_note, is_demo_content, theme, creator_id, preview_supplies, supply_count, step_count)
values ('zqx-bundle', 'ZQX 주말 묶음', '세 루틴 묶음', 'bundle', '드럼 또는 통돌이', 2500, null, 'approved', 999,
        'ZQX-묶음출처', true, 'starter', '00000000-0000-4000-8000-0000000b1c01', array['고무장갑', '중성세제'], 9, 2);
insert into public.pack_bundle_items (bundle_id, routine_id, device, sort_order) values
  ('zqx-bundle', 'washer-drum', 'drum', 1), ('zqx-bundle', 'washer-top', 'top', 2),
  ('zqx-bundle', 'bedding-long', null, 3), ('zqx-bundle', 'drain-deep', null, 4);
insert into public.pack_bundle_steps (bundle_id, step_no, day, routine_id, device, body) values
  ('zqx-bundle', 1, 'sat', 'washer-drum', 'drum', 'ZQX-묶음단계 드럼'),
  ('zqx-bundle', 2, 'sat', 'washer-top', 'top', 'ZQX-묶음단계 통돌이'),
  ('zqx-bundle', 3, 'sun', 'bedding-long', null, 'ZQX-묶음단계 침구');

-- 시작 잔액
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1000', 2500);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1001', 4500);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1002', 4500);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1003', 4500);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1004', 2499);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1005', 3000);
select public.grant_demo_points('00000000-0000-4000-8000-0000000b1006', 3000);

-- 보유 일정: U1 침구(완료 1회 + 이번 회차 체크), U2 드럼·배수구, U3 드럼·침구·배수구
create temp table ids (k text primary key, id uuid) on commit drop;
grant all on ids to authenticated, anon;
insert into ids values
  ('u1_bed', pg_temp.sched('00000000-0000-4000-8000-0000000b1001', 'bedding-long', current_date - 3, 90)),
  ('u2_drum', pg_temp.sched('00000000-0000-4000-8000-0000000b1002', 'washer-drum', current_date + 5, 30)),
  ('u2_drain', pg_temp.sched('00000000-0000-4000-8000-0000000b1002', 'drain-deep', current_date + 9, 14)),
  ('u3_drum', pg_temp.sched('00000000-0000-4000-8000-0000000b1003', 'washer-drum', current_date + 1, 30)),
  ('u3_bed', pg_temp.sched('00000000-0000-4000-8000-0000000b1003', 'bedding-long', current_date + 2, 90)),
  ('u3_drain', pg_temp.sched('00000000-0000-4000-8000-0000000b1003', 'drain-deep', current_date + 3, 30));
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1001');
do $$ declare s uuid := (select id from ids where k = 'u1_bed'); begin
  perform public.complete_member_schedule(s, 1);
  perform public.set_member_step_check(s, 2, ':1', true);
end $$;
reset role;
create temp table u1_bed_before on commit drop as
  select s.next_due_date, s.cycle_days, s.round_no, s.last_done_date,
         (select count(*) from public.member_schedule_logs l where l.schedule_id = s.id) logs,
         (select count(*) from public.member_round_checks c where c.schedule_id = s.id) checks
  from public.member_schedules s where s.id = (select id from ids where k = 'u1_bed');
grant select on u1_bed_before to authenticated;

-- ① 구매 전(비회원·비구매 회원): 묶음 행·구성 4개는 공개, 작업 순서·출처·고유 문구 0
select pg_temp.as_anon();
do $$ declare v jsonb; begin
  v := pg_temp.view_of('zqx-bundle');
  insert into r (name, ok, detail) values ('비회원: 묶음 요약·구성 4개 공개, 작업 순서 0·출처 없음',
    (v->>'row')::int = 1 and (v->>'items')::int = 4 and (v->>'steps')::int = 0 and v->>'source' is null and (v->>'zqx')::int = 0, v::text);
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1009');
do $$ declare v jsonb; begin
  v := pg_temp.view_of('zqx-bundle');
  insert into r (name, ok, detail) values ('비구매 회원: 비회원과 같은 미리보기',
    (v->>'items')::int = 4 and (v->>'steps')::int = 0 and v->>'source' is null, v::text);
end $$;

-- ② 묶음은 무료 등록·단일 구매 함수로 일정이 될 수 없다. 기기 없음·모르는 기기는 거절. 본인 묶음 거절
do $$ declare e1 text; e2 text; e3 text; e4 text; begin
  begin perform public.add_member_schedule('zqx-bundle', '{}', current_date, 30); exception when others then e1 := sqlerrm; end;
  begin perform public.purchase_pack('zqx-bundle', current_date, 30, pg_temp.price('zqx-bundle')); exception when others then e2 := sqlerrm; end;
  begin perform public.purchase_bundle('zqx-bundle', null, '{}', '[]', pg_temp.price('zqx-bundle')); exception when others then e3 := sqlerrm; end;
  begin perform public.purchase_bundle('zqx-bundle', 'dryer', '{}', '[]', pg_temp.price('zqx-bundle')); exception when others then e4 := sqlerrm; end;
  insert into r (name, ok, detail) values ('거절: 무료 등록·단일 구매로 묶음 등록 불가, 기기 미선택·허용 밖 기기 invalid_device',
    e1 = 'pack_unavailable' and e2 = 'pack_unavailable' and e3 = 'invalid_device' and e4 = 'invalid_device'
    and (select count(*) from public.member_schedules) = 0 and (select count(*) from public.purchases) = 0,
    concat_ws(' | ', e1, e2, e3, e4));
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1c01');
do $$ declare e text; begin
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'bedding-long', 'drain-deep'], '[]', pg_temp.price('zqx-bundle'));
  exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('본인 묶음 구매 거절 own_pack', e = 'own_pack', e);
end $$;

-- ③ 보유 0개 · 잔액 = 가격(2,500P): 일정 3개 추가·0P·구매 1(2,500/500/2,000·기기 drum)·원장·연결 3(added)
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1000');
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'bedding-long', 'drain-deep'], jsonb_build_array(
         pg_temp.item('washer-drum', current_date + 5, 30), pg_temp.item('bedding-long', current_date + 6, 90),
         pg_temp.item('drain-deep', current_date + 6, 30)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('보유 0개·2,500P 정확: purchased, 일정 3, 잔액 0, 2,500=500+2,000, 연결 added 3',
    j->>'status' = 'purchased' and jsonb_array_length(j->'added') = 3 and jsonb_array_length(j->'kept') = 0
    and (select balance from public.member_wallets) = 0
    and (select count(*) from public.member_schedules) = 3
    and (select price_points = 2500 and fee_points = 500 and creator_points = 2000 and device = 'drum' and schedule_id is null
               and creator_id = '00000000-0000-4000-8000-0000000b1c01' from public.purchases)
    and (select array_agg(delta order by id) from public.point_ledger) = array[2500, -2500]
    and (select count(*) from public.purchase_schedules where link = 'added') = 3
    and not exists (select 1 from public.member_schedules where routine_id = 'washer-top'),
    j::text);
end $$;

-- ④ 침구 보유(U1, 4,500P): 화면이 본 구성(새 2개)과 다르면 changed — 쓰기 없음
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1001');
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'bedding-long', 'drain-deep'], jsonb_build_array(
         pg_temp.item('washer-drum', current_date + 5, 30), pg_temp.item('bedding-long', current_date + 5, 90),
         pg_temp.item('drain-deep', current_date + 6, 30)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('구성 변경(옛 화면 3개 → 실제 2개): changed + 새 구성, 차감·구매·일정 0',
    j->>'status' = 'changed' and j->'missing' = '["washer-drum", "drain-deep"]'::jsonb and jsonb_array_length(j->'kept') = 1
    and (select balance from public.member_wallets) = 4500 and (select count(*) from public.purchases) = 0
    and (select count(*) from public.member_schedules) = 1, j::text);
end $$;

-- ⑤ 입력 검증: 주기 0, 날짜 형식·범위, 빠진 루틴과 다른 목록 → 거절, 쓰기 없음
do $$ declare e1 text; e2 text; e3 text; e4 text; begin
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'drain-deep'], jsonb_build_array(
          pg_temp.item('washer-drum', current_date, 0), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  exception when others then e1 := sqlerrm; end;
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'drain-deep'], jsonb_build_array(
          jsonb_build_object('routine_id', 'washer-drum', 'first_due', '2026-13-40', 'cycle', '30'), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  exception when others then e2 := sqlerrm; end;
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'drain-deep'], jsonb_build_array(
          pg_temp.item('washer-drum', current_date + 400, 30), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  exception when others then e3 := sqlerrm; end;
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'drain-deep'], jsonb_build_array(
          pg_temp.item('washer-drum', current_date, 30), pg_temp.item('washer-top', current_date, 60)), pg_temp.price('zqx-bundle'));
  exception when others then e4 := sqlerrm; end;
  insert into r (name, ok, detail) values ('입력 거절: invalid_cycle·invalid_date(형식·범위)·invalid_items, 쓰기 0',
    e1 = 'invalid_cycle' and e2 = 'invalid_date' and e3 = 'invalid_date' and e4 = 'invalid_items'
    and (select balance from public.member_wallets) = 4500 and (select count(*) from public.purchases) = 0
    and (select count(*) from public.member_schedules) = 1, concat_ws(' | ', e1, e2, e3, e4));
end $$;

-- ⑥ 부분 중복 대표 장면: 새 2개를 서로 다른 날짜·주기로 → 4,500 → 2,000P, 새 일정 값 그대로, 침구 일정·완료·체크 보존
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'drum', array['drain-deep', 'washer-drum'], jsonb_build_array(
         pg_temp.item('washer-drum', current_date + 5, 28), pg_temp.item('drain-deep', current_date + 6, 21)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('부분 중복(침구 보유): 새 2·기존 1, 4,500→2,000P, 입력한 날짜·주기 저장, 침구 그대로',
    j->>'status' = 'purchased' and jsonb_array_length(j->'added') = 2 and jsonb_array_length(j->'kept') = 1
    and (j->>'balance')::int = 2000 and (select balance from public.member_wallets) = 2000
    and (select first_due_date = current_date + 5 and next_due_date = current_date + 5 and cycle_days = 28
         from public.member_schedules where routine_id = 'washer-drum')
    and (select first_due_date = current_date + 6 and cycle_days = 21 from public.member_schedules where routine_id = 'drain-deep')
    and (select row(s.next_due_date, s.cycle_days, s.round_no, s.last_done_date,
                    (select count(*) from public.member_schedule_logs l where l.schedule_id = s.id),
                    (select count(*) from public.member_round_checks c where c.schedule_id = s.id))
         from public.member_schedules s where s.routine_id = 'bedding-long')
        = (select row(next_due_date, cycle_days, round_no, last_done_date, logs, checks) from u1_bed_before)
    and (select array_agg(link order by routine_id) from public.purchase_schedules) = array['kept', 'added', 'added']
    and (select schedule_id from public.purchase_schedules where routine_id = 'bedding-long') = (select id from ids where k = 'u1_bed'),
    j::text);
end $$;

-- ⑦ 재전송(새로고침·응답 유실 뒤 같은 요청, 다른 값으로 와도): exists + 저장된 연결, 재차감·덮어쓰기 없음
do $$ declare j1 jsonb; j2 jsonb; begin
  j1 := public.purchase_bundle('zqx-bundle', 'drum', array['drain-deep', 'washer-drum'], jsonb_build_array(
          pg_temp.item('washer-drum', current_date + 5, 28), pg_temp.item('drain-deep', current_date + 6, 21)), pg_temp.price('zqx-bundle'));
  j2 := public.purchase_bundle('zqx-bundle', 'top', array['washer-top'], jsonb_build_array(pg_temp.item('washer-top', current_date, 60)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('재전송: exists(같은 구매·연결 3), 잔액 2,000 그대로, 구매 1·원장 2·일정 3',
    j1->>'status' = 'exists' and j2->>'status' = 'exists' and jsonb_array_length(j1->'links') = 3 and j1->>'device' = 'drum'
    and (j2->>'balance')::int = 2000 and (select count(*) from public.purchases) = 1
    and (select count(*) from public.point_ledger) = 2 and (select count(*) from public.member_schedules) = 3
    and (select cycle_days from public.member_schedules where routine_id = 'washer-drum') = 28,
    concat_ws(' | ', j1, j2));
end $$;

-- ⑧ 구매자에게만 작업 순서·출처가 열린다 (U1 열림, 비구매 N·비회원은 그대로 잠김)
do $$ declare v jsonb; begin
  v := pg_temp.view_of('zqx-bundle');
  insert into r (name, ok, detail) values ('구매자: 작업 순서 3·출처 열림',
    (v->>'steps')::int = 3 and (v->>'zqx')::int = 3 and v->>'source' = 'ZQX-묶음출처', v::text);
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1009');
insert into r (name, ok, detail)
select '계정 전환(비구매 N): 작업 순서 0·출처 없음·구매 연결 0행',
  (v->>'steps')::int = 0 and v->>'source' is null and (select count(*) from public.purchase_schedules) = 0, v::text
from (select pg_temp.view_of('zqx-bundle') v) x;
select pg_temp.as_anon();
insert into r (name, ok, detail)
select '로그아웃(비회원): 작업 순서 0', (v->>'steps')::int = 0 and v->>'source' is null, v::text
from (select pg_temp.view_of('zqx-bundle') v) x;

-- ⑨ 보유 2개(U2: 드럼·배수구): 침구 1개만 추가, 기존 두 일정 날짜·주기 그대로
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1002');
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'drum', array['bedding-long'], jsonb_build_array(pg_temp.item('bedding-long', current_date + 7, 90)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('보유 2개: 새 1·기존 2, 2,000P 남음, 기존 일정 그대로',
    j->>'status' = 'purchased' and jsonb_array_length(j->'added') = 1 and jsonb_array_length(j->'kept') = 2
    and (select balance from public.member_wallets) = 2000 and (select count(*) from public.member_schedules) = 3
    and (select next_due_date = current_date + 5 and cycle_days = 30 from public.member_schedules where routine_id = 'washer-drum')
    and (select next_due_date = current_date + 9 and cycle_days = 14 from public.member_schedules where routine_id = 'drain-deep'),
    j::text);
end $$;

-- ⑩ 보유 3개(U3): all_exist — 차감·구매·원장·판매 0, 본문은 미리보기 그대로
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1003');
do $$ declare j jsonb; v jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'drum', '{}', '[]', pg_temp.price('zqx-bundle'));
  v := pg_temp.view_of('zqx-bundle');
  insert into r (name, ok, detail) values ('보유 3개: all_exist + 기존 3개, 잔액 4,500·구매 0·구매 원장 0, 작업 순서 잠김',
    j->>'status' = 'all_exist' and jsonb_array_length(j->'kept') = 3 and (j->>'balance')::int = 4500
    and (select balance from public.member_wallets) = 4500 and (select count(*) from public.purchases) = 0
    and (select count(*) from public.point_ledger where kind = 'purchase') = 0 and (v->>'steps')::int = 0,
    concat_ws(' | ', j, v));
end $$;

-- ⑪ 2,499P(1P 부족): insufficient, 쓰기 없음
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1004');
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'top', array['washer-top', 'bedding-long', 'drain-deep'], jsonb_build_array(
         pg_temp.item('washer-top', current_date, 60), pg_temp.item('bedding-long', current_date, 90), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('2,499P: insufficient 부족 1P, 잔액·일정·구매 0 변화',
    j->>'status' = 'insufficient' and (j->>'shortfall')::int = 1 and (select balance from public.member_wallets) = 2499
    and (select count(*) from public.member_schedules) = 0 and (select count(*) from public.purchases) = 0, j::text);
end $$;

-- ⑫ 중간 실패(마지막 일정 연결 단계에서 제약 위반) → 차감·구매·원장·새 일정·판매 모두 0. 원인 제거 후 재시도 → 성공
reset role;
alter table public.purchase_schedules add constraint t_fail_link
  check (link <> 'added' or routine_id <> 'drain-deep' or purchase_id is null) not valid;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1005');
do $$ declare e text; begin
  begin perform public.purchase_bundle('zqx-bundle', 'top', array['washer-top', 'bedding-long', 'drain-deep'], jsonb_build_array(
          pg_temp.item('washer-top', current_date, 60), pg_temp.item('bedding-long', current_date, 90), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('중간 실패: 잔액 3,000 그대로, 구매·구매 원장·일정·연결 0',
    e = '23514' and (select balance from public.member_wallets) = 3000 and (select count(*) from public.purchases) = 0
    and (select count(*) from public.point_ledger where kind = 'purchase') = 0 and (select count(*) from public.member_schedules) = 0,
    e);
end $$;
reset role;
alter table public.purchase_schedules drop constraint t_fail_link;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1005');
do $$ declare j jsonb; begin
  j := public.purchase_bundle('zqx-bundle', 'top', array['washer-top', 'bedding-long', 'drain-deep'], jsonb_build_array(
         pg_temp.item('washer-top', current_date, 60), pg_temp.item('bedding-long', current_date, 90), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  insert into r (name, ok, detail) values ('원인 제거 후 재시도: purchased, 500P 남음, 일정 3(통돌이)',
    j->>'status' = 'purchased' and (select balance from public.member_wallets) = 500
    and (select count(*) from public.member_schedules) = 3 and exists (select 1 from public.member_schedules where routine_id = 'washer-top'),
    j::text);
end $$;

-- ⑬ 판정 뒤 저장 직전에 같은 루틴이 다른 경로로 담김(원장 기록 시점의 임시 트리거로 재현) → composition_changed, 전부 되돌림
reset role;
create function pg_temp.sneak() returns trigger language plpgsql as $$
begin
  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (new.user_id, 'drain-deep', current_date, current_date, 30) on conflict do nothing;
  return new;
end $$;
create trigger t_sneak after insert on public.point_ledger for each row
  when (new.user_id = '00000000-0000-4000-8000-0000000b1006' and new.kind = 'purchase') execute function pg_temp.sneak();
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1006');
do $$ declare e text; begin
  begin perform public.purchase_bundle('zqx-bundle', 'drum', array['washer-drum', 'bedding-long', 'drain-deep'], jsonb_build_array(
          pg_temp.item('washer-drum', current_date, 30), pg_temp.item('bedding-long', current_date, 90), pg_temp.item('drain-deep', current_date, 30)), pg_temp.price('zqx-bundle'));
  exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('저장 직전 구성 변경: composition_changed, 잔액 3,000·구매 0·일정 0(끼어든 일정도 함께 되돌림)',
    e = 'composition_changed' and (select balance from public.member_wallets) = 3000 and (select count(*) from public.purchases) = 0
    and (select count(*) from public.member_schedules) = 0, e);
end $$;
reset role;
drop trigger t_sneak on public.point_ledger;

-- ⑭ 무료 재적용: U1이 드럼으로 산 뒤 통돌이로 → 통돌이 1개만 추가, 0P(잔액·원장·판매 그대로), 드럼 일정 보존, 현재 기기 top
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1001');
do $$ declare c jsonb; j jsonb; again jsonb; begin
  c := public.reapply_bundle('zqx-bundle', 'top', array['washer-top', 'bedding-long'], jsonb_build_array(
         pg_temp.item('washer-top', current_date, 60), pg_temp.item('bedding-long', current_date, 90)));
  j := public.reapply_bundle('zqx-bundle', 'top', array['washer-top'], jsonb_build_array(pg_temp.item('washer-top', current_date + 12, 45)));
  again := public.reapply_bundle('zqx-bundle', 'top', '{}', '[]');
  insert into r (name, ok, detail) values ('무료 재적용(드럼→통돌이): 옛 구성 changed, 통돌이 1개 reapplied, 다시 all_exist, 0P',
    c->>'status' = 'changed' and j->>'status' = 'reapplied' and jsonb_array_length(j->'added') = 1 and again->>'status' = 'all_exist'
    and (select balance from public.member_wallets) = 2000 and (select count(*) from public.point_ledger) = 2
    and (select count(*) from public.purchases) = 1 and (select device from public.purchases) = 'top'
    and (select count(*) from public.member_schedules) = 4
    and (select cycle_days = 45 and first_due_date = current_date + 12 from public.member_schedules where routine_id = 'washer-top')
    and exists (select 1 from public.member_schedules where routine_id = 'washer-drum')
    and (select link from public.purchase_schedules where routine_id = 'washer-top') = 'reapplied',
    concat_ws(' | ', c, j, again));
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1003');
do $$ declare e text; begin
  begin perform public.reapply_bundle('zqx-bundle', 'drum', '{}', '[]'); exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('구매하지 않은 회원의 무료 재적용 거절 not_purchased', e = 'not_purchased', e);
end $$;

-- ⑮ 묶음 일정 하나 완료 → 같은 묶음의 다른 두 일정 날짜·회차·체크 그대로
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1001');
do $$ declare j jsonb; s uuid := (select id from public.member_schedules where routine_id = 'washer-drum');
  before jsonb := (select jsonb_agg(jsonb_build_array(routine_id, next_due_date, round_no) order by routine_id)
                   from public.member_schedules where routine_id <> 'washer-drum');
begin
  j := public.complete_member_schedule(s, 1);
  insert into r (name, ok, detail) values ('일정 하나 완료: 드럼만 다음 회차, 나머지 세 일정·침구 체크 그대로',
    j->>'status' = 'completed'
    and (select round_no from public.member_schedules where id = s) = 2
    and (select jsonb_agg(jsonb_build_array(routine_id, next_due_date, round_no) order by routine_id)
         from public.member_schedules where routine_id <> 'washer-drum') = before
    and (select count(*) from public.member_round_checks c join public.member_schedules m on m.id = c.schedule_id
         where m.routine_id = 'bedding-long') = 1,
    j::text);
end $$;

-- ⑯ 직접 쓰기·함수 권한: 연결 표 삽입·구매 기기 수정 거부, 비회원은 묶음 구매·재적용 실행 불가, 내부 도우미 실행 불가
do $$ declare e1 text; e2 text; e3 text; begin
  begin insert into public.purchase_schedules (purchase_id, routine_id, link) select id, 'washer-top', 'added' from public.purchases;
  exception when others then e1 := sqlstate; end;
  begin update public.purchases set device = 'drum'; exception when others then e2 := sqlstate; end;
  begin perform public.bundle_routines('zqx-bundle', 'drum'); exception when others then e3 := sqlstate; end;
  insert into r (name, ok, detail) values ('직접 쓰기 거부: 연결 삽입·기기 수정·내부 도우미 42501',
    e1 = '42501' and e2 = '42501' and e3 = '42501', concat_ws(' | ', e1, e2, e3));
end $$;
select pg_temp.as_anon();
do $$ declare e1 text; e2 text; begin
  begin perform public.purchase_bundle('zqx-bundle', 'drum', '{}', '[]', pg_temp.price('zqx-bundle')); exception when others then e1 := sqlstate; end;
  begin perform public.reapply_bundle('zqx-bundle', 'drum', '{}', '[]'); exception when others then e2 := sqlstate; end;
  insert into r (name, ok, detail) values ('비회원: 묶음 구매·재적용 실행 거부', e1 = '42501' and e2 = '42501', concat_ws(' | ', e1, e2));
end $$;

-- ⑰ 정산: 제작자 C의 판매 = 묶음 구매 4건(U0·U1·U2·U5) = 10,000 = 수수료 2,000 + 수익 8,000. 재적용·전부 보유·실패는 0건. D는 0건
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1c01');
insert into r (name, ok, detail)
select '제작자 C: my_sales 4건 10,000 = 2,000 + 8,000 (재적용·전부 보유·실패·부족은 판매 아님)',
  count(*) = 4 and sum(price_points) = 10000 and sum(fee_points) = 2000 and sum(creator_points) = 8000
  and bool_and(pack_id = 'zqx-bundle'),
  concat_ws(' | ', count(*), sum(price_points), sum(fee_points), sum(creator_points))
from public.my_sales();
select pg_temp.as_user('00000000-0000-4000-8000-0000000b1d01');
insert into r (name, ok, detail) select '다른 제작자 D: my_sales 0건', count(*) = 0, count(*)::text from public.my_sales();

-- ⑱ 운영 묶음이 공개돼 있으면(ops/11-publish-bundle.sql 적용 뒤) 정산 대상·가격·구성 확인. 없으면 적용 전 단계로 표시
reset role;
insert into r (name, ok, detail)
select case when b.id is null then '운영 묶음 미공개(적용 전 단계): 검사 생략'
            else '운영 묶음: 2,500P(11-3A 가격 변경 뒤 500P)·제작자 계정 정산·구성 4(드럼·통돌이·침구·배수구)·작업 8' end,
  b.id is null or (b.price_points in (2500, 500) and exists (select 1 from public.profiles pr where pr.id = b.creator_id and pr.role = 'creator') and b.status = 'approved'
    and (select count(*) from public.pack_bundle_items where bundle_id = b.id) = 4
    and (select count(*) from public.pack_bundle_steps where bundle_id = b.id) = 8),
  coalesce(b.price_points::text, '없음')
from (select 1) one left join public.packs b on b.id = 'bundle-first-weekend';

-- ⑲ 보존: 기존 팩·가격, 기존 회원 일정, 기존 구매·지갑 그대로
insert into r (name, ok, detail)
select '보존: 기존 팩·회원 일정·구매·잔액 그대로',
  (select count(*) from before_packs b join public.packs p using (id) where p.title = b.title and p.status = b.status and p.price_points = b.price_points)
    = (select count(*) from before_packs)
  and (select count(*) from before_members b join public.member_schedules m using (id)
       where m.next_due_date = b.next_due_date and m.round_no = b.round_no and m.cycle_days = b.cycle_days) = (select count(*) from before_members)
  and (select count(*) from before_purchases b join public.purchases p using (id)
       where p.price_points = b.price_points and p.device is not distinct from b.device and p.schedule_id is not distinct from b.schedule_id)
    = (select count(*) from before_purchases)
  and (select count(*) from before_wallets b join public.member_wallets w using (user_id) where w.balance = b.balance)
    = (select count(*) from before_wallets),
  concat_ws(' | ', (select count(*) from before_packs), (select count(*) from before_members), (select count(*) from before_purchases));

select no, name, ok, detail from r order by no;

rollback;
