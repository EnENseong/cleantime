-- 11-2G-1B 날짜 변경·실행 취소 DB 검증. 마지막 rollback으로 아무것도 남지 않는다.
-- 실행: supabase db query --remote --yes -f supabase/tests/11-2g-move-schedule.sql
-- 같은 규칙을 src/lib/member/move.test.ts가 TypeScript 순수 함수로 검사한다.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

insert into auth.users (id, email)
select ('00000000-0000-4000-8000-0000000c2a0' || n)::uuid, 's11-2g-u' || n || '@example.invalid' from generate_series(0, 8) n;

-- 일정 1–7: 화장실 두 곳, 12/5 예정, 14일. 사용자도 하나씩
insert into public.member_schedules (id, user_id, routine_id, first_due_date, next_due_date, cycle_days)
select ('10000000-0000-4000-8000-0000000c2a0' || n)::uuid, ('00000000-0000-4000-8000-0000000c2a0' || n)::uuid,
       'bathroom-corners', date '2026-12-05', date '2026-12-05', 14
from generate_series(1, 7) n;

-- 묶음 구매자 u8: 실제 구매 함수로 일정 3개를 만든다(제작자 u0)
update public.profiles set role = 'creator' where id = '00000000-0000-4000-8000-0000000c2a00';
insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order,
                          source_note, is_demo_content, theme, creator_id, preview_supplies, supply_count, step_count)
values ('zqx-move', 'ZQX 묶음', '세 루틴', 'bundle', '드럼 또는 통돌이', 2500, null, 'approved', 999,
        'ZQX', true, 'starter', '00000000-0000-4000-8000-0000000c2a00', array['고무장갑'], 9, 2);
insert into public.pack_bundle_items (bundle_id, routine_id, device, sort_order) values
  ('zqx-move', 'washer-drum', 'drum', 1), ('zqx-move', 'washer-top', 'top', 2),
  ('zqx-move', 'bedding-long', null, 3), ('zqx-move', 'drain-deep', null, 4);
select public.grant_demo_points('00000000-0000-4000-8000-0000000c2a08', 4000);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000c2a08","role":"authenticated"}', true);
set local role authenticated;
select public.purchase_bundle('zqx-move', 'drum', array['washer-drum', 'bedding-long', 'drain-deep'],
  (select jsonb_agg(jsonb_build_object('routine_id', x, 'first_due', current_date::text, 'cycle', '30'))
   from unnest(array['washer-drum', 'bedding-long', 'drain-deep']) x), 2500);
select public.set_member_step_check(id, 1, (select coalesce(area_id, '') || ':' || step_no from public.pack_steps where pack_id = 'drain-deep' order by step_no limit 1), true)
from public.member_schedules where routine_id = 'drain-deep' and user_id = '00000000-0000-4000-8000-0000000c2a08';
reset role;

/* 바뀌면 안 되는 모든 것의 지문. 일정은 날짜 변경이 쓰는 여섯 열만 뺀다 */
create function pg_temp.rest() returns text language sql as $$
  select md5(concat_ws('|',
    (select string_agg((to_jsonb(s) - array['next_due_date','due_version','due_request','undo_due_date','undo_round_no','undo_at'])::text, ',' order by id) from public.member_schedules s),
    (select string_agg(a::text, ',' order by schedule_id, area_id) from public.member_schedule_areas a),
    (select string_agg(l::text, ',' order by id) from public.member_schedule_logs l),
    (select string_agg(c::text, ',' order by schedule_id, round_no, step_key) from public.member_round_checks c),
    (select string_agg(p::text, ',' order by id) from public.purchases p),
    (select string_agg(p::text, ',' order by p::text) from public.purchase_schedules p),
    (select string_agg(w::text, ',' order by user_id) from public.member_wallets w),
    (select string_agg(g::text, ',' order by g::text) from public.point_ledger g)));
$$;
create function pg_temp.sid(n int) returns uuid language sql as $$ select ('10000000-0000-4000-8000-0000000c2a0' || n)::uuid; $$;
create function pg_temp.s(n int) returns public.member_schedules language sql as $$
  select * from public.member_schedules where id = pg_temp.sid(n);
$$;
/* 사용자 n이 일정 n을 바꾼다: 회차, version, 요청 번호, 날짜(null이면 취소), 한국 시각 */
create function pg_temp.mv(n int, k int, v int, q int, d text, ts text) returns jsonb language sql as $$
  select public.member_move_core(('00000000-0000-4000-8000-0000000c2a0' || n)::uuid, pg_temp.sid(n), k, v,
    ('20000000-0000-4000-8000-00000000000' || q)::uuid, d::date, (ts || '+09')::timestamptz);
$$;
create temp table keep on commit drop as select pg_temp.rest() as h;
create temp table others on commit drop as select id, next_due_date, due_version, undo_at from public.member_schedules where id <> all (select pg_temp.sid(n) from generate_series(1, 7) n);

-- ① 변경·취소
do $$ declare a jsonb; b jsonb; begin
  a := pg_temp.mv(1, 1, 0, 1, '2026-12-07', '2026-12-04 10:00');
  insert into r (name, ok, detail) values ('5일 → 7일, 직전 날짜만 기억',
    a->>'status' = 'moved' and a->>'due_date' = '2026-12-07' and a->>'version' = '1' and (pg_temp.s(1)).undo_due_date = '2026-12-05'
    and (pg_temp.s(1)).first_due_date = '2026-12-05' and (pg_temp.s(1)).round_no = 1, a::text);
  b := pg_temp.mv(1, 1, 1, 2, null, '2026-12-04 10:00:08');
  insert into r (name, ok, detail) values ('실행 취소 → 5일, 취소 정보 비움',
    b->>'status' = 'moved' and b->>'due_date' = '2026-12-05' and b->>'version' = '2' and (pg_temp.s(1)).undo_at is null, b::text);
  a := pg_temp.mv(1, 1, 2, 3, null, '2026-12-04 10:00:09');
  insert into r (name, ok, detail) values ('취소의 취소는 없다', a->>'status' = 'expired' and (pg_temp.s(1)).due_version = 2, a::text);
end $$;

-- ② 밀린 일정: 취소할 때만 과거로
do $$ declare a jsonb; b jsonb; c jsonb; begin
  a := pg_temp.mv(2, 1, 0, 1, '2026-12-08', '2026-12-09 10:00');
  b := pg_temp.mv(2, 1, 0, 2, '2026-12-09', '2026-12-09 10:00');
  c := pg_temp.mv(2, 1, 1, 3, null, '2026-12-09 10:01');
  insert into r (name, ok, detail) values ('밀린 5일: 8일(과거) 거절 → 오늘 9일 → 취소하면 5일',
    a->>'status' = 'range' and b->>'status' = 'moved' and c->>'due_date' = '2026-12-05', concat_ws(' | ', a, b, c));
end $$;

-- ③ 10분 경계
do $$ declare a jsonb; b jsonb; begin
  perform pg_temp.mv(3, 1, 0, 1, '2026-12-07', '2026-12-04 10:00:00');
  a := pg_temp.mv(3, 1, 1, 2, null, '2026-12-04 10:10:00.001');
  b := pg_temp.mv(3, 1, 1, 3, null, '2026-12-04 10:10:00');
  insert into r (name, ok, detail) values ('취소: 10분까지 가능, 1ms라도 넘으면 만료(날짜 그대로)',
    a->>'status' = 'expired' and a->>'due_date' = '2026-12-07' and b->>'status' = 'moved' and b->>'due_date' = '2026-12-05', concat_ws(' | ', a, b));
end $$;

-- ④ 한국 자정 경계와 365일 범위
do $$ declare a jsonb; b jsonb; c jsonb; d jsonb; begin
  a := pg_temp.mv(4, 1, 0, 1, '2026-12-04', '2026-12-05 00:00:00');
  b := pg_temp.mv(4, 1, 0, 2, '2026-12-04', '2026-12-04 23:59:59');
  c := pg_temp.mv(4, 1, 1, 3, '2027-12-05', '2026-12-04 23:59:59');
  d := pg_temp.mv(4, 1, 1, 4, '2027-12-05', '2026-12-05 00:00:00');
  insert into r (name, ok, detail) values ('자정 전 오늘 가능·자정 뒤 거절, 366일 뒤 거절·자정 뒤 365일째 가능',
    a->>'status' = 'range' and b->>'status' = 'moved' and c->>'status' = 'range' and d->>'status' = 'moved', concat_ws(' | ', a, b, c, d));
end $$;

-- ⑤ A→B→A, 옛 탭, 같은 요청 두 번, 같은 날짜로 바꾼 남의 요청
do $$ declare a jsonb; b jsonb; c jsonb; d jsonb; e jsonb; begin
  perform pg_temp.mv(5, 1, 0, 1, '2026-12-07', '2026-12-04 10:00');
  a := pg_temp.mv(5, 1, 0, 1, '2026-12-07', '2026-12-04 10:01');
  insert into r (name, ok, detail) values ('같은 요청을 다시 보내면 한 번만 적용', a->>'status' = 'moved' and a->>'version' = '1' and (pg_temp.s(5)).undo_at = '2026-12-04 10:00+09', a::text);
  b := pg_temp.mv(5, 1, 0, 2, '2026-12-07', '2026-12-04 10:01');
  insert into r (name, ok, detail) values ('다른 탭이 먼저 같은 날짜로 바꿨으면 내 요청은 성공이 아니다',
    b->>'status' = 'changed' and b->>'request' = '20000000-0000-4000-8000-000000000001' and b->>'version' = '1', b::text);
  perform pg_temp.mv(5, 1, 1, 3, '2026-12-05', '2026-12-04 10:02');
  c := pg_temp.mv(5, 1, 1, 4, null, '2026-12-04 10:03');
  d := pg_temp.mv(5, 1, 0, 5, '2026-12-20', '2026-12-04 10:03');
  insert into r (name, ok, detail) values ('A→B→A 뒤 옛 취소와 옛 탭의 변경은 무효',
    c->>'status' = 'changed' and d->>'status' = 'changed' and (pg_temp.s(5)).next_due_date = '2026-12-05' and (pg_temp.s(5)).due_version = 2, concat_ws(' | ', c, d));
  e := pg_temp.mv(5, 1, 2, 6, '2026-12-05', '2026-12-04 10:04');
  insert into r (name, ok, detail) values ('같은 날짜면 쓰지 않는다(앞 변경의 취소 정보도 그대로)',
    e->>'status' = 'changed' and (pg_temp.s(5)).due_version = 2 and (pg_temp.s(5)).undo_at = '2026-12-04 10:02+09', e::text);
end $$;

insert into r (name, ok, detail) select '체크·부위·주기·첫 예정일·기록·구매·지갑·원장은 그대로', pg_temp.rest() = h, '' from keep;

-- ⑥ 완료와 함께
do $$ declare a jsonb; b jsonb; c jsonb; d jsonb; e jsonb; f jsonb; g jsonb; begin
  perform pg_temp.mv(6, 1, 0, 1, '2026-12-07', '2026-12-04 10:00');
  a := public.member_complete_core('00000000-0000-4000-8000-0000000c2a06', pg_temp.sid(6), 1, '2026-12-08 10:00+09');
  insert into r (name, ok, detail) values ('7일로 옮기고 8일 완료 → 기록의 기한 7일, 다음 22일',
    a->>'due_date' = '2026-12-07' and a->>'next_due_date' = '2026-12-22', a::text);
  b := pg_temp.mv(6, 1, 1, 2, null, '2026-12-08 10:01');
  c := pg_temp.mv(6, 2, 1, 3, null, '2026-12-08 10:01');
  d := pg_temp.mv(6, 1, 0, 1, '2026-12-07', '2026-12-08 10:01');
  insert into r (name, ok, detail) values ('완료 뒤 이전 회차의 취소·변경·재전송은 무효',
    b->>'status' = 'changed' and c->>'status' = 'expired' and d->>'status' = 'changed' and (pg_temp.s(6)).next_due_date = '2026-12-22', concat_ws(' | ', b, c, d));
  e := pg_temp.mv(6, 2, 1, 4, '2026-12-08', '2026-12-08 10:02');
  f := pg_temp.mv(6, 2, 1, 5, '2026-12-20', '2026-12-08 10:02');
  g := pg_temp.mv(6, 2, 2, 6, null, '2026-12-08 10:03');
  insert into r (name, ok, detail) values ('오늘 완료한 일정: 오늘 거절, 22일 → 20일 → 취소 22일, 기록 1건 그대로',
    e->>'status' = 'range' and f->>'due_date' = '2026-12-20' and g->>'due_date' = '2026-12-22'
    and (select count(*) = 1 and min(next_due_date) = '2026-12-22' from public.member_schedule_logs where schedule_id = pg_temp.sid(6)), concat_ws(' | ', e, f, g));
end $$;

-- ⑦ 앱이 부르는 함수로 묶음의 배수구만 옮긴다
update keep set h = pg_temp.rest();
set local role authenticated;
do $$ declare v uuid; a jsonb; begin
  select id into v from public.member_schedules where routine_id = 'drain-deep';
  a := public.move_member_schedule(v, 1, 0, gen_random_uuid(), (now() at time zone 'Asia/Seoul')::date + 3);
  insert into r (name, ok, detail) values ('회원 본인: 묶음의 배수구를 3일 뒤로', a->>'status' = 'moved', a::text);
end $$;
reset role;
insert into r (name, ok, detail) select '묶음의 다른 루틴·구매·원장·지갑·체크 그대로', pg_temp.rest() = h and
  (select count(*) = 2 and bool_and(due_version = 0 and next_due_date = first_due_date) from public.member_schedules
   where user_id = '00000000-0000-4000-8000-0000000c2a08' and routine_id <> 'drain-deep'), '' from keep;

-- ⑧ 권한
set local role authenticated;
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform public.move_member_schedule('10000000-0000-4000-8000-0000000c2a07', 1, 0, gen_random_uuid(), current_date + 1); exception when others then e1 := sqlerrm; end;
  begin update public.member_schedules set next_due_date = current_date; exception when others then e2 := sqlerrm; end;
  begin perform public.member_move_core('00000000-0000-4000-8000-0000000c2a07', '10000000-0000-4000-8000-0000000c2a07', 1, 0, gen_random_uuid(), current_date + 1, now()); exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('남의 일정 not_found, 테이블 직접 쓰기·내부 함수 권한 없음',
    e1 = 'not_found' and e2 like 'permission denied%' and e3 like 'permission denied%', concat_ws(' | ', e1, e2, e3));
end $$;
reset role;
set local role anon;
do $$ declare e1 text; begin
  begin perform public.move_member_schedule('10000000-0000-4000-8000-0000000c2a07', 1, 0, gen_random_uuid(), current_date + 1); exception when others then e1 := sqlerrm; end;
  insert into r (name, ok, detail) values ('비회원: 권한 없음', e1 like 'permission denied%', e1);
end $$;
reset role;

insert into r (name, ok, detail)
select '기존 회원 일정의 날짜 그대로(시험 묶음의 배수구 제외)', coalesce(bool_and(m.next_due_date = o.next_due_date and m.due_version = o.due_version and m.undo_at is not distinct from o.undo_at), true), count(*) || '건'
from others o join public.member_schedules m using (id)
where not (m.user_id = '00000000-0000-4000-8000-0000000c2a08' and m.routine_id = 'drain-deep');

select no, name, ok, detail from r order by no;

rollback;
