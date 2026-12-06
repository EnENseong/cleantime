-- 12-L 가입 보상 지급 시점(이메일 인증 완료) DB 검증 (마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/12l-signup-bonus.sql
-- 트랜잭션 안에서만 있는 사용자(UUID 00000000-0000-4000-8000-000001210…)

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;

create function pg_temp.u(s text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-000001210' || s)::uuid $$;
create function pg_temp.bal(p uuid) returns integer language sql stable as $$
  select coalesce((select balance from public.member_wallets where user_id = p), 0) $$;
create function pg_temp.n(p uuid) returns bigint language sql stable as $$
  select count(*) from public.point_ledger where user_id = p and kind = 'signup_bonus' $$;

create temp table before_ledger on commit drop as
  select id, user_id, delta, kind from public.point_ledger where user_id::text not like '00000000-0000-4000-8000-%';

-- ① 이메일 가입(미인증): 프로필은 생기고 보상은 0
insert into auth.users (id, email) values (pg_temp.u('001'), 's12l-a@example.invalid'), (pg_temp.u('002'), 's12l-b@example.invalid');
insert into r (name, ok, detail)
select '① 미인증 가입: 프로필 있음, 500P 없음',
  (select count(*) from public.profiles where id in (pg_temp.u('001'), pg_temp.u('002')) and role = 'user') = 2
  and pg_temp.bal(pg_temp.u('001')) = 0 and pg_temp.n(pg_temp.u('001')) = 0
  and pg_temp.bal(pg_temp.u('002')) = 0 and pg_temp.n(pg_temp.u('002')) = 0, '';

-- ② 인증 완료(email_confirmed_at 처음 채움) → 500P 한 번
update auth.users set email_confirmed_at = now() where id = pg_temp.u('001');
insert into r (name, ok, detail)
select '② 인증 완료: 500P 한 번, 원장 1줄(signup:<회원>)',
  pg_temp.bal(pg_temp.u('001')) = 500 and pg_temp.n(pg_temp.u('001')) = 1
  and exists (select 1 from public.point_ledger where user_id = pg_temp.u('001') and event_key = 'signup:' || pg_temp.u('001')),
  pg_temp.bal(pg_temp.u('001'))::text;

-- ③ 다시 갱신(인증 시각이 바뀌거나 null로 되돌렸다 재인증) → 추가 0P
update auth.users set email_confirmed_at = now() + interval '1 minute' where id = pg_temp.u('001');
update auth.users set email_confirmed_at = null where id = pg_temp.u('001');
update auth.users set email_confirmed_at = now() where id = pg_temp.u('001');
insert into r (name, ok, detail)
select '③ 인증 시각 변경·재인증: 추가 0P',
  pg_temp.bal(pg_temp.u('001')) = 500 and pg_temp.n(pg_temp.u('001')) = 1, pg_temp.bal(pg_temp.u('001'))::text;

-- ④ 다른 열만 바뀜(로그인 시각 등) → 0P, 미인증 회원은 그대로 0
update auth.users set email = 's12l-b2@example.invalid' where id = pg_temp.u('002');
insert into r (name, ok, detail)
select '④ 인증과 무관한 갱신: 미인증 회원 0P',
  pg_temp.bal(pg_temp.u('002')) = 0 and pg_temp.n(pg_temp.u('002')) = 0, '';

-- ⑤ 이미 인증된 채 생성(Google 가입) → 바로 500P 한 번
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.u('003'), 's12l-g@example.invalid', now());
insert into r (name, ok, detail)
select '⑤ 인증된 채 가입(Google): 500P 한 번',
  pg_temp.bal(pg_temp.u('003')) = 500 and pg_temp.n(pg_temp.u('003')) = 1, '';

-- ⑥ 보상 처리 실패 → 인증 자체는 성공, 지급 0
insert into auth.users (id, email) values (pg_temp.u('004'), 's12l-x@example.invalid');
alter table public.point_ledger add constraint zz_block_signup check (kind <> 'signup_bonus') not valid;
update auth.users set email_confirmed_at = now() where id = pg_temp.u('004');
alter table public.point_ledger drop constraint zz_block_signup;
insert into r (name, ok, detail)
select '⑥ 보상 실패해도 인증은 성공, 지급 0',
  (select email_confirmed_at is not null from auth.users where id = pg_temp.u('004'))
  and pg_temp.bal(pg_temp.u('004')) = 0 and pg_temp.n(pg_temp.u('004')) = 0, '';

-- ⑦ 함수는 회원이 직접 부를 수 없다
insert into r (name, ok, detail)
select '⑦ 보상 함수 실행 권한: anon·authenticated 없음',
  not has_function_privilege('authenticated', 'public.grant_signup_bonus(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.grant_signup_bonus(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.handle_user_confirmed()', 'execute'), '';

-- ⑧ 실제 회원의 원장은 그대로
insert into r (name, ok, detail)
select '⑧ 실제 회원 원장 변화 없음',
  not exists (
    (select id, user_id, delta, kind from public.point_ledger where user_id::text not like '00000000-0000-4000-8000-%')
    except (select * from before_ledger))
  and (select count(*) from public.point_ledger where user_id::text not like '00000000-0000-4000-8000-%') = (select count(*) from before_ledger), '';

select no, name, ok, detail from r order by no;
rollback;
