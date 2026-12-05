-- 9회차 운영자 심사 DB 검증 (원격에서 실행해도 마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/09-pack-reviews.sql
-- 트랜잭션 안에서만 있는 사용자: 제작자 A·B, 일반 회원 U, 운영자 M. 기존 데이터는 읽기만 한다.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

create temp table before_packs on commit drop as select id, title, status, price_points, summary from public.packs;
create temp table before_supplies on commit drop as select id, name, purpose, criteria from public.supplies;
create temp table before_members on commit drop as
  select id, next_due_date, round_no, last_done_date, cycle_days, first_due_date from public.member_schedules;
create temp table before_creator on commit drop as select id, status, revision, title, updated_at from public.creator_packs;
grant select on before_packs to authenticated, anon;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000009a1', 's09-a@example.invalid'),
  ('00000000-0000-4000-8000-0000000009b1', 's09-b@example.invalid'),
  ('00000000-0000-4000-8000-0000000009c1', 's09-u@example.invalid'),
  ('00000000-0000-4000-8000-0000000009d1', 's09-m@example.invalid');
update public.profiles set role = 'creator' where id in ('00000000-0000-4000-8000-0000000009a1', '00000000-0000-4000-8000-0000000009b1');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000009d1';

-- 11-1회차부터 제작 쓰기(저장·신청·이미지)에는 현재 제작자 약관 동의가 필요하다. 시험 제작자는 동의한 상태로 둔다
do $$ begin
  if to_regclass('public.creator_terms_agreements') is not null then
    execute $q$insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
      select id, public.creator_terms_current(), now(), 'studio' from public.profiles
      where role = 'creator' and id::text like '00000000-0000-4000-8000-%' on conflict do nothing$q$;
  end if;
end $$;


create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function pg_temp.full_draft(t text, price int) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'summary', '1차 소개', 'category', 'washer', 'condition_label', '드럼 세탁기',
    'price_points', price, 'cycle_days', 30, 'source_note', '1차 출처',
    'supplies', jsonb_build_array(
      jsonb_build_object('name', '고무장갑', 'purpose', '손 보호', 'criteria', '손목까지'),
      jsonb_build_object('name', '마른 수건', 'purpose', '물기 제거', 'criteria', ''),
      jsonb_build_object('name', '낡은 칫솔', 'purpose', '주름 문지르기', 'criteria', '')),
    'steps', jsonb_build_array('1-문을 연다', '2-주름을 닦는다', '3-말린다'));
$$;

-- 단계 판정: 심사 함수에 유료 보류(paid_hold)가 남아 있으면 보류 시점(10-A·B), 없으면 개방 후(10-C)
create function pg_temp.paid_open() returns boolean language sql as $$
  select position('paid_hold' in pg_get_functiondef('public.review_creator_pack(uuid,integer,text,text,text,jsonb)'::regprocedure)) = 0;
$$;

create function pg_temp.ok_checks() returns jsonb language sql as $$
  select '{"safety":true,"source":true,"completeness":true,"theme_fit":true}'::jsonb;
$$;

-- 0) 8회차 인계: 저장 안 한 새 팩의 불완전 신청 → 초안 0건, 기존 초안의 잘못된 신청 → 값 보존
select pg_temp.as_user('00000000-0000-4000-8000-0000000009a1');
do $$ declare j jsonb; e text; begin
  j := public.submit_creator_pack('40000000-0000-4000-8000-0000000000e1', '{"title":"저장 안 한 새 팩"}');
  perform public.save_creator_pack('40000000-0000-4000-8000-0000000000e2', '{"title":"기존 초안","summary":"원래 소개"}');
  begin perform public.submit_creator_pack('40000000-0000-4000-8000-0000000000e2', '{"title":"기존 초안","summary":"바뀌면 안 됨","price_points":7}');
  exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('인계: 새 팩 불완전 신청 초안 0건 · 기존 초안 실패 시 값 보존',
    j->>'status' = 'invalid' and (select count(*) from public.creator_packs where id = '40000000-0000-4000-8000-0000000000e1') = 0
    and e = '23514' and (select summary from public.creator_packs where id = '40000000-0000-4000-8000-0000000000e2') = '원래 소개',
    concat_ws(' | ', j->>'status', e));
end $$;

-- A: 무료 P1(이미지 포함) 1차 신청, 유료 P2 신청, 무료 P3 신청(공개 실패 재현용)
do $$ declare s1 jsonb; begin
  perform public.save_creator_pack('40000000-0000-4000-8000-000000000001', pg_temp.full_draft('드럼 세탁기 고무패킹 관리', 0));
  insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000009a1/40000000-0000-4000-8000-000000000001/v1.png');
  perform public.set_creator_pack_image('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000009a1/40000000-0000-4000-8000-000000000001/v1.png');
  s1 := public.submit_creator_pack('40000000-0000-4000-8000-000000000001', pg_temp.full_draft('드럼 세탁기 고무패킹 관리', 0));
  perform public.submit_creator_pack('40000000-0000-4000-8000-000000000002', pg_temp.full_draft('유료 팩', 1000));
  perform public.submit_creator_pack('40000000-0000-4000-8000-000000000003', pg_temp.full_draft('공개 실패 재현 팩', 0));
  insert into r (name, ok, detail) values ('제작자 1차 신청: 차수 1', s1->>'status' = 'submitted' and s1->>'revision' = '1', s1::text);
end $$;

-- ① 권한: 제작자·일반 회원은 심사 불가, 운영자는 제출본·하위 데이터·이미지를 읽고 미신청 초안은 못 읽음
do $$ declare e1 text; begin
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'approved', null, 'overdue', pg_temp.ok_checks());
  exception when others then e1 := sqlerrm; end;
  insert into r (name, ok, detail) values ('제작자 본인도 심사 불가', e1 = 'forbidden', e1);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009c1');
do $$ declare e1 text; begin
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'rejected', '사유', null, '{}'); exception when others then e1 := sqlerrm; end;
  insert into r (name, ok, detail) values ('일반 회원 심사 불가·제작자 팩 0행', e1 = 'forbidden' and (select count(*) from public.creator_packs) = 0, e1);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009d1');
do $$ begin
  insert into r (name, ok, detail) values ('운영자: 제출본·준비물·방법·이미지 읽기, 미신청 초안은 못 읽음',
    (select count(*) from public.creator_packs where id = '40000000-0000-4000-8000-000000000001') = 1
    and (select count(*) from public.creator_pack_supplies where pack_id = '40000000-0000-4000-8000-000000000001') = 3
    and (select count(*) from public.creator_pack_steps where pack_id = '40000000-0000-4000-8000-000000000001') = 3
    and (select count(*) from storage.objects where name like '%/40000000-0000-4000-8000-000000000001/v1.png') = 1
    and (select count(*) from public.creator_packs where id = '40000000-0000-4000-8000-0000000000e2') = 0,
    (select count(*) from public.creator_packs)::text || '건 보임');
end $$;

-- ② 반려: 빈 사유·공백 사유는 거절(상태 유지), 사유 있으면 반려 + 기록 1건, 공개본 없음
do $$ declare e1 text; e2 text; j jsonb; begin
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'rejected', null, null, '{}'); exception when others then e1 := sqlerrm; end;
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'rejected', '   ', null, '{}'); exception when others then e2 := sqlerrm; end;
  j := public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'rejected', '  세제 사용량과 주의 문구를 보완해 주세요.  ', null, '{"safety":false}');
  insert into r (name, ok, detail) values ('반려: 빈·공백 사유 거절 → 사유 있으면 반려, 공개본 없음',
    e1 = 'reason_required' and e2 = 'reason_required' and j->>'status' = 'rejected'
    and (select status = 'rejected' and reject_reason = '세제 사용량과 주의 문구를 보완해 주세요.' from public.creator_packs where id = '40000000-0000-4000-8000-000000000001')
    and (select count(*) from public.creator_pack_reviews where pack_id = '40000000-0000-4000-8000-000000000001') = 1
    and (select count(*) from public.packs where origin_creator_pack_id = '40000000-0000-4000-8000-000000000001') = 0,
    concat_ws(' | ', e1, e2, j));
end $$;

-- ③ 다른 제작자 B는 반려 사유·본문·기록을 읽지 못함
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009b1');
do $$ begin
  insert into r (name, ok, detail) values ('다른 제작자: 반려 사유·본문·심사 기록·이미지 0행',
    (select count(*) from public.creator_packs) = 0 and (select count(*) from public.creator_pack_reviews) = 0
    and (select count(*) from public.creator_pack_supplies) = 0
    -- 공개된 실제 팩 이미지는 누구나 읽으므로 시험 제작자 A의 폴더만 센다
    and (select count(*) from storage.objects where bucket_id = 'pack-images' and name like '00000000-0000-4000-8000-0000000009a1/%') = 0, 'B');
end $$;

-- ④ A: 반려본 확인 → 임시 저장·이미지 교체 → 재신청 = 같은 팩 2차
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009a1');
do $$ declare sv jsonb; img jsonb; s2 jsonb; reason text; begin
  reason := (select reject_reason from public.creator_packs where id = '40000000-0000-4000-8000-000000000001');
  sv := public.save_creator_pack('40000000-0000-4000-8000-000000000001',
    pg_temp.full_draft('드럼 세탁기 고무패킹 관리', 0) || '{"summary":"2차 소개: 세제는 뚜껑 반 컵","source_note":"2차 출처"}');
  insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000009a1/40000000-0000-4000-8000-000000000001/v2.png');
  img := public.set_creator_pack_image('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000009a1/40000000-0000-4000-8000-000000000001/v2.png');
  s2 := public.submit_creator_pack('40000000-0000-4000-8000-000000000001',
    pg_temp.full_draft('드럼 세탁기 고무패킹 관리', 0) || '{"summary":"2차 소개: 세제는 뚜껑 반 컵","source_note":"2차 출처"}');
  insert into r (name, ok, detail) values ('반려본: 사유 확인 → 임시 저장·이미지 교체 → 재신청 2차',
    reason like '세제 사용량%' and sv->>'status' = 'saved' and img->>'status' = 'saved'
    and s2->>'status' = 'submitted' and s2->>'revision' = '2'
    and (select status = 'in_review' and reject_reason is null and image_path like '%/v2.png' from public.creator_packs where id = '40000000-0000-4000-8000-000000000001')
    and (select count(*) from public.creator_packs where title = '드럼 세탁기 고무패킹 관리') = 1,
    concat_ws(' | ', sv->>'status', img->>'status', s2));
end $$;

-- ⑤ 운영자: 1차를 연 오래된 탭의 승인 → already(1차는 반려), 2차는 그대로 심사 중
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009d1');
do $$ declare j jsonb; begin
  j := public.review_creator_pack('40000000-0000-4000-8000-000000000001', 1, 'approved', null, 'overdue', pg_temp.ok_checks());
  insert into r (name, ok, detail) values ('1차를 연 옛 탭의 승인 → already(반려), 2차 영향 없음',
    j->>'status' = 'already' and j->>'decision' = 'rejected' and j->>'current_revision' = '2'
    and (select status = 'in_review' and revision = 2 from public.creator_packs where id = '40000000-0000-4000-8000-000000000001')
    and (select count(*) from public.packs where origin_creator_pack_id = '40000000-0000-4000-8000-000000000001') = 0,
    j::text);
end $$;

-- ⑥ 승인 조건: 검토 한 항목 누락·테마 누락·허용되지 않은 테마는 거부(상태 유지)
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'approved', null, 'overdue', pg_temp.ok_checks() || '{"source":false}');
  exception when others then e1 := sqlerrm; end;
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'approved', null, null, pg_temp.ok_checks());
  exception when others then e2 := sqlerrm; end;
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'approved', null, 'summer', pg_temp.ok_checks());
  exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('검토 항목 누락·테마 없음·잘못된 테마 거부',
    e1 = 'checks_required' and e2 = 'theme_required' and e3 = 'theme_required'
    and (select status from public.creator_packs where id = '40000000-0000-4000-8000-000000000001') = 'in_review',
    concat_ws(' | ', e1, e2, e3));
end $$;

-- ⑦ 정상 승인 → 공개본 1건(2차 내용·순서·이미지·테마). 재시도·두 탭의 승인/반려는 already
do $$ declare j jsonb; a jsonb; b jsonb; pub text; begin
  j := public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'approved', null, 'overdue', pg_temp.ok_checks());
  a := public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'approved', null, 'overdue', pg_temp.ok_checks());
  b := public.review_creator_pack('40000000-0000-4000-8000-000000000001', 2, 'rejected', '늦게 누른 반려', null, '{}');
  pub := j->>'public_pack_id';
  insert into r (name, ok, detail) values ('승인 → 공개본 1건(2차 본문·준비물·단계 순서·이미지·테마), 재시도·늦은 반려 already',
    j->>'status' = 'approved' and a->>'status' = 'already' and b->>'status' = 'already' and b->>'decision' = 'approved'
    and (select count(*) from public.packs where origin_creator_pack_id = '40000000-0000-4000-8000-000000000001') = 1
    and (select summary = '2차 소개: 세제는 뚜껑 반 컵' and public.pack_source(id) = '2차 출처' and theme = 'overdue' and cycle_days = 30
           and status = 'approved' and price_points = 0 and image_path like '%/v2.png' from public.packs where id = pub)
    and (select array_agg(s.name order by ps.sort_order) from public.pack_supplies ps join public.supplies s on s.id = ps.supply_id where ps.pack_id = pub)
        = array['고무장갑', '마른 수건', '낡은 칫솔']
    and (select array_agg(body order by step_no) from public.pack_steps where pack_id = pub) = array['1-문을 연다', '2-주름을 닦는다', '3-말린다']
    and (select status = 'approved' and public_pack_id = pub and theme = 'overdue' from public.creator_packs where id = '40000000-0000-4000-8000-000000000001')
    and (select count(*) from public.creator_pack_reviews where pack_id = '40000000-0000-4000-8000-000000000001') = 2,
    concat_ws(' | ', j, a->>'status', b->>'decision'));
end $$;

-- ⑧ 유료 팩: 보류 시점(9회차·10-A·B)에는 paid_hold(공개본 없음, 심사 중 유지),
--    개방 후(10-C)에는 승인 → 공개본 1건, 제출 가격 1,000P (원 제작자 보존은 10 테스트 ②)
do $$ declare j jsonb; begin
  j := public.review_creator_pack('40000000-0000-4000-8000-000000000002', 1, 'approved', null, 'starter', pg_temp.ok_checks());
  if pg_temp.paid_open() then
    insert into r (name, ok, detail) values ('개방 후(10-C): 유료 팩 승인 → 공개본 1건·제출 가격 1,000P',
      j->>'status' = 'approved'
      and (select count(*) from public.packs where origin_creator_pack_id = '40000000-0000-4000-8000-000000000002') = 1
      and (select price_points from public.packs where id = j->>'public_pack_id') = 1000
      and (select status from public.creator_packs where id = '40000000-0000-4000-8000-000000000002') = 'approved', j::text);
  else
    insert into r (name, ok, detail) values ('보류 시점: 유료 팩 승인 요청 → paid_hold, 공개본 0, 심사 중',
      j->>'status' = 'paid_hold' and (select count(*) from public.packs where origin_creator_pack_id = '40000000-0000-4000-8000-000000000002') = 0
      and (select status from public.creator_packs where id = '40000000-0000-4000-8000-000000000002') = 'in_review', j::text);
  end if;
end $$;

-- ⑨ 공개 저장 중 실패(단계 저장에서 제약 위반) → 심사 중 유지·공개본 0·기록 0, 원인 제거 후 재시도 → 1건
reset role;
alter table public.pack_steps add constraint t_fail_steps check (pack_id <> 'creator-40000000-0000-4000-8000-000000000003');
select pg_temp.as_user('00000000-0000-4000-8000-0000000009d1');
do $$ declare e text; j jsonb; begin
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000003', 1, 'approved', null, 'starter', pg_temp.ok_checks());
  exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('공개 중간 실패 → 심사 중·공개본 0·준비물 0·기록 0',
    e = '23514' and (select status from public.creator_packs where id = '40000000-0000-4000-8000-000000000003') = 'in_review'
    and (select count(*) from public.packs where id = 'creator-40000000-0000-4000-8000-000000000003') = 0
    and (select count(*) from public.supplies where id like 'creator-40000000-0000-4000-8000-000000000003-%') = 0
    and (select count(*) from public.creator_pack_reviews where pack_id = '40000000-0000-4000-8000-000000000003') = 0, e);
end $$;
reset role;
alter table public.pack_steps drop constraint t_fail_steps;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009d1');
do $$ declare j jsonb; begin
  j := public.review_creator_pack('40000000-0000-4000-8000-000000000003', 1, 'approved', null, 'starter', pg_temp.ok_checks());
  insert into r (name, ok, detail) values ('원인 제거 후 재시도 → 공개본 1건',
    j->>'status' = 'approved' and (select count(*) from public.packs where id = 'creator-40000000-0000-4000-8000-000000000003') = 1, j::text);
end $$;

-- ⑩ 비회원: 승인된 공개본·준비물·이미지는 읽고, 반려 기록·미공개 이미지·제작자 테이블은 못 읽음
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$ declare e1 text; e2 text; begin
  begin perform count(*) from public.creator_pack_reviews; exception when others then e1 := sqlerrm; end;
  begin perform public.review_creator_pack('40000000-0000-4000-8000-000000000002', 1, 'approved', null, 'starter', '{}'); exception when others then e2 := sqlerrm; end;
  insert into r (name, ok, detail) values ('비회원: 공개본·준비물 3·승인 이미지만, 기록·심사 권한 없음',
    (select count(*) from public.packs where id = 'creator-40000000-0000-4000-8000-000000000001') = 1
    and (select count(*) from public.pack_supplies ps join public.supplies s on s.id = ps.supply_id where ps.pack_id = 'creator-40000000-0000-4000-8000-000000000001') = 3
    and (select count(*) from storage.objects where name like '%/40000000-0000-4000-8000-000000000001/v2.png') = 1
    and (select count(*) from storage.objects where name like '%/40000000-0000-4000-8000-000000000001/v1.png') = 0
    -- 유료 P2: 보류 시점에는 공개본 없음, 개방 후에는 요약 행만 보이고 본문·출처는 잠김(10회차 D14)
    and (select count(*) from public.packs where id = 'creator-40000000-0000-4000-8000-000000000002') = (case when pg_temp.paid_open() then 1 else 0 end)
    and (select count(*) from public.pack_steps where pack_id = 'creator-40000000-0000-4000-8000-000000000002') = 0
    and public.pack_source('creator-40000000-0000-4000-8000-000000000002') is null
    and e1 like 'permission denied%' and e2 like 'permission denied%',
    concat_ws(' | ', e1, e2));
end $$;

-- ⑪ 회원 U가 새 공개 팩을 일정에 담는다(부위 없음, 30일)
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000009c1');
do $$ declare j jsonb; begin
  j := public.add_member_schedule('creator-40000000-0000-4000-8000-000000000001', '{}', (now() at time zone 'Asia/Seoul')::date, 30);
  insert into r (name, ok, detail) values ('회원: 새 공개 팩 일정 담기',
    j->>'status' = 'created' and (select cycle_days from public.member_schedules where routine_id = 'creator-40000000-0000-4000-8000-000000000001') = 30, j::text);
end $$;
reset role;

-- ⑫ 보존·개수: 공개 무료 팩 = 기준값 + 승인한 무료 2건(P1·P3), 기존 팩·공유 준비물·회원 일정·기존 제작자 팩 그대로
insert into r (name, ok, detail)
select '공개 개수 = 기준 + 2, 기존 팩·준비물·일정·제작자 팩 보존',
  (select count(*) from public.packs where status = 'approved' and price_points = 0)
    = (select count(*) from before_packs where status = 'approved' and price_points = 0) + 2
  and (select count(*) from before_packs b join public.packs p using (id) where p.title = b.title and p.status = b.status and p.summary = b.summary) = (select count(*) from before_packs)
  and (select count(*) from before_supplies b join public.supplies s using (id) where s.name = b.name and s.purpose = b.purpose and s.criteria is not distinct from b.criteria) = (select count(*) from before_supplies)
  and (select count(*) from before_members b join public.member_schedules m using (id)
       where m.next_due_date = b.next_due_date and m.round_no = b.round_no and m.last_done_date is not distinct from b.last_done_date
         and m.cycle_days = b.cycle_days and m.first_due_date = b.first_due_date) = (select count(*) from before_members)
  and (select count(*) from before_creator b join public.creator_packs c using (id) where c.status = b.status and c.revision = b.revision and c.updated_at = b.updated_at) = (select count(*) from before_creator),
  (select count(*) from before_packs where status = 'approved' and price_points = 0)::text || ' → '
    || (select count(*) from public.packs where status = 'approved' and price_points = 0)::text;

select no, name, ok, detail from r order by no;

rollback;
