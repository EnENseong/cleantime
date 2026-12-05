-- ※ 12-J부터 신청·승인 방식이 폐지되어 apply_creator·review_creator_application 실행 권한이 없다. 이 시험은 20261206120000 이전 DB 기준 기록이며, 이후는 12j-creator-switch.sql을 쓴다.
-- 11-1회차 제작자 신청·심사·약관 동의 DB 검증 (원격에서 실행해도 마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/11-1-creator-applications.sql
-- 트랜잭션 안에서만 있는 사용자: 신청 회원 U(구매 이력 없음), 다른 회원 V, 기존 제작자 C(동의 기록 없음), 운영자 M.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

-- 실제 계정·데이터는 읽기만 하고 끝에서 그대로인지 비교한다
create temp table before_roles on commit drop as select id, role from public.profiles;
create temp table before_counts on commit drop as
  select (select count(*) from public.packs where status = 'approved') as public_packs,
         (select count(*) from public.purchases) as purchases,
         (select count(*) from public.member_schedules) as schedules,
         (select coalesce(sum(balance), 0) from public.member_wallets) as balances;
grant select on before_counts to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000111a01', 's111-u@example.invalid'),
  ('00000000-0000-4000-8000-000000111b01', 's111-v@example.invalid'),
  ('00000000-0000-4000-8000-000000111c01', 's111-c@example.invalid'),
  ('00000000-0000-4000-8000-000000111d01', 's111-m@example.invalid');
update public.profiles set role = 'creator' where id = '00000000-0000-4000-8000-000000111c01';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000111d01';

-- 11-3A부터 가입 때 500P(signup_bonus)가 지급된다. 이 시험은 개편 전처럼 시험 사용자를 0P에서 시작한다
-- (가입 보상 자체는 11-3a-points.sql이 본다. 개편 전 DB에서는 지울 행이 없어 결과가 같다)
delete from public.point_ledger where kind = 'signup_bonus' and user_id::text like '00000000-0000-4000-8000-%';
update public.member_wallets set balance = 0 where user_id::text like '00000000-0000-4000-8000-%';

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
end $$;

create function pg_temp.ok_checks() returns jsonb language sql as $$ select '{"cleaning":true,"target":true}'::jsonb $$;

-- 시험 대상 행 ID를 담아 두는 곳
create temp table ids (k text primary key, v uuid) on commit drop;
grant all on ids to authenticated;

-- ① 비회원은 신청할 수 없다 / 약관 원문 v1을 읽을 수 있다(회원)
select pg_temp.as_anon();
do $$ declare e text; begin
  begin perform public.apply_creator('창틀 청소 팩', true, 'v1', 0); exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('① 비회원 신청 거부', e = '42501', e);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111a01');
insert into r (name, ok, detail)
select '① 현재 약관 v1 원문(80%·20%·현금 지급 없음·부위와 기기·출처)',
  public.creator_terms_current() = 'v1'
  and (select body like '%80%%' and body like '%20%%' and body like '%현금 지급%' and body like '%기기%' and body like '%출처%' from public.creator_terms where version = 'v1'),
  public.creator_terms_current();

-- ② 공백 문장·동의 누락 → 신청 0건 (구매 이력 없는 회원)
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform public.apply_creator('   ', true, 'v1', 0); exception when others then e1 := sqlerrm; end;
  begin perform public.apply_creator('자취방 창틀 먼지 청소 팩', false, 'v1', 0); exception when others then e2 := sqlerrm; end;
  begin perform public.apply_creator('자취방 창틀 먼지 청소 팩', null, 'v1', 0); exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('② 공백 문장·동의 누락 → 0건',
    e1 = 'pitch_required' and e2 = 'terms_required' and e3 = 'terms_required'
    and (select count(*) from public.creator_applications) = 0,
    concat_ws(',', e1, e2, e3));
end $$;

-- ③ 유효한 신청을 두 번 → 대기 1건, 약관 v1과 서버 동의 시각
do $$ declare j1 jsonb; j2 jsonb; a public.creator_applications%rowtype; begin
  j1 := public.apply_creator('  창틀 청소 팩을 만들고 싶어요  ', true, 'v1', 0);
  j2 := public.apply_creator('두 번째 클릭(다른 문장)', true, 'v1', 0);
  select * into a from public.creator_applications where user_id = auth.uid();
  insert into ids values ('u_r1', a.id);
  insert into r (name, ok, detail) values ('③ 두 번 눌러도 대기 1건 · 1차 · v1 · 동의 시각 서버 기록 · 앞뒤 공백 제거',
    j1->>'status' = 'submitted' and j2->>'status' = 'exists' and (j2->>'revision')::int = 1
    and (select count(*) from public.creator_applications where user_id = auth.uid()) = 1
    and a.status = 'pending' and a.revision = 1 and a.pitch = '창틀 청소 팩을 만들고 싶어요'
    and a.terms_version = 'v1' and a.agreed_at = now() and not (select exists (select 1 from public.purchases where buyer_id = auth.uid())),
    concat_ws(' | ', j1, j2, a.agreed_at));
end $$;

-- ④ 대기 중에는 제작 쓰기 불가 (역할 user)
do $$ declare e text; begin
  begin perform public.save_creator_pack('40000000-0000-4000-8000-000000111e01', '{"title":"대기 중 초안"}'); exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('④ 대기 중 제작 저장 거부 · 역할 user',
    e = 'forbidden' and (select role from public.profiles where id = auth.uid()) = 'user', e);
end $$;

-- ⑤ 다른 회원·비회원은 남의 신청을 못 읽고, 직접 쓰기·역할 바꾸기·내부 함수는 막힌다
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111b01');
do $$ declare n1 int; n2 int; e1 text; e2 text; e3 text; e4 text; e5 text; begin
  select count(*) into n1 from public.creator_applications;
  select count(*) into n2 from public.creator_terms_agreements;
  begin update public.profiles set role = 'creator' where id = auth.uid(); exception when others then e1 := sqlstate; end;
  begin insert into public.creator_applications (user_id, revision, pitch, terms_version) values (auth.uid(), 1, 'x', 'v1'); exception when others then e2 := sqlstate; end;
  begin insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source) values (auth.uid(), 'v1', now(), 'studio'); exception when others then e3 := sqlstate; end;
  begin update public.creator_terms set body = 'x'; exception when others then e4 := sqlstate; end;
  begin perform public.creator_terms_ok(auth.uid()); exception when others then e5 := sqlstate; end;
  insert into r (name, ok, detail) values ('⑤ 다른 회원: 남의 신청 0 · 역할 변경·신청/동의/약관 직접 쓰기·내부 함수 거부',
    n1 = 0 and n2 = 0 and e1 = '42501' and e2 = '42501' and e3 = '42501' and e4 = '42501' and e5 = '42501'
    and (select role from public.profiles where id = auth.uid()) = 'user',
    concat_ws(',', n1, n2, e1, e2, e3, e4, e5));
end $$;
reset role;
select pg_temp.as_anon();
do $$ declare e1 text; e2 text; begin
  begin perform count(*) from public.creator_applications; exception when others then e1 := sqlstate; end;
  begin perform count(*) from public.creator_terms; exception when others then e2 := sqlstate; end;
  insert into r (name, ok, detail) values ('⑤ 비회원: 신청·약관 표 읽기 거부', e1 = '42501' and e2 = '42501', concat_ws(',', e1, e2));
end $$;
reset role;

-- ⑥ 일반 사용자·제작자는 심사할 수 없다. 운영자의 공백 사유 반려 → 대기 유지
select pg_temp.as_user('00000000-0000-4000-8000-000000111b01');
do $$ declare e text; begin
  begin perform public.review_creator_application((select v from ids where k = 'u_r1'), 'approved', null, pg_temp.ok_checks());
  exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('⑥ 일반 사용자 심사 거부', e = 'forbidden', e);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111c01');
do $$ declare e text; begin
  begin perform public.review_creator_application((select v from ids where k = 'u_r1'), 'approved', null, pg_temp.ok_checks());
  exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('⑥ 제작자 심사 거부', e = 'forbidden', e);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform public.review_creator_application((select v from ids where k = 'u_r1'), 'rejected', '   ', '{}'); exception when others then e1 := sqlerrm; end;
  begin perform public.review_creator_application((select v from ids where k = 'u_r1'), 'approved', null, '{"cleaning":true}'); exception when others then e2 := sqlerrm; end;
  begin perform public.review_creator_application(gen_random_uuid(), 'approved', null, pg_temp.ok_checks()); exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('⑥ 공백 사유 반려·확인 누락 승인·없는 신청 → 대기 유지',
    e1 = 'reason_required' and e2 = 'checks_required' and e3 = 'not_found'
    and (select status from public.creator_applications where id = (select v from ids where k = 'u_r1')) = 'pending',
    concat_ws(',', e1, e2, e3));
end $$;

-- ⑦ 사유를 넣어 반려 → 신청자가 같은 사유를 읽는다, 역할 user
do $$ declare j jsonb; begin
  j := public.review_creator_application((select v from ids where k = 'u_r1'), 'rejected', '  어느 공간의 어떤 부위를 다루는지 적어 주세요.  ', '{"cleaning":true}');
  insert into r (name, ok, detail) values ('⑦ 반려 처리', j->>'status' = 'rejected', j::text);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111a01');
insert into r (name, ok, detail)
select '⑦ 신청자: 사유·문장 읽기 · 역할 user',
  a.status = 'rejected' and a.reject_reason = '어느 공간의 어떤 부위를 다루는지 적어 주세요.' and a.pitch = '창틀 청소 팩을 만들고 싶어요'
  and (select role from public.profiles where id = auth.uid()) = 'user',
  a.reject_reason
from public.creator_applications a where a.id = (select v from ids where k = 'u_r1');

-- ⑧ 재신청: 옛 기준(0차)은 stale, 1차 기준으로 2차 생성, 다시 누르면 exists. 1차 기록 보존
do $$ declare j0 jsonb; j1 jsonb; j2 jsonb; e text; a2 public.creator_applications%rowtype; begin
  j0 := public.apply_creator('옛 탭의 첫 신청', true, 'v1', 0);
  begin perform public.apply_creator('동의 없이 재신청', false, 'v1', 1); exception when others then e := sqlerrm; end;
  j1 := public.apply_creator('자취방 창틀 안쪽에 쌓인 먼지를 청소하는 팩을 만들고 싶어요', true, 'v1', 1);
  j2 := public.apply_creator('자취방 창틀 안쪽에 쌓인 먼지를 청소하는 팩을 만들고 싶어요', true, 'v1', 1);
  select * into a2 from public.creator_applications where user_id = auth.uid() and revision = 2;
  insert into ids values ('u_r2', a2.id);
  insert into r (name, ok, detail) values ('⑧ 재신청: 옛 기준 stale · 동의 다시 필요 · 2차 1건 · 재전송 exists',
    j0->>'status' = 'stale' and e = 'terms_required' and j1->>'status' = 'submitted' and (j1->>'revision')::int = 2
    and j2->>'status' = 'exists' and (select count(*) from public.creator_applications where user_id = auth.uid()) = 2
    and a2.status = 'pending' and a2.terms_version = 'v1' and a2.agreed_at is not null,
    concat_ws(' | ', j0, e, j1, j2));
end $$;
insert into r (name, ok, detail)
select '⑧ 1차 문장·동의·사유·심사자·처리 시각 보존',
  a.pitch = '창틀 청소 팩을 만들고 싶어요' and a.terms_version = 'v1' and a.agreed_at is not null
  and a.reject_reason is not null and a.reviewer_id = '00000000-0000-4000-8000-000000111d01' and a.decided_at is not null,
  null
from public.creator_applications a where a.id = (select v from ids where k = 'u_r1');

-- ⑨ 1차를 열어 둔 탭에서 뒤늦게 승인 → already(반려, 최신 2차), 2차는 대기
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
do $$ declare j jsonb; begin
  j := public.review_creator_application((select v from ids where k = 'u_r1'), 'approved', null, pg_temp.ok_checks());
  insert into r (name, ok, detail) values ('⑨ 옛 탭(1차) 승인 → already 반려 · 2차 대기 · 역할 user',
    j->>'status' = 'already' and j->>'decision' = 'rejected' and (j->>'current_revision')::int = 2
    and (select status from public.creator_applications where id = (select v from ids where k = 'u_r2')) = 'pending',
    j::text);
end $$;
reset role;
insert into r (name, ok, detail) select '⑨ 이때 신청자 역할 user', role = 'user', role from public.profiles where id = '00000000-0000-4000-8000-000000111a01';

-- ⑩ 승인 도중 실패(마지막 단계 동의 기록에서 오류) → 신청 상태와 역할이 함께 되돌아간다
reset role;
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$;
create trigger t_boom before insert on public.creator_terms_agreements for each row execute function pg_temp.boom();
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
do $$ declare e text; begin
  begin perform public.review_creator_application((select v from ids where k = 'u_r2'), 'approved', null, pg_temp.ok_checks());
  exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('⑩ 승인 중간 실패 → 2차 대기·역할 user·동의 0 그대로',
    e = 'boom'
    and (select status from public.creator_applications where id = (select v from ids where k = 'u_r2')) = 'pending'
    and (select count(*) from public.creator_terms_agreements where user_id = '00000000-0000-4000-8000-000000111a01') = 0,
    e);
end $$;
reset role;
insert into r (name, ok, detail) select '⑩ 실패 뒤 신청자 역할 user', role = 'user', role from public.profiles where id = '00000000-0000-4000-8000-000000111a01';
drop trigger t_boom on public.creator_terms_agreements;

-- ⑪ 2차 승인 → 역할 creator + 2차 동의가 쓰기 기준으로. 다른 탭의 승인·반려는 already, 승인 1건
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
do $$ declare j1 jsonb; j2 jsonb; j3 jsonb; a2 public.creator_applications%rowtype; g public.creator_terms_agreements%rowtype; begin
  j1 := public.review_creator_application((select v from ids where k = 'u_r2'), 'approved', null, pg_temp.ok_checks());
  j2 := public.review_creator_application((select v from ids where k = 'u_r2'), 'rejected', '다른 탭의 반려', '{}');
  j3 := public.review_creator_application((select v from ids where k = 'u_r2'), 'approved', null, pg_temp.ok_checks());
  select * into a2 from public.creator_applications where id = (select v from ids where k = 'u_r2');
  select * into g from public.creator_terms_agreements where user_id = '00000000-0000-4000-8000-000000111a01';
  insert into r (name, ok, detail) values ('⑪ 2차 승인 1건 · 다른 탭 반려/승인 already · 역할 creator · 동의 = 2차 시각',
    j1->>'status' = 'approved' and j2->>'status' = 'already' and j2->>'decision' = 'approved' and j3->>'status' = 'already'
    and a2.status = 'approved' and a2.reject_reason is null and a2.reviewer_id = auth.uid()
    and (select count(*) from public.creator_applications where user_id = '00000000-0000-4000-8000-000000111a01' and status = 'approved') = 1
    and g.source = 'application' and g.application_id = a2.id and g.agreed_at = a2.agreed_at and g.terms_version = 'v1',
    concat_ws(' | ', j1, j2, j3));
end $$;

reset role;
insert into r (name, ok, detail) select '⑪ 승인 뒤 같은 UID 역할 creator', role = 'creator', role from public.profiles where id = '00000000-0000-4000-8000-000000111a01';

-- ⑫ 승인된 회원: 다시 신청 불가(not_user), 첫 초안 1건 저장. 공개 팩·판매 증가 0
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111a01');
do $$ declare j0 jsonb; j1 jsonb; j2 jsonb; begin
  j0 := public.apply_creator('또 신청', true, 'v1', 2);
  j1 := public.save_creator_pack('40000000-0000-4000-8000-000000111e02', '{"title":"자취방 창틀 안쪽 먼지 청소"}');
  j2 := public.save_creator_pack('40000000-0000-4000-8000-000000111e02', '{"title":"자취방 창틀 안쪽 먼지 청소"}');
  insert into r (name, ok, detail) values ('⑫ 승인 회원: 재신청 not_user · 첫 초안 1건(두 번 저장해도 1건)',
    j0->>'status' = 'not_user' and j1->>'status' = 'saved' and j2->>'status' = 'saved'
    and (select count(*) from public.creator_packs where owner_id = auth.uid()) = 1
    and (select status from public.creator_packs where owner_id = auth.uid()) = 'draft',
    concat_ws(' | ', j0, j1));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑫ 공개 팩 수·판매(구매) 건수 증가 0',
  (select count(*) from public.packs where status = 'approved') = b.public_packs and (select count(*) from public.purchases) = b.purchases,
  concat_ws(',', b.public_packs, b.purchases)
from before_counts b;

-- ⑬ 기존 제작자(동의 기록 없음): 읽기는 되고, 저장·이미지·전시 신청은 동의 전 거부. 동의 후 재방문엔 다시 묻지 않음
select pg_temp.as_user('00000000-0000-4000-8000-000000111c01');
do $$ declare e1 text; e2 text; e3 text; e4 text; n int; s int; img boolean; begin
  begin perform public.save_creator_pack('40000000-0000-4000-8000-000000111e03', '{"title":"동의 전 초안"}'); exception when others then e1 := sqlerrm; end;
  begin perform public.submit_creator_pack('40000000-0000-4000-8000-000000111e03', '{"title":"동의 전 신청"}'); exception when others then e2 := sqlerrm; end;
  begin perform public.set_creator_pack_image('40000000-0000-4000-8000-000000111e03', null); exception when others then e3 := sqlerrm; end;
  begin perform public.agree_creator_terms(false, 'v1'); exception when others then e4 := sqlerrm; end;
  select count(*) into n from public.creator_packs;
  select count(*) into s from public.my_sales();
  img := public.creator_pack_image_editable(auth.uid()::text || '/40000000-0000-4000-8000-000000111e03/a.png');
  insert into r (name, ok, detail) values ('⑬ 기존 제작자 동의 전: 저장·신청·이미지 terms_required · 체크 없는 동의 거부 · 목록·판매 읽기 가능',
    e1 = 'terms_required' and e2 = 'terms_required' and e3 = 'terms_required' and e4 = 'terms_required'
    and n = 0 and s = 0 and not img
    and (select count(*) from public.creator_terms_agreements where user_id = auth.uid()) = 0,
    concat_ws(',', e1, e2, e3, e4, n, s, img));
end $$;
do $$ declare j0 jsonb; j1 jsonb; j2 jsonb; j3 jsonb; begin
  j0 := public.agree_creator_terms(true, 'v0');
  j1 := public.agree_creator_terms(true, 'v1');
  j2 := public.agree_creator_terms(true, 'v1');
  j3 := public.save_creator_pack('40000000-0000-4000-8000-000000111e03', '{"title":"동의 후 초안"}');
  insert into r (name, ok, detail) values ('⑬ 동의 → agreed(서버 시각) · 다시 → already(같은 시각, 1행) · 이후 저장 성공',
    j0->>'status' = 'terms_changed' and j1->>'status' = 'agreed' and j2->>'status' = 'already' and j2->>'agreed_at' = j1->>'agreed_at'
    and (select count(*) from public.creator_terms_agreements where user_id = auth.uid()) = 1
    and (select source from public.creator_terms_agreements where user_id = auth.uid()) = 'studio'
    and j3->>'status' = 'saved',
    concat_ws(' | ', j0, j1, j2, j3));
end $$;

-- ⑭ 제작자·운영자에게는 신청 동작이 없다(not_user), 운영자 역할 보존. 일반 사용자는 약관 동의 함수를 쓸 수 없다
do $$ declare j jsonb; begin
  j := public.apply_creator('제작자의 신청', true, 'v1', 0);
  insert into r (name, ok, detail) values ('⑭ 제작자 신청 → not_user', j->>'status' = 'not_user', j::text);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
do $$ declare j jsonb; begin
  j := public.apply_creator('운영자의 신청', true, 'v1', 0);
  insert into r (name, ok, detail) values ('⑭ 운영자 신청 → not_user · 역할 admin 그대로',
    j->>'status' = 'not_user' and (select role from public.profiles where id = auth.uid()) = 'admin', j::text);
end $$;
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111b01');
do $$ declare e1 text; j jsonb; begin
  begin perform public.agree_creator_terms(true, 'v1'); exception when others then e1 := sqlerrm; end;
  j := public.apply_creator('바뀐 약관 버전', true, 'v0', 0);
  insert into r (name, ok, detail) values ('⑭ 일반 사용자 약관 동의 함수 거부 · 옛 약관 버전 신청 terms_changed(0건)',
    e1 = 'forbidden' and j->>'status' = 'terms_changed'
    and (select count(*) from public.creator_applications where user_id = auth.uid()) = 0,
    concat_ws(' | ', e1, j));
end $$;

-- ⑮ 운영자는 대기·과거 차수를 모두 읽는다
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-000000111d01');
insert into r (name, ok, detail)
select '⑮ 운영자: 신청자의 1·2차 모두 읽기 · 동의 기록 읽기',
  (select count(*) from public.creator_applications where user_id = '00000000-0000-4000-8000-000000111a01') = 2
  and (select count(*) from public.creator_terms_agreements where user_id in ('00000000-0000-4000-8000-000000111a01', '00000000-0000-4000-8000-000000111c01')) = 2,
  null;

-- ⑯ 보존: 실제 계정 역할, 공개 팩, 구매, 일정, 잔액 그대로
reset role;
insert into r (name, ok, detail)
select '⑯ 보존: 실제 계정 역할·공개 팩·구매·일정·잔액 그대로',
  (select count(*) from before_roles b join public.profiles p using (id) where p.role = b.role) = (select count(*) from before_roles)
  and (select count(*) from public.packs where status = 'approved') = c.public_packs
  and (select count(*) from public.purchases) = c.purchases
  and (select count(*) from public.member_schedules) = c.schedules
  and (select coalesce(sum(balance), 0) from public.member_wallets) = c.balances,
  concat_ws(',', (select count(*) from before_roles), c.public_packs, c.purchases, c.schedules, c.balances)
from before_counts c;

select no, name, ok, detail from r order by no;

rollback;
