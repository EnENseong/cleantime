-- 10회차 유료 팩 열람 권한(D14)·모의 구매·정산 DB 검증 (마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/10-paid-purchases.sql
-- 트랜잭션 안에서만 있는 사용자: 제작자 C·D, 구매 회원 A, 비구매 회원 B, 0P 회원 Z, 경계 E(500P)·F(499P), 실패 G, 두 팩 H, 운영자 M.
-- 보류 시점(10-A·B)에는 승인 대신 내부 발행 함수로 테스트 승인본을 만들고, 개방 후(10-C)에는 실제 심사 함수로 승인한다(①).
-- 판정에 쓰는 고유 문구: 'ZQX-단계', 'ZQX-준비물', 'ZQX-출처' (테스트 본문에만 있다)

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

create temp table before_packs on commit drop as select id, title, status, price_points from public.packs;
create temp table before_members on commit drop as select id, next_due_date, round_no, cycle_days from public.member_schedules;
create temp table before_reviews on commit drop as select pack_id, revision, decision from public.creator_pack_reviews;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000a0c1', 's10-c@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0d1', 's10-d@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0a1', 's10-a@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0b1', 's10-b@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0f0', 's10-z@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0e1', 's10-e@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0f1', 's10-f@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0a7', 's10-g@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0a8', 's10-h@example.invalid'),
  ('00000000-0000-4000-8000-00000000a0d9', 's10-m@example.invalid');
update public.profiles set role = 'creator'
  where id in ('00000000-0000-4000-8000-00000000a0c1', '00000000-0000-4000-8000-00000000a0d1');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000a0d9';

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

create function pg_temp.paid_draft(t text, price int) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'summary', '한 달에 한 번 통살균과 고무패킹을 끝내요.', 'category', 'washer',
    'condition_label', '드럼 세탁기', 'price_points', price, 'cycle_days', 30, 'source_note', 'ZQX-출처 제조사 안내',
    'supplies', jsonb_build_array(
      jsonb_build_object('name', '산소계 세탁조 클리너', 'purpose', '통살균', 'criteria', 'ZQX-준비물 기준'),
      jsonb_build_object('name', '산소계 표백제', 'purpose', '패킹 닦기', 'criteria', ''),
      jsonb_build_object('name', 'ZQX-준비물 핀셋', 'purpose', '노즐 이물질', 'criteria', '')),
    'steps', jsonb_build_array('ZQX-단계 1 클리너를 넣는다', 'ZQX-단계 2 통살균을 돌린다', 'ZQX-단계 3 패킹을 닦는다'));
$$;

/* 역할별 열람 결과 한 줄: 팩 행·미리보기 / 하위 행 수 / 출처 / 고유 문구 노출 */
create function pg_temp.view_of(p text) returns jsonb language sql as $$
  select jsonb_build_object(
    'row', (select count(*) from public.packs where id = p),
    'preview', (select preview_supplies from public.packs where id = p),
    'counts', (select array[supply_count, step_count] from public.packs where id = p),
    'price', (select price_points from public.packs where id = p),
    'links', (select count(*) from public.pack_supplies where pack_id = p),
    'steps', (select count(*) from public.pack_steps where pack_id = p),
    'own_supplies', (select count(*) from public.supplies where id like p || '-s%'),
    'source', public.pack_source(p),
    'zqx', (select count(*) from public.pack_steps where pack_id = p and body like 'ZQX-단계%')
         + (select count(*) from public.supplies where id like p || '-s%' and (name like 'ZQX%' or criteria like 'ZQX%')));
$$;

-- 테스트 유료 신청 2건(500P, 300P)과 무료 기준 팩
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0c1');
do $$ begin
  perform public.submit_creator_pack('50000000-0000-4000-8000-000000000001', pg_temp.paid_draft('ZQX 유료 통살균 팩', 500));
  perform public.submit_creator_pack('50000000-0000-4000-8000-000000000002', pg_temp.paid_draft('ZQX 두 번째 유료 팩', 300));
end $$;

-- 단계 판정: 심사 함수에 유료 보류(paid_hold)가 남아 있으면 보류 시점(10-A·B), 없으면 개방 후(10-C)
create function pg_temp.paid_open() returns boolean language sql as $$
  select position('paid_hold' in pg_get_functiondef('public.review_creator_pack(uuid,integer,text,text,text,jsonb)'::regprocedure)) = 0;
$$;

-- ① 보류 시점(10-A·B): 운영자가 승인해도 paid_hold, 공개본 0, 심사 중 유지
--    개방 후(10-C): 같은 신청 차수를 정상 승인 → 공개본 1건(제출 가격 그대로)
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0d9');
do $$ declare j jsonb; j2 jsonb; ok_checks jsonb := '{"safety":true,"source":true,"completeness":true,"theme_fit":true}'; begin
  j := public.review_creator_pack('50000000-0000-4000-8000-000000000001', 1, 'approved', null, 'overdue', ok_checks);
  if pg_temp.paid_open() then
    j2 := public.review_creator_pack('50000000-0000-4000-8000-000000000002', 1, 'approved', null, 'overdue', ok_checks);
    insert into r (name, ok, detail) values ('개방 후(10-C): 유료 승인 → approved, 공개본 1건씩, 심사 기록 1건',
      j->>'status' = 'approved' and j2->>'status' = 'approved'
      and (select count(*) from public.packs where origin_creator_pack_id = '50000000-0000-4000-8000-000000000001') = 1
      and (select status from public.creator_packs where id = '50000000-0000-4000-8000-000000000001') = 'approved'
      and (select count(*) from public.creator_pack_reviews where pack_id = '50000000-0000-4000-8000-000000000001') = 1,
      concat_ws(' | ', j, j2));
  else
    insert into r (name, ok, detail) values ('보류 시점(10-A·B): 유료 승인 → paid_hold, 공개본 0, 심사 중',
      j->>'status' = 'paid_hold'
      and (select count(*) from public.packs where origin_creator_pack_id = '50000000-0000-4000-8000-000000000001') = 0
      and (select status from public.creator_packs where id = '50000000-0000-4000-8000-000000000001') = 'in_review', j::text);
  end if;
end $$;

-- 보류 시점에만: 테스트 승인본(롤백 안)을 내부 발행 함수로 만든다. 개방 후에는 위에서 실제 심사로 공개됐다
reset role;
do $$ begin
  if not pg_temp.paid_open() then
    perform public.creator_pack_publish(c, 'overdue') from public.creator_packs c
    where c.id in ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002');
    update public.creator_packs set status = 'approved'
    where id in ('50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002');
  end if;
end $$;

-- ② 발행이 제출본 가격·원 제작자·미리보기를 보존
insert into r (name, ok, detail)
select '발행: 가격 500P·원 제작자·준비물 예시 2개·개수 3/3',
  p.price_points = 500 and p.creator_id = '00000000-0000-4000-8000-00000000a0c1'
  and p.preview_supplies = array['산소계 세탁조 클리너', '산소계 표백제'] and p.supply_count = 3 and p.step_count = 3,
  concat_ws(' | ', p.price_points, p.creator_id, p.preview_supplies, p.supply_count, p.step_count)
from public.packs p where p.id = 'creator-50000000-0000-4000-8000-000000000001';

-- ③ 비회원: 요약·예시·개수만. 본문·전용 준비물·출처·고유 문구 0, 상세 출처·원 제작자 열은 권한 없음. 무료 팩 본문은 그대로
select pg_temp.as_anon();
do $$ declare v jsonb; e1 text; e2 text; f jsonb; begin
  v := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001');
  f := pg_temp.view_of('washer-drum');
  begin perform source_note from public.packs limit 1; exception when others then e1 := sqlstate; end;
  begin perform creator_id from public.packs limit 1; exception when others then e2 := sqlstate; end;
  insert into r (name, ok, detail) values ('비회원: 유료는 요약·예시 2·개수만, 출처·제작자 열 거부, 무료 본문은 열림',
    (v->>'row')::int = 1 and v->'preview' = '["산소계 세탁조 클리너", "산소계 표백제"]'::jsonb and v->'counts' = '[3, 3]'::jsonb
    and (v->>'links')::int = 0 and (v->>'steps')::int = 0 and (v->>'own_supplies')::int = 0
    and v->>'source' is null and (v->>'zqx')::int = 0
    and e1 = '42501' and e2 = '42501'
    and (f->>'steps')::int > 0 and (f->>'links')::int > 0 and f->>'source' is not null,
    concat_ws(' | ', v, e1, e2, f->>'steps'));
end $$;

-- ④ 로그인한 비구매 회원 B: 비회원과 같은 미리보기. 일정이 있어도(운영 데이터로 만든 일정) 본문은 잠김
reset role;
insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
values ('00000000-0000-4000-8000-00000000a0b1', 'creator-50000000-0000-4000-8000-000000000002', current_date, current_date, 30);
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0b1');
do $$ declare v jsonb; w jsonb; j jsonb; begin
  v := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001');
  w := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000002');
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000002', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000002'));
  insert into r (name, ok, detail) values ('비구매 회원: 미리보기만, 일정만 있는 팩도 본문 잠김·구매는 schedule_exists(차감 없음)',
    (v->>'row')::int = 1 and (v->>'steps')::int = 0 and (v->>'links')::int = 0 and v->>'source' is null and (v->>'zqx')::int = 0
    and (w->>'steps')::int = 0 and w->>'source' is null
    and j->>'status' = 'schedule_exists' and (select count(*) from public.purchases) = 0,
    concat_ws(' | ', v, w->>'steps', j));
end $$;

-- ⑤ 시연 지급: 한 번만(두 번째 already), 다른 회원은 0P. 앱 역할은 지급 함수 실행 불가
reset role;
do $$ declare g1 jsonb; g2 jsonb; begin
  g1 := public.grant_demo_points('00000000-0000-4000-8000-00000000a0a1', 5000);
  g2 := public.grant_demo_points('00000000-0000-4000-8000-00000000a0a1', 5000);
  insert into r (name, ok, detail) values ('지급: 5,000P 한 번, 재실행 already',
    g1->>'status' = 'granted' and (g1->>'balance')::int = 5000 and g2->>'status' = 'already'
    and (select balance from public.member_wallets where user_id = '00000000-0000-4000-8000-00000000a0a1') = 5000
    and (select count(*) from public.point_ledger where user_id = '00000000-0000-4000-8000-00000000a0a1') = 1,
    concat_ws(' | ', g1, g2));
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0a1');
do $$ declare e1 text; e2 text; e3 text; e4 text; begin
  begin perform public.grant_demo_points('00000000-0000-4000-8000-00000000a0a1', 5000); exception when others then e1 := sqlstate; end;
  begin update public.member_wallets set balance = 99999; exception when others then e2 := sqlstate; end;
  begin insert into public.purchases (buyer_id, pack_id, creator_id, price_points, fee_points, creator_points)
        values ('00000000-0000-4000-8000-00000000a0a1', 'creator-50000000-0000-4000-8000-000000000001',
                '00000000-0000-4000-8000-00000000a0c1', 500, 100, 400);
  exception when others then e3 := sqlstate; end;
  begin perform public.add_member_schedule('creator-50000000-0000-4000-8000-000000000001', '{}', current_date, 30);
  exception when others then e4 := sqlerrm; end;
  insert into r (name, ok, detail) values ('직접 쓰기 거부: 지급 함수·잔액 수정·구매 삽입, 무료 등록 함수는 유료 거절',
    e1 = '42501' and e2 = '42501' and e3 = '42501' and e4 = 'pack_unavailable'
    and (select balance from public.member_wallets) = 5000,
    concat_ws(' | ', e1, e2, e3, e4));
end $$;

-- ⑥ 구매 회원 A: 구매 전 미리보기 → 구매(한 트랜잭션) → 본문·출처 열림
do $$ declare before jsonb; j jsonb; after jsonb; begin
  before := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001');
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date + 3, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  after := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001');
  insert into r (name, ok, detail) values ('구매: 5,000 → 4,500P, 수수료 100·수익 400, 일정 1건(날짜·주기), 원장 2줄, 본문 열림',
    (before->>'steps')::int = 0 and (before->>'zqx')::int = 0
    and j->>'status' = 'purchased' and (j->>'balance')::int = 4500
    and (select balance from public.member_wallets) = 4500
    and (select count(*) from public.purchases) = 1
    and (select price_points = 500 and fee_points = 100 and creator_points = 400
               and creator_id = '00000000-0000-4000-8000-00000000a0c1' and schedule_id = (j->>'schedule_id')::uuid
         from public.purchases)
    and (select first_due_date = current_date + 3 and next_due_date = current_date + 3 and cycle_days = 30
         from public.member_schedules where id = (j->>'schedule_id')::uuid)
    and (select array_agg(delta order by id) from public.point_ledger) = array[5000, -500]
    and (after->>'steps')::int = 3 and (after->>'links')::int = 3 and (after->>'own_supplies')::int = 3
    and after->>'source' like 'ZQX-출처%' and (after->>'zqx')::int = 5,
    concat_ws(' | ', j, after));
end $$;

-- ⑦ 재시도(응답 유실·두 탭의 순차 재요청): 같은 결과, 재차감 없음
do $$ declare j1 jsonb; j2 jsonb; begin
  j1 := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date + 3, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  j2 := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date + 10, 7, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  insert into r (name, ok, detail) values ('재시도: exists로 기존 구매·일정, 잔액 4,500 그대로, 다른 날짜로 와도 덮어쓰지 않음',
    j1->>'status' = 'exists' and j2->>'status' = 'exists' and (j2->>'balance')::int = 4500
    and (select count(*) from public.purchases) = 1 and (select count(*) from public.point_ledger where kind = 'purchase') = 1
    and (select cycle_days from public.member_schedules where routine_id = 'creator-50000000-0000-4000-8000-000000000001') = 30,
    concat_ws(' | ', j1, j2));
end $$;

-- ⑧ 다시 비구매 회원 B·비회원으로 돌아가면 다시 잠김(세션 기준 판정)
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0b1');
insert into r (name, ok, detail)
select '계정 전환: 구매 뒤에도 B에게는 본문 0, 구매 기록 0행', (v->>'steps')::int = 0 and (v->>'zqx')::int = 0
  and (select count(*) from public.purchases) = 0, v::text
from (select pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001') v) x;
select pg_temp.as_anon();
insert into r (name, ok, detail)
select '로그아웃(비회원): 본문 0', (v->>'steps')::int = 0 and v->>'source' is null, v::text
from (select pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001') v) x;

-- ⑨ 0P 회원 Z: 부족 안내, 아무것도 저장 안 됨
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0f0');
do $$ declare j jsonb; begin
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  insert into r (name, ok, detail) values ('0P: insufficient 부족 500P, 구매·일정·원장 0, 잔액 0',
    j->>'status' = 'insufficient' and (j->>'shortfall')::int = 500 and (j->>'balance')::int = 0
    and (select count(*) from public.purchases) = 0 and (select count(*) from public.member_schedules) = 0
    and (select count(*) from public.point_ledger) = 0 and (select balance from public.member_wallets) = 0, j::text);
end $$;

-- ⑩ 경계: 잔액 = 가격이면 성공해 0P, 1P 모자라면(499P) 실패
reset role;
select public.grant_demo_points('00000000-0000-4000-8000-00000000a0e1', 500);
select public.grant_demo_points('00000000-0000-4000-8000-00000000a0f1', 499);
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0e1');
do $$ declare j jsonb; begin
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  insert into r (name, ok, detail) values ('경계: 500P로 500P 팩 → 성공·0P',
    j->>'status' = 'purchased' and (select balance from public.member_wallets) = 0, j::text);
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0f1');
do $$ declare j jsonb; begin
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  insert into r (name, ok, detail) values ('경계: 499P(1P 부족) → insufficient, 499P 그대로',
    j->>'status' = 'insufficient' and (j->>'shortfall')::int = 1
    and (select balance from public.member_wallets) = 499 and (select count(*) from public.purchases) = 0, j::text);
end $$;

-- ⑪ 저장 도중 실패(원장 기록에서 제약 위반) → 차감·구매·일정·원장 0, 본문 잠김. 원인 제거 후 재시도 → 1건
reset role;
select public.grant_demo_points('00000000-0000-4000-8000-00000000a0a7', 1000);
alter table public.point_ledger add constraint t_fail_ledger
  check (kind <> 'purchase' or user_id <> '00000000-0000-4000-8000-00000000a0a7') not valid;
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0a7');
do $$ declare e text; v jsonb; begin
  begin perform public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  exception when others then e := sqlstate; end;
  v := pg_temp.view_of('creator-50000000-0000-4000-8000-000000000001');
  insert into r (name, ok, detail) values ('중간 실패: 잔액 1,000 그대로, 구매·일정·구매 원장 0, 본문 잠김',
    e = '23514' and (select balance from public.member_wallets) = 1000
    and (select count(*) from public.purchases) = 0 and (select count(*) from public.member_schedules) = 0
    and (select count(*) from public.point_ledger where kind = 'purchase') = 0
    and (v->>'steps')::int = 0, concat_ws(' | ', e, v));
end $$;
reset role;
alter table public.point_ledger drop constraint t_fail_ledger;
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0a7');
do $$ declare j jsonb; begin
  j := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  insert into r (name, ok, detail) values ('원인 제거 후 재시도 → 구매 1건·500P',
    j->>'status' = 'purchased' and (select balance from public.member_wallets) = 500
    and (select count(*) from public.purchases) = 1, j::text);
end $$;

-- ⑫ 서로 다른 두 팩(500 + 300)을 700P 지갑으로: 하나만 성공, 잔액은 음수가 되지 않음(같은 연결의 순서대로 요청)
reset role;
select public.grant_demo_points('00000000-0000-4000-8000-00000000a0a8', 700);
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0a8');
do $$ declare j1 jsonb; j2 jsonb; begin
  j1 := public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001'));
  j2 := public.purchase_pack('creator-50000000-0000-4000-8000-000000000002', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000002'));
  insert into r (name, ok, detail) values ('두 팩 합계 초과: 첫 구매 성공(200P), 둘째 insufficient 부족 100P, 음수 없음',
    j1->>'status' = 'purchased' and j2->>'status' = 'insufficient' and (j2->>'shortfall')::int = 100
    and (select balance from public.member_wallets) = 200 and (select count(*) from public.purchases) = 1,
    concat_ws(' | ', j1, j2));
end $$;

-- ⑬ 본인 팩·무료 팩은 구매 경로가 거절
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0c1');
do $$ declare e1 text; e2 text; begin
  begin perform public.purchase_pack('creator-50000000-0000-4000-8000-000000000001', current_date, 30, pg_temp.price('creator-50000000-0000-4000-8000-000000000001')); exception when others then e1 := sqlerrm; end;
  begin perform public.purchase_pack('washer-drum', current_date, 30, pg_temp.price('washer-drum')); exception when others then e2 := sqlerrm; end;
  insert into r (name, ok, detail) values ('구매 경로 거절: 본인 팩 own_pack, 무료 팩 pack_unavailable',
    e1 = 'own_pack' and e2 = 'pack_unavailable', concat_ws(' | ', e1, e2));
end $$;

-- ⑭ 판매 내역: 원 제작자 C는 자기 판매(A·E·G·H 4건)만, 구매자 정보 없음. 다른 제작자 D는 0건, 구매 표는 C에게 0행. 비회원은 거부
insert into r (name, ok, detail)
select '제작자 C: my_sales 4건·판매 2,000 = 수수료 400 + 수익 1,600, 구매 표 직접 0행',
  count(*) = 4 and sum(price_points) = 2000 and sum(fee_points) = 400 and sum(creator_points) = 1600
  and (select count(*) from public.purchases) = 0,
  concat_ws(' | ', count(*), sum(price_points), sum(fee_points), sum(creator_points))
from public.my_sales();
select pg_temp.as_user('00000000-0000-4000-8000-00000000a0d1');
insert into r (name, ok, detail)
select '다른 제작자 D: my_sales 0건', count(*) = 0, count(*)::text from public.my_sales();
select pg_temp.as_anon();
do $$ declare e text; begin
  begin perform count(*) from public.my_sales(); exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('비회원: 판매 내역·지갑 거부', e = '42501', e);
end $$;

-- ⑮ 보존: 기존 공개 팩(가격 그대로)·회원 일정·심사 기록
reset role;
insert into r (name, ok, detail)
select '보존: 기존 팩·가격, 기존 회원 일정, 심사 기록 그대로',
  (select count(*) from before_packs b join public.packs p using (id) where p.title = b.title and p.status = b.status and p.price_points = b.price_points)
    = (select count(*) from before_packs)
  and (select count(*) from before_members b join public.member_schedules m using (id)
       where m.next_due_date = b.next_due_date and m.round_no = b.round_no and m.cycle_days = b.cycle_days) = (select count(*) from before_members)
  and (select count(*) from before_reviews b join public.creator_pack_reviews v using (pack_id, revision) where v.decision = b.decision)
    = (select count(*) from before_reviews),
  (select count(*) from before_packs)::text;

select no, name, ok, detail from r order by no;

rollback;
