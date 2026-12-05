-- 8회차 제작자 팩 DB 검증 (원격에서 실행해도 마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/08-creator-packs.sql
-- 트랜잭션 안에서만 있는 테스트 사용자: 제작자 A·B, 일반 회원 U. 기존 데이터는 읽기만 한다.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

-- 공개 전시·회원 일정 스냅샷 (끝에서 바뀌지 않았는지 비교)
create temp table before_packs on commit drop as select id, title, status, summary, price_points from public.packs;
create temp table before_supplies on commit drop as select id, name, purpose, criteria from public.supplies;
create temp table before_members on commit drop as
  select id, next_due_date, round_no, last_done_date, cycle_days, first_due_date from public.member_schedules;
create temp table before_creator on commit drop as select id, status, title, updated_at from public.creator_packs;
grant select on before_packs, before_supplies, before_creator to authenticated, anon;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'session08-a@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b1', 'session08-b@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c1', 'session08-u@example.invalid');
update public.profiles set role = 'creator'
where id in ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1');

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

-- 신청에 필요한 항목을 모두 채운 본문 (준비물 2·방법 3, 순서 확인용 이름)
create function pg_temp.full_draft(t text) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'summary', '고무패킹 곰팡이를 막는 월 1회 관리', 'category', 'washer',
    'condition_label', '드럼 세탁기', 'price_points', 0, 'cycle_days', 30, 'source_note', '제조사 관리 안내',
    'supplies', jsonb_build_array(
      jsonb_build_object('name', '나-마른 수건', 'purpose', '물기 제거', 'criteria', ''),
      jsonb_build_object('name', '가-고무장갑', 'purpose', '손 보호', 'criteria', '손목까지')),
    'steps', jsonb_build_array('3-문을 연다', '1-패킹을 닦는다', '2-말린다'));
$$;

-- ① 제작자 A: 이름만 저장 → 같은 ID로 다시 저장(두 번) → 채워서 저장, 목록 1건·순서 유지
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
do $$ declare a jsonb; b jsonb; begin
  a := public.save_creator_pack('20000000-0000-4000-8000-000000000001', '{"title":"드럼 세탁기 고무패킹 관리"}');
  perform public.save_creator_pack('20000000-0000-4000-8000-000000000001', '{"title":"드럼 세탁기 고무패킹 관리"}');
  b := public.save_creator_pack('20000000-0000-4000-8000-000000000001', pg_temp.full_draft('드럼 세탁기 고무패킹 관리'));
  insert into r (name, ok, detail) values ('이름만 저장 → 같은 ID 재저장·채워 저장: 목록 1건, 준비물·단계 순서 유지',
    a->>'status' = 'saved' and b->>'status' = 'saved'
    and (select count(*) from public.creator_packs) = 1
    and (select array_agg(name order by position) from public.creator_pack_supplies) = array['나-마른 수건', '가-고무장갑']
    and (select array_agg(body order by position) from public.creator_pack_steps) = array['3-문을 연다', '1-패킹을 닦는다', '2-말린다'],
    concat_ws(' | ', a, b));
end $$;

-- ② 불완전한 신청: 이름만 있는 팩(B2)은 신청 불가, 이번 요청 내용도 저장되지 않음
do $$ declare a jsonb; j jsonb; begin
  perform public.save_creator_pack('20000000-0000-4000-8000-000000000002', '{"title":"이름만"}');
  j := public.submit_creator_pack('20000000-0000-4000-8000-000000000002', '{"title":"이름만","summary":"이번에만 적은 소개"}');
  insert into r (name, ok, detail) values ('이름만 있는 팩 신청 → invalid(빠진 항목 목록), 초안 그대로',
    j->>'status' = 'invalid' and j->'missing' ? 'source_note' and j->'missing' ? 'supplies' and not (j->'missing' ? 'summary')
    and (select status = 'draft' and summary = '' from public.creator_packs where id = '20000000-0000-4000-8000-000000000002'),
    j::text);
end $$;

-- ③ 잘못된 가격·주기 저장은 실패하고 이전 초안은 그대로
do $$ declare e1 text; e2 text; begin
  begin perform public.save_creator_pack('20000000-0000-4000-8000-000000000001',
    pg_temp.full_draft('드럼 세탁기 고무패킹 관리') || '{"price_points": 7, "summary": "바뀌면 안 됨"}');
  exception when others then e1 := sqlstate; end;
  begin perform public.save_creator_pack('20000000-0000-4000-8000-000000000001',
    pg_temp.full_draft('드럼 세탁기 고무패킹 관리') || '{"cycle_days": 400, "summary": "바뀌면 안 됨"}');
  exception when others then e2 := sqlstate; end;
  insert into r (name, ok, detail) values ('가격 7P·주기 400일 저장 실패, 이전 초안 유지',
    e1 = '23514' and e2 = '23514'
    and (select summary = '고무패킹 곰팡이를 막는 월 1회 관리' from public.creator_packs where id = '20000000-0000-4000-8000-000000000001'),
    concat_ws(' | ', e1, e2));
end $$;

-- ④ 초안 이미지: 본인 초안 경로에는 올릴 수 있고, 남의 폴더·없는 팩 경로는 거절
do $$ declare ok1 boolean := false; e2 text; e3 text; begin
  insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000000a1/20000000-0000-4000-8000-000000000001/a.png');
  ok1 := true;
  perform public.set_creator_pack_image('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1/20000000-0000-4000-8000-000000000001/a.png');
  begin insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000000b1/20000000-0000-4000-8000-000000000001/x.png');
  exception when others then e2 := sqlstate; end;
  begin insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000000a1/20000000-0000-4000-8000-0000000000ff/x.png');
  exception when others then e3 := sqlstate; end;
  insert into r (name, ok, detail) values ('초안 이미지 올리기·경로 저장, 남의 폴더·없는 팩 거절',
    ok1 and e2 = '42501' and e3 = '42501'
    and (select image_path like '%/a.png' from public.creator_packs where id = '20000000-0000-4000-8000-000000000001'),
    concat_ws(' | ', ok1, e2, e3));
end $$;

-- ⑤ 정상 신청 → 심사 중. 두 번째 신청(다른 내용)·늦은 저장·이미지 교체는 본문을 바꾸지 못함
do $$ declare s1 jsonb; s2 jsonb; late jsonb; img jsonb; e_obj text; e_upd text; e_del text; before_sup text[]; begin
  s1 := public.submit_creator_pack('20000000-0000-4000-8000-000000000001', pg_temp.full_draft('드럼 세탁기 고무패킹 관리'));
  before_sup := (select array_agg(name order by position) from public.creator_pack_supplies where pack_id = '20000000-0000-4000-8000-000000000001');
  s2 := public.submit_creator_pack('20000000-0000-4000-8000-000000000001', pg_temp.full_draft('다른 탭의 다른 이름'));
  late := public.save_creator_pack('20000000-0000-4000-8000-000000000001',
    jsonb_build_object('title', '늦은 저장', 'supplies', '[]'::jsonb, 'steps', '[]'::jsonb));
  img := public.set_creator_pack_image('20000000-0000-4000-8000-000000000001', null);
  begin insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000000a1/20000000-0000-4000-8000-000000000001/new.png');
  exception when others then e_obj := sqlstate; end;
  update storage.objects set name = name where bucket_id = 'pack-images' and name like '%/a.png';
  get diagnostics e_upd = row_count;
  -- 직접 삭제는 Supabase 트리거가 막는다. 앱(Storage API)이 쓰는 삭제 정책 조건도 심사 중이면 false
  e_del := (select count(*) from storage.objects where bucket_id = 'pack-images' and name like '%/a.png'
              and public.creator_pack_image_editable(name))::text;
  insert into r (name, ok, detail) values ('신청 → 심사 중 1건, 재신청 already, 늦은 저장·이미지 해제 locked, 파일 추가 거절·변경 0행·삭제 조건 false',
    s1->>'status' = 'submitted' and s2->>'status' = 'already' and late->>'status' = 'locked' and img->>'status' = 'locked'
    and e_obj = '42501' and e_upd = '0' and e_del = '0'
    and (select status = 'in_review' and submitted_at is not null and title = '드럼 세탁기 고무패킹 관리' and image_path like '%/a.png'
         from public.creator_packs where id = '20000000-0000-4000-8000-000000000001')
    and (select array_agg(name order by position) from public.creator_pack_supplies where pack_id = '20000000-0000-4000-8000-000000000001') = before_sup
    and (select count(*) from public.creator_pack_steps where pack_id = '20000000-0000-4000-8000-000000000001') = 3,
    concat_ws(' | ', s1->>'status', s2->>'status', late, img, e_obj, e_upd, e_del));
end $$;

-- ⑥ 제작자는 승인·공개로 바꿀 수 없다 (테이블 쓰기 권한 없음, 승인 함수 없음)
do $$ declare e text; begin
  begin update public.creator_packs set status = 'approved'; exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('제작자가 승인으로 바꾸기 → 권한 없음', e like 'permission denied%', e);
end $$;

-- ⑦ 다른 제작자 B: A의 초안·심사 중 원문·준비물·이미지를 읽거나 바꿀 수 없음, 본인 목록에 섞이지 않음
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
do $$ declare e1 text; e2 text; e3 text; mine jsonb; begin
  mine := public.save_creator_pack('20000000-0000-4000-8000-0000000000b2', '{"title":"B의 초안"}');
  begin perform public.save_creator_pack('20000000-0000-4000-8000-000000000002', '{"title":"가로채기"}'); exception when others then e1 := sqlerrm; end;
  begin perform public.submit_creator_pack('20000000-0000-4000-8000-000000000001', pg_temp.full_draft('가로채기')); exception when others then e2 := sqlerrm; end;
  begin perform public.set_creator_pack_image('20000000-0000-4000-8000-000000000002', null); exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('다른 제작자: 남의 팩 0행·not_found, 본인 목록은 자기 것 1건',
    (select count(*) from public.creator_packs) = 1
    and (select title from public.creator_packs) = 'B의 초안'
    and (select count(*) from public.creator_pack_supplies) = 0 and (select count(*) from public.creator_pack_steps) = 0
    -- 승인돼 공개된 실제 팩 이미지는 누구나 읽을 수 있으므로 시험 제작자 A의 폴더만 센다
    and (select count(*) from storage.objects where bucket_id = 'pack-images' and name like '00000000-0000-4000-8000-0000000000a1/%') = 0
    and e1 = 'not_found' and e2 = 'not_found' and e3 = 'not_found',
    concat_ws(' | ', mine, e1, e2, e3));
end $$;

-- ⑧ 일반 회원 U: 팩을 만들 수 없고 읽을 것도 없음
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
do $$ declare e1 text; e2 text; begin
  begin perform public.save_creator_pack('20000000-0000-4000-8000-0000000000c2', '{"title":"회원의 팩"}'); exception when others then e1 := sqlerrm; end;
  begin insert into storage.objects (bucket_id, name) values ('pack-images', '00000000-0000-4000-8000-0000000000c1/x/y.png');
  exception when others then e2 := sqlstate; end;
  insert into r (name, ok, detail) values ('일반 회원: 저장 forbidden, 이미지 올리기 거절, 제작자 팩 0행',
    e1 = 'forbidden' and e2 = '42501' and (select count(*) from public.creator_packs) = 0, concat_ws(' | ', e1, e2));
end $$;

-- ⑨ 비회원: 읽기·저장 모두 권한 없음, 공개 전시관에는 승인된 시스템 팩 5개만
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform count(*) from public.creator_packs; exception when others then e1 := sqlerrm; end;
  begin perform public.save_creator_pack('20000000-0000-4000-8000-0000000000d1', '{"title":"x"}'); exception when others then e2 := sqlerrm; end;
  begin perform count(*) from storage.objects where bucket_id = 'pack-images'; exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('비회원: 제작자 팩 읽기·저장 권한 없음, 공개 무료 팩 수 = 실행 전 기준값',
    e1 like 'permission denied%' and e2 like 'permission denied%'
    -- 9회차 수정: 고정값 5 대신 실행 전 기준값과 비교 (승인된 제작자 팩이 늘어도 맞게)
    and (select count(*) from public.packs where status = 'approved' and price_points = 0)
        = (select count(*) from before_packs where status = 'approved' and price_points = 0),
    concat_ws(' | ', e1, e2, coalesce(e3, 'storage: 0행')));
end $$;
reset role;

-- ⑩ 기존 데이터 보존: 공개 팩·공유 준비물 문구·회원 일정·기존 제작자 팩
insert into r (name, ok, detail)
select '공개 팩·공유 준비물·회원 일정·기존 제작자 팩 보존',
  (select count(*) from before_packs b join public.packs p using (id)
     where p.title = b.title and p.status = b.status and p.summary = b.summary) = (select count(*) from before_packs)
  and (select count(*) from public.packs) = (select count(*) from before_packs)
  and (select count(*) from before_supplies b join public.supplies s using (id)
     where s.name = b.name and s.purpose = b.purpose and s.criteria is not distinct from b.criteria) = (select count(*) from before_supplies)
  and (select count(*) from before_members b join public.member_schedules m using (id)
     where m.next_due_date = b.next_due_date and m.round_no = b.round_no and m.last_done_date is not distinct from b.last_done_date
       and m.cycle_days = b.cycle_days and m.first_due_date = b.first_due_date) = (select count(*) from before_members)
  and (select count(*) from before_creator b join public.creator_packs c using (id)
     where c.status = b.status and c.title = b.title and c.updated_at = b.updated_at) = (select count(*) from before_creator),
  (select count(*) from before_packs)::text || '팩 · ' || (select count(*) from before_members)::text || '일정 · 기존 제작자 팩 '
    || (select count(*) from before_creator)::text;

select no, name, ok, detail from r order by no;

rollback;
