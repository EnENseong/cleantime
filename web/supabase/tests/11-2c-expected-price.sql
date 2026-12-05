-- 11-2C-2A 보완 · 확인 가격 비교(20261203120000_expected_price_checks.sql) DB 검증. 마지막 rollback으로 아무것도 남지 않는다.
-- 실행(마이그레이션 원격 적용 승인 뒤에만): supabase db query --remote --yes -f supabase/tests/11-2c-expected-price.sql
-- 대상: 공개 유료 단일 팩 1개(가장 싼 approved·non-bundle)와 운영 묶음 bundle-first-weekend. 트랜잭션 안에서만 있는 회원 P(5,000P).

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

create temp table t_pack on commit drop as
  select id, price_points from public.packs
  where status = 'approved' and price_points > 0 and category <> 'bundle' order by price_points, id limit 1;
create temp table t_bundle on commit drop as select id, price_points from public.packs where id = 'bundle-first-weekend';
grant select on t_pack, t_bundle to authenticated;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000c2a01', 's11-2c-p@example.invalid');
insert into public.member_wallets (user_id, balance) values ('00000000-0000-4000-8000-0000000c2a01', 5000)
  on conflict (user_id) do update set balance = 5000;

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- ① 기존 3·4인자 함수는 회원이 직접 부를 수 없다(가격 확인 우회 불가)
do $$
declare e1 text; e2 text;
begin
  perform pg_temp.as_user('00000000-0000-4000-8000-0000000c2a01');
  begin perform public.purchase_pack((select id from t_pack), current_date, 30); exception when others then e1 := sqlstate; end;
  begin perform public.purchase_bundle('bundle-first-weekend', 'drum', '{}'::text[], '[]'::jsonb); exception when others then e2 := sqlstate; end;
  reset role;
  insert into r (name, ok, detail) values ('기존 시그니처 실행 거부(42501)', e1 = '42501' and e2 = '42501', coalesce(e1, '-') || '/' || coalesce(e2, '-'));
end $$;

-- ② 확인 가격이 다르면 price_changed, 차감·구매·일정 0
do $$
declare out jsonb; p record;
begin
  select * into p from t_pack;
  perform pg_temp.as_user('00000000-0000-4000-8000-0000000c2a01');
  out := public.purchase_pack(p.id, (now() at time zone 'Asia/Seoul')::date, 30, p.price_points - 100);
  reset role;
  insert into r (name, ok, detail) values ('단일: 확인 가격 불일치 → price_changed, 차감 0',
    out->>'status' = 'price_changed' and (out->>'price')::int = p.price_points
      and (select balance from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01') = 5000
      and not exists (select 1 from public.purchases where buyer_id = '00000000-0000-4000-8000-0000000c2a01')
      and not exists (select 1 from public.member_schedules where user_id = '00000000-0000-4000-8000-0000000c2a01'),
    out::text);
end $$;

-- ③ 같으면 구매(차감 = 확인 가격 1회)
do $$
declare out jsonb; p record;
begin
  select * into p from t_pack;
  perform pg_temp.as_user('00000000-0000-4000-8000-0000000c2a01');
  out := public.purchase_pack(p.id, (now() at time zone 'Asia/Seoul')::date, 30, p.price_points);
  reset role;
  insert into r (name, ok, detail) values ('단일: 확인 가격 일치 → purchased, 차감 = 확인 가격',
    out->>'status' = 'purchased'
      and (select balance from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01') = 5000 - p.price_points,
    out::text);
end $$;

-- ④ 응답 유실 뒤 재요청: 그사이 가격이 바뀌었어도 exists(추가 차감 0, price_changed로 막지 않음)
do $$
declare out jsonb; p record; bal int;
begin
  select * into p from t_pack;
  select balance into bal from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01';
  update public.packs set price_points = price_points + 100 where id = p.id;
  perform pg_temp.as_user('00000000-0000-4000-8000-0000000c2a01');
  out := public.purchase_pack(p.id, (now() at time zone 'Asia/Seoul')::date, 30, p.price_points);
  reset role;
  insert into r (name, ok, detail) values ('단일: 구매 뒤 재요청 → exists, 추가 차감 0',
    out->>'status' = 'exists'
      and (select balance from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01') = bal
      and (select count(*) from public.purchases where buyer_id = '00000000-0000-4000-8000-0000000c2a01' and pack_id = p.id) = 1,
    out::text);
end $$;

-- ⑤ 묶음: 확인 가격 불일치 → price_changed, 일치 → 기존 판정(구성 비교 포함)으로 진행
do $$
declare o1 jsonb; o2 jsonb; b record; bal int;
begin
  select * into b from t_bundle;
  select balance into bal from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01';
  perform pg_temp.as_user('00000000-0000-4000-8000-0000000c2a01');
  o1 := public.purchase_bundle(b.id, 'drum', array['washer-drum','bedding-long','drain-deep'],
          '[{"routine_id":"washer-drum","first_due":"2026-12-10","cycle":"28"}]'::jsonb, b.price_points + 1);
  -- 일치하지만 화면 구성이 실제와 다름 → 기존 함수의 changed(차감 0)
  o2 := public.purchase_bundle(b.id, 'drum', array['washer-drum'], '[]'::jsonb, b.price_points);
  reset role;
  insert into r (name, ok, detail) values ('묶음: 가격 불일치 → price_changed, 가격 일치·구성 다름 → changed, 차감 0',
    o1->>'status' = 'price_changed' and o2->>'status' = 'changed'
      and (select balance from public.member_wallets where user_id = '00000000-0000-4000-8000-0000000c2a01') = bal
      and not exists (select 1 from public.purchases where buyer_id = '00000000-0000-4000-8000-0000000c2a01' and pack_id = b.id),
    o1::text || ' / ' || o2::text);
end $$;

select no, name, ok, detail from r order by no;

rollback;
