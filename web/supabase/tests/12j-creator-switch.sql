-- 12-J 제작자 즉시 전환 DB 검증 (마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/12j-creator-switch.sql (마이그레이션 20261206120000 적용 뒤)
-- 트랜잭션 안에서만 있는 사용자: 일반 회원 U, 대기 신청자 P, 반려 신청자 J, 기존 제작자 C(v1 동의), 운영자 M.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;
create temp table v (k text primary key, j jsonb) on commit drop;
grant all on v to authenticated, anon;

-- 실제 데이터는 읽기만 하고 끝에서 그대로인지 비교한다
create temp table before_roles on commit drop as select id, role from public.profiles;
create temp table before_apps on commit drop as select id, status, revision, reject_reason, reviewer_id, decided_at from public.creator_applications;
create temp table before_agreements on commit drop as select user_id, terms_version, agreed_at, source from public.creator_terms_agreements;
create temp table before_public on commit drop as select count(*) as n from public.packs where status = 'approved';

create function pg_temp.u(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000012ea' || s)::uuid $$;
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
create function pg_temp.role_of(u uuid) returns text language sql security definer as $$
  select role from public.profiles where id = u $$;
create function pg_temp.ledger(u uuid) returns bigint language sql security definer as $$
  select count(*) from public.point_ledger where user_id = u $$;
create function pg_temp.bal(u uuid) returns integer language sql security definer as $$
  select coalesce((select balance from public.member_wallets where user_id = u), 0) $$;
create function pg_temp.draft(t text) returns jsonb language sql as $$
  select jsonb_build_object('title', t, 'summary', '창틀 홈에 쌓인 먼지를 15분 안에', 'category', 'bathroom',
    'condition_label', '미닫이 창틀', 'price_points', 0, 'cycle_days', 30, 'source_note', '12-J 시험 출처',
    'supplies', jsonb_build_array(jsonb_build_object('name', '마른 붓', 'purpose', '먼지 털기', 'criteria', '')),
    'steps', jsonb_build_array('붓으로 먼지를 모은다', '물티슈로 닦는다')) $$;
create function pg_temp.ok_checks() returns jsonb language sql as $$
  select '{"safety":true,"source":true,"completeness":true,"theme_fit":true}'::jsonb $$;
grant execute on function pg_temp.role_of(uuid), pg_temp.ledger(uuid), pg_temp.bal(uuid) to authenticated, anon;

insert into auth.users (id, email) values
  (pg_temp.u('001'), 's12j-u@example.invalid'), (pg_temp.u('002'), 's12j-p@example.invalid'),
  (pg_temp.u('003'), 's12j-j@example.invalid'), (pg_temp.u('004'), 's12j-c@example.invalid'),
  (pg_temp.u('005'), 's12j-m@example.invalid');
update public.profiles set role = 'creator' where id = pg_temp.u('004');
update public.profiles set role = 'admin' where id = pg_temp.u('005');
-- 기존 제작자 C는 v1에만 동의한 상태, 신청자 P는 대기, J는 반려 기록이 있다(11-1 방식으로 남은 기록)
insert into public.creator_terms_agreements (user_id, terms_version, agreed_at, source)
values (pg_temp.u('004'), 'v1', now() - interval '3 days', 'studio');
insert into public.creator_applications (user_id, revision, pitch, terms_version) values (pg_temp.u('002'), 1, '창틀 청소 팩', 'v1');
insert into public.creator_applications (user_id, revision, pitch, terms_version, status, reject_reason, reviewer_id, decided_at)
values (pg_temp.u('003'), 1, '?', 'v1', 'rejected', '청소 주제를 적어 주세요', pg_temp.u('005'), now() - interval '1 day');
create temp table apps0 on commit drop as select * from public.creator_applications where user_id in (pg_temp.u('002'), pg_temp.u('003'));

-- ① 약관: 현재 v2, v1 원문 보존·불변, v2는 포인트 정책(80%·100P·10P·20P·현금 불가·무기한)
insert into r (name, ok, detail)
select '① 현재 약관 v2 · v1 원문 그대로 · v2에 80%·100P·10P·20P·출금 불가·유효기간 없음, 승인·정산 문구 없음',
  public.creator_terms_current() = 'v2'
  and (select body like '%판매 금액은 모의 포인트%' from public.creator_terms where version = 'v1')
  and (select body like '%80%%' and body like '%100P%' and body like '%10P%' and body like '%20P%'
          and body like '%출금할 수 없%' and body like '%유효기간은 없%' and body like '%바로 제작자%'
          and body not like '%정산%' and body not like '%제작자 승인%'
       from public.creator_terms where version = 'v2'),
  public.creator_terms_current();
do $$ declare e text; begin
  begin update public.creator_terms set body = '바뀐 내용' where version = 'v1'; exception when others then e := sqlerrm; end;
  insert into r (name, ok, detail) values ('① v1 원문 수정 거부(불변)', e = 'terms_immutable', e);
end $$;

-- ② 비회원 전환 불가
select pg_temp.as_anon();
do $$ declare e text; begin
  begin perform public.become_creator(true, 'v2'); exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('② 비회원 become_creator 거부', e = '42501', e);
end $$;
reset role;

-- ③ 일반 회원: 미동의·옛 버전 → 그대로, 동의 → 즉시 제작자, 반복 → already
create temp table bal0 on commit drop as select pg_temp.bal(pg_temp.u('001')) as b, pg_temp.ledger(pg_temp.u('001')) as n;
select pg_temp.as_user(pg_temp.u('001'));
do $$ declare e text; j jsonb; begin
  begin perform public.become_creator(false, 'v2'); exception when others then e := sqlerrm; end;
  insert into v values ('u_noagree', jsonb_build_object('err', e));
  e := null;
  begin perform public.become_creator(null, 'v2'); exception when others then e := sqlerrm; end;
  insert into v values ('u_null', jsonb_build_object('err', e));
  j := public.become_creator(true, 'v1');
  insert into v values ('u_oldver', j);
end $$;
reset role;
insert into r (name, ok, detail)
select '③ 미동의(false·null) terms_required · 옛 약관 v1 terms_changed → 역할 user, 동의 기록 0',
  (select j->>'err' from v where k = 'u_noagree') = 'terms_required'
  and (select j->>'err' from v where k = 'u_null') = 'terms_required'
  and (select j->>'status' from v where k = 'u_oldver') = 'terms_changed'
  and pg_temp.role_of(pg_temp.u('001')) = 'user'
  and not exists (select 1 from public.creator_terms_agreements where user_id = pg_temp.u('001')),
  pg_temp.role_of(pg_temp.u('001'));

select pg_temp.as_user(pg_temp.u('001'));
do $$ declare j jsonb; begin
  j := public.become_creator(true, 'v2'); insert into v values ('u_switch', j);
  j := public.become_creator(true, 'v2'); insert into v values ('u_again', j);
end $$;
reset role;
insert into r (name, ok, detail)
select '③ 동의 → switched, 역할 creator, 동의 기록 1건(본인·v2·서버 시각·switch), 반복 → already',
  (select j->>'status' from v where k = 'u_switch') = 'switched'
  and (select j->>'status' from v where k = 'u_again') = 'already'
  and pg_temp.role_of(pg_temp.u('001')) = 'creator'
  and (select count(*) from public.creator_terms_agreements where user_id = pg_temp.u('001')) = 1
  and exists (select 1 from public.creator_terms_agreements where user_id = pg_temp.u('001')
              and terms_version = 'v2' and source = 'switch' and agreed_at = now() and application_id is null),
  (select j::text from v where k = 'u_switch');
insert into r (name, ok, detail)
select '③ 전환 보상 없음: 잔액·원장 건수 그대로',
  pg_temp.bal(pg_temp.u('001')) = (select b from bal0) and pg_temp.ledger(pg_temp.u('001')) = (select n from bal0),
  concat_ws(',', pg_temp.bal(pg_temp.u('001')), pg_temp.ledger(pg_temp.u('001')));

-- ④ 운영자: not_user, 역할·동의 그대로
select pg_temp.as_user(pg_temp.u('005'));
do $$ declare j jsonb; begin j := public.become_creator(true, 'v2'); insert into v values ('m_switch', j); end $$;
reset role;
insert into r (name, ok, detail)
select '④ 운영자 become_creator → not_user, 역할 admin 유지, 동의 기록 0',
  (select j->>'status' from v where k = 'm_switch') = 'not_user'
  and pg_temp.role_of(pg_temp.u('005')) = 'admin'
  and not exists (select 1 from public.creator_terms_agreements where user_id = pg_temp.u('005')),
  (select j::text from v where k = 'm_switch');

-- ⑤ 기존 제작자: 역할 유지(already), v1 동의만으로는 쓰기 불가 → 제작 공간 동의(agree_creator_terms) 뒤 가능
select pg_temp.as_user(pg_temp.u('004'));
do $$ declare j jsonb; e text; begin
  j := public.become_creator(true, 'v2'); insert into v values ('c_switch', j);
  begin perform public.save_creator_pack(gen_random_uuid(), jsonb_build_object('title', 'v1만 동의한 초안'));
  exception when others then e := sqlerrm; end;
  insert into v values ('c_before', jsonb_build_object('err', e));
  j := public.agree_creator_terms(true, 'v2'); insert into v values ('c_agree', j);
  perform public.save_creator_pack(pg_temp.u('c01'), jsonb_build_object('title', '다시 동의한 뒤 초안'));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑤ 기존 제작자: already·역할 유지, v1만으로 쓰기 terms_required → v2 동의(studio) 뒤 저장, v1 기록 보존',
  (select j->>'status' from v where k = 'c_switch') = 'already'
  and (select j->>'err' from v where k = 'c_before') = 'terms_required'
  and (select j->>'status' from v where k = 'c_agree') = 'agreed'
  and pg_temp.role_of(pg_temp.u('004')) = 'creator'
  and exists (select 1 from public.creator_packs where id = pg_temp.u('c01'))
  and (select count(*) from public.creator_terms_agreements where user_id = pg_temp.u('004')) = 2,
  (select j::text from v where k = 'c_before');

-- ⑥ 구 경로 차단: apply_creator · review_creator_application 실행 권한 없음
select pg_temp.as_user(pg_temp.u('003'));
do $$ declare e text; begin
  begin perform public.apply_creator('다시 신청', true, 'v2', 1); exception when others then e := sqlstate; end;
  insert into v values ('old_apply', jsonb_build_object('err', e));
end $$;
reset role;
select pg_temp.as_user(pg_temp.u('005'));
do $$ declare e text; begin
  begin perform public.review_creator_application((select id from apps0 where user_id = pg_temp.u('002')), 'approved', null,
    '{"cleaning":true,"target":true}'::jsonb); exception when others then e := sqlstate; end;
  insert into v values ('old_review', jsonb_build_object('err', e));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑥ 구 신청·승인 함수 실행 거부(42501), 대기 신청자 역할 user 그대로',
  (select j->>'err' from v where k = 'old_apply') = '42501' and (select j->>'err' from v where k = 'old_review') = '42501'
  and pg_temp.role_of(pg_temp.u('002')) = 'user',
  concat_ws(',', (select j->>'err' from v where k = 'old_apply'), (select j->>'err' from v where k = 'old_review'));

-- ⑦ 역할 직접 쓰기 불가 (본인 프로필 update 권한 없음)
select pg_temp.as_user(pg_temp.u('002'));
do $$ declare e text; begin
  begin update public.profiles set role = 'admin' where id = pg_temp.u('002'); exception when others then e := sqlstate; end;
  insert into v values ('self_admin', jsonb_build_object('err', e));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑦ 회원이 profiles.role을 직접 바꿀 수 없음(운영자 권한 획득 불가)',
  (select j->>'err' from v where k = 'self_admin') = '42501' and pg_temp.role_of(pg_temp.u('002')) = 'user',
  (select j->>'err' from v where k = 'self_admin');

-- ⑧ 대기·반려 신청자도 같은 절차로 전환, 신청 기록은 그대로
select pg_temp.as_user(pg_temp.u('002'));
do $$ declare j jsonb; begin j := public.become_creator(true, 'v2'); insert into v values ('p_switch', j); end $$;
reset role;
select pg_temp.as_user(pg_temp.u('003'));
do $$ declare j jsonb; begin j := public.become_creator(true, 'v2'); insert into v values ('j_switch', j); end $$;
reset role;
insert into r (name, ok, detail)
select '⑧ 대기·반려 신청자 전환 → creator, 신청 기록(상태·사유·심사자·시각) 변경 0',
  (select j->>'status' from v where k = 'p_switch') = 'switched' and (select j->>'status' from v where k = 'j_switch') = 'switched'
  and pg_temp.role_of(pg_temp.u('002')) = 'creator' and pg_temp.role_of(pg_temp.u('003')) = 'creator'
  and (select count(*) from apps0 a join public.creator_applications c using (id)
       where c.status = a.status and c.reject_reason is not distinct from a.reject_reason
         and c.reviewer_id is not distinct from a.reviewer_id and c.decided_at is not distinct from a.decided_at) = 2,
  (select string_agg(status, ',') from public.creator_applications where user_id in (pg_temp.u('002'), pg_temp.u('003')));

-- ⑨ 새 제작자 U: 작성 → 심사 요청(비공개) → 반려 → 고쳐 재요청 → 승인(공개 + 첫 승인 100P 한 번) → 두 번째 승인 0P
create temp table pub0 on commit drop as select count(*) as n from public.packs where status = 'approved';
select pg_temp.as_user(pg_temp.u('001'));
do $$ begin
  perform public.save_creator_pack(pg_temp.u('d01'), jsonb_build_object('title', '12-J 창틀 먼지'));
  perform public.submit_creator_pack(pg_temp.u('d01'), pg_temp.draft('12-J 창틀 먼지'));
  perform public.submit_creator_pack(pg_temp.u('d02'), pg_temp.draft('12-J 두 번째 팩'));
end $$;
reset role;
select pg_temp.as_anon();
do $$ declare n bigint; e text; begin
  begin select count(*) into n from public.creator_packs; exception when others then e := sqlstate; end;
  insert into r (name, ok, detail) values ('⑨ 심사 요청 직후: 비회원은 제작 팩을 읽을 수 없음(권한 거부 또는 0건)',
    e = '42501' or n = 0, coalesce(e, n::text));
end $$;
reset role;
insert into r (name, ok, detail)
select '⑨ 심사 요청 직후 공개 팩 수 그대로, 상태 in_review 2건',
  (select count(*) from public.packs where status = 'approved') = (select n from pub0)
  and (select count(*) from public.creator_packs where owner_id = pg_temp.u('001') and status = 'in_review') = 2,
  (select count(*) from public.packs where status = 'approved')::text;

select pg_temp.as_user(pg_temp.u('005'));
do $$ declare j jsonb; begin
  j := public.review_creator_pack(pg_temp.u('d01'), 1, 'rejected', '출처를 구체적으로 적어 주세요', null, '{}'); insert into v values ('rej', j);
end $$;
reset role;
select pg_temp.as_user(pg_temp.u('001'));
do $$ begin perform public.submit_creator_pack(pg_temp.u('d01'), pg_temp.draft('12-J 창틀 먼지')); end $$;
reset role;
select pg_temp.as_user(pg_temp.u('005'));
do $$ declare j jsonb; begin
  j := public.review_creator_pack(pg_temp.u('d01'), 2, 'approved', null, 'starter', pg_temp.ok_checks()); insert into v values ('app1', j);
  j := public.review_creator_pack(pg_temp.u('d01'), 2, 'approved', null, 'starter', pg_temp.ok_checks()); insert into v values ('app1_again', j);
  j := public.review_creator_pack(pg_temp.u('d02'), 1, 'approved', null, 'starter', pg_temp.ok_checks()); insert into v values ('app2', j);
end $$;
reset role;
insert into r (name, ok, detail)
select '⑨ 반려 → 2차 재요청 → 승인 공개, 중복 승인 already, 첫 승인 100P 한 번(두 번째 팩 0P), 원장 = 잔액',
  (select j->>'status' from v where k = 'rej') = 'rejected'
  and (select j->>'status' from v where k = 'app1') = 'approved'
  and (select j->>'status' from v where k = 'app1_again') = 'already'
  and (select j->>'status' from v where k = 'app2') = 'approved'
  and (select count(*) from public.point_ledger where user_id = pg_temp.u('001') and kind = 'first_approval' and delta = 100) = 1
  and pg_temp.ledger(pg_temp.u('001')) = (select n from bal0) + 1
  and pg_temp.bal(pg_temp.u('001')) = (select b from bal0) + 100
  and (select count(*) from public.packs where status = 'approved') = (select n from pub0) + 2,
  concat_ws(',', pg_temp.bal(pg_temp.u('001')), (select j->>'status' from v where k = 'app1'));

-- ⑩ 보존: 실제 회원 역할·신청 기록·동의 기록 그대로(시험 사용자 제외)
insert into r (name, ok, detail)
select '⑩ 보존: 실제 역할·신청·동의 기록 변경 0',
  (select count(*) from before_roles b join public.profiles p using (id) where p.role = b.role) = (select count(*) from before_roles)
  and (select count(*) from before_apps b join public.creator_applications a using (id)
       where a.status = b.status and a.reject_reason is not distinct from b.reject_reason and a.decided_at is not distinct from b.decided_at)
      = (select count(*) from before_apps)
  and (select count(*) from before_agreements b join public.creator_terms_agreements a using (user_id, terms_version)
       where a.agreed_at = b.agreed_at and a.source = b.source) = (select count(*) from before_agreements),
  concat_ws(',', (select count(*) from before_roles), (select count(*) from before_apps), (select count(*) from before_agreements));

select no, name, ok, detail from r order by no;

rollback;
