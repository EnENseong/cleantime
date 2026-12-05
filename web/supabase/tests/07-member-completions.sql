-- 7회차 완료·단계 체크 DB 검증 (원격에서 실행해도 마지막 rollback으로 아무것도 남지 않는다)
-- 실행: supabase db query --remote --yes -f supabase/tests/07-member-completions.sql
-- 트랜잭션 안에서만 있는 테스트 사용자(T1–T6)와 일정을 만든다. 기존 회원 데이터는 읽기만 한다.
-- 같은 예제를 src/lib/member/complete.test.ts가 TypeScript 순수 함수로 검사한다.

begin;

create temp table r (no serial, name text, ok boolean, detail text) on commit drop;
grant all on r to authenticated, anon;
grant usage on sequence r_no_seq to authenticated, anon;

-- 기존 회원 일정 스냅샷 (끝에서 바뀌지 않았는지 비교)
create temp table before_members on commit drop as
  select id, next_due_date, round_no, last_done_date, cycle_days, first_due_date from public.member_schedules;

-- 테스트 사용자와 화장실 일정(세면대 기둥 뒤 + 수전 주변, 12/3, 14일)
insert into auth.users (id, email)
select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'session07-t' || n || '@example.invalid'
from generate_series(1, 6) n;

insert into public.member_schedules (id, user_id, routine_id, first_due_date, next_due_date, cycle_days)
select ('10000000-0000-4000-8000-00000000000' || n)::uuid, ('00000000-0000-4000-8000-00000000000' || n)::uuid,
       'bathroom-corners', date '2026-12-03', date '2026-12-03', 14
from generate_series(1, 6) n;

insert into public.member_schedule_areas (schedule_id, pack_id, area_id)
select ('10000000-0000-4000-8000-00000000000' || n)::uuid, 'bathroom-corners', a
from generate_series(1, 6) n, unnest(array['sink-pedestal', 'faucet']) a;

-- 도우미: 사용자 n으로 일정 n의 회차 k를 한국 시각 ts에 완료
create function pg_temp.done(n int, k int, ts text) returns jsonb language sql as $$
  select public.member_complete_core(('00000000-0000-4000-8000-00000000000' || n)::uuid,
    ('10000000-0000-4000-8000-00000000000' || n)::uuid, k, (ts || '+09')::timestamptz);
$$;
create function pg_temp.s(n int) returns public.member_schedules language sql as $$
  select * from public.member_schedules where id = ('10000000-0000-4000-8000-00000000000' || n)::uuid;
$$;
create function pg_temp.logs(n int) returns bigint language sql as $$
  select count(*) from public.member_schedule_logs where schedule_id = ('10000000-0000-4000-8000-00000000000' || n)::uuid;
$$;

-- ① 일찍·제때·늦게 (12/3 예정, 14일)
do $$ declare j jsonb; begin
  j := pg_temp.done(1, 1, '2026-11-28 10:00');
  insert into r (name, ok, detail) values ('일찍 11/28 → 다음 12/12',
    j->>'status' = 'completed' and j->>'due_date' = '2026-12-03' and j->>'done_date' = '2026-11-28' and j->>'next_due_date' = '2026-12-12'
    and (pg_temp.s(1)).first_due_date = '2026-12-03' and (pg_temp.s(1)).round_no = 2, j::text);
  j := pg_temp.done(2, 1, '2026-12-03 10:00');
  insert into r (name, ok, detail) values ('제때 12/3 → 다음 12/17',
    j->>'status' = 'completed' and j->>'done_date' = '2026-12-03' and j->>'next_due_date' = '2026-12-17', j::text);
  j := pg_temp.done(3, 1, '2026-12-05 10:00');
  insert into r (name, ok, detail) values ('늦게 12/5 → 다음 12/19',
    j->>'status' = 'completed' and j->>'done_date' = '2026-12-05' and j->>'next_due_date' = '2026-12-19'
    and (pg_temp.s(3)).first_due_date = '2026-12-03', j::text);
end $$;

-- ② 같은 날짜가 다시 예정일 (11/19 완료 → 다음도 12/3)
do $$ declare j jsonb; a jsonb; b jsonb; c jsonb; begin
  j := pg_temp.done(4, 1, '2026-11-19 09:00');
  a := pg_temp.done(4, 1, '2026-11-19 09:00:05');          -- 더블클릭·응답 유실 재시도
  b := pg_temp.done(4, 1, '2026-11-20 09:00');             -- 다음 날 옛 탭 재전송
  insert into r (name, ok, detail) values ('11/19 완료 → 다음 12/3, 재시도·옛 탭은 그 회차 결과만',
    j->>'next_due_date' = '2026-12-03' and a->>'status' = 'already' and b->>'status' = 'already'
    and b->>'done_date' = '2026-11-19' and pg_temp.logs(4) = 1 and (pg_temp.s(4)).next_due_date = '2026-12-03'
    and (pg_temp.s(4)).round_no = 2, concat_ws(' | ', j, a, b));
  c := pg_temp.done(4, 2, '2026-12-03 09:00');             -- 새 회차는 정상 완료
  insert into r (name, ok, detail) values ('같은 12/3 예정의 새 회차(2) 정상 완료 → 12/17',
    c->>'status' = 'completed' and c->>'round_no' = '2' and c->>'due_date' = '2026-12-03'
    and c->>'next_due_date' = '2026-12-17' and pg_temp.logs(4) = 2, c::text);
end $$;

-- ③ 한국 자정 경계 (23:59 / 익일 00:01, UTC 표기로도)
do $$ declare a jsonb; b jsonb; c jsonb; d jsonb; begin
  a := pg_temp.done(5, 1, '2026-12-03 23:59');
  b := pg_temp.done(5, 2, '2026-12-03 23:59:30');           -- 같은 한국 날짜 재완료
  c := public.member_complete_core('00000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005',
         2, '2026-12-03 15:01+00');                          -- = 한국 12/4 00:01
  d := pg_temp.done(5, 1, '2026-12-04 00:02');             -- 옛 회차 요청
  insert into r (name, ok, detail) values ('23:59 완료 · 당일 재완료 막음 · 00:01 새 회차 완료 · 옛 회차 무효',
    a->>'done_date' = '2026-12-03' and b->>'status' = 'done_today' and b->>'round_no' = '1'
    and c->>'status' = 'completed' and c->>'done_date' = '2026-12-04' and c->>'next_due_date' = '2026-12-18'
    and d->>'status' = 'already' and d->>'round_no' = '1' and pg_temp.logs(5) = 2, concat_ws(' | ', a, b, c, d));
end $$;

-- ④ 실패하면 이력·일정 모두 이전 상태 (갱신 단계에서 제약 위반을 일부러 일으킴)
-- 8회차 수정: 실제 회원 일정(예: 다음 예정일 2027년)에 걸리지 않게 테스트 일정 6에만 적용
alter table public.member_schedules add constraint t_fail
  check (id <> '10000000-0000-4000-8000-000000000006' or next_due_date < date '2027-01-01');
do $$ declare ok boolean := false; begin
  begin
    perform pg_temp.done(6, 1, '2026-12-20 10:00');          -- 다음 1/3 → 갱신에서 실패
  exception when check_violation then ok := true;
  end;
  insert into r (name, ok, detail) values ('저장 중 실패 → 롤백(이력 0, 예정일·회차 그대로)',
    ok and pg_temp.logs(6) = 0 and (pg_temp.s(6)).next_due_date = '2026-12-03' and (pg_temp.s(6)).round_no = 1
    and (pg_temp.s(6)).last_done_date is null, 'logs=' || pg_temp.logs(6));
end $$;
alter table public.member_schedules drop constraint t_fail;

-- ⑤ 유일 제약: 같은 회차 · 같은 날짜 이력은 직접 넣어도 거절
do $$ declare a boolean := false; b boolean := false; begin
  begin
    insert into public.member_schedule_logs (schedule_id, user_id, round_no, due_date, done_date, next_due_date)
    values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 1, '2026-12-03', '2026-11-30', '2026-12-14');
  exception when unique_violation then a := true; end;
  begin
    insert into public.member_schedule_logs (schedule_id, user_id, round_no, due_date, done_date, next_due_date)
    values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 9, '2026-12-03', '2026-11-28', '2026-12-14');
  exception when unique_violation then b := true; end;
  insert into r (name, ok, detail) values ('DB 유일 제약(회차·날짜)', a and b, a || ',' || b);
end $$;

-- ⑥ 단계 체크: 회원 T6 세션으로 (authenticated 역할 + JWT sub)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
set local role authenticated;
do $$ declare a jsonb; b jsonb; e1 boolean := false; begin
  a := public.set_member_step_check('10000000-0000-4000-8000-000000000006', 1, ':1', true);
  perform public.set_member_step_check('10000000-0000-4000-8000-000000000006', 1, 'sink-pedestal:5', true);
  perform public.set_member_step_check('10000000-0000-4000-8000-000000000006', 1, 'sink-pedestal:5', true); -- 두 번 눌러도 1행
  begin
    perform public.set_member_step_check('10000000-0000-4000-8000-000000000006', 1, 'toilet-back:2', true); -- 고르지 않은 부위
  exception when others then e1 := sqlerrm = 'invalid_step'; end;
  b := public.set_member_step_check('10000000-0000-4000-8000-000000000006', 2, ':1', true);                -- 없는 회차
  insert into r (name, ok, detail) values ('체크 저장 2개 · 고르지 않은 부위 거절 · 다른 회차 stale',
    a->>'status' = 'ok' and e1 and b->>'status' = 'stale'
    and (select count(*) from public.member_round_checks where schedule_id = '10000000-0000-4000-8000-000000000006') = 2,
    concat_ws(' | ', a, e1, b));
end $$;
do $$ declare j jsonb; late jsonb; begin
  j := public.complete_member_schedule('10000000-0000-4000-8000-000000000006', 1);   -- 부분 체크로 완료 (DB 시각)
  late := public.set_member_step_check('10000000-0000-4000-8000-000000000006', 1, 'faucet:8', true); -- 늦게 온 옛 탭 체크
  insert into r (name, ok, detail) values ('부분 체크로 완료 · 늦은 옛 회차 체크 거절 · 새 회차 체크 0개 · 부위 2곳 유지',
    j->>'status' = 'completed' and j->>'done_date' = to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD')
    and late->>'status' = 'stale'
    and (select count(*) from public.member_round_checks where schedule_id = '10000000-0000-4000-8000-000000000006' and round_no = 2) = 0
    and (select count(*) from public.member_round_checks where schedule_id = '10000000-0000-4000-8000-000000000006' and round_no = 1) = 2
    and (select array_agg(area_id order by area_id) from public.member_schedule_areas where schedule_id = '10000000-0000-4000-8000-000000000006')
        = array['faucet', 'sink-pedestal'],
    concat_ws(' | ', j, late));
end $$;

-- ⑦ 권한: 회원 B(T1)는 T6의 기록을 읽거나 바꿀 수 없다, 내부 함수는 직접 부를 수 없다
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$ declare e1 text; e2 text; e3 text; begin
  begin perform public.complete_member_schedule('10000000-0000-4000-8000-000000000006', 2); exception when others then e1 := sqlerrm; end;
  begin perform public.set_member_step_check('10000000-0000-4000-8000-000000000006', 2, ':1', true); exception when others then e2 := sqlerrm; end;
  begin perform public.member_complete_core('00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 2, now());
  exception when others then e3 := sqlerrm; end;
  insert into r (name, ok, detail) values ('회원 B: 남의 이력·체크 0행, 완료·체크 not_found, 내부 함수 권한 없음',
    (select count(*) from public.member_schedule_logs where schedule_id = '10000000-0000-4000-8000-000000000006') = 0
    and (select count(*) from public.member_round_checks where schedule_id = '10000000-0000-4000-8000-000000000006') = 0
    and (select count(*) from public.member_schedule_logs) = 1  -- 자기 것(T1) 1건만
    and e1 = 'not_found' and e2 = 'not_found' and e3 like 'permission denied%',
    concat_ws(' | ', e1, e2, e3));
end $$;
reset role;
set local role anon;
do $$ declare e1 text; e2 text; begin
  begin perform count(*) from public.member_schedule_logs; exception when others then e1 := sqlerrm; end;
  begin perform public.complete_member_schedule('10000000-0000-4000-8000-000000000006', 2); exception when others then e2 := sqlerrm; end;
  insert into r (name, ok, detail) values ('비회원: 이력 읽기·완료 권한 없음',
    e1 like 'permission denied%' and e2 like 'permission denied%', concat_ws(' | ', e1, e2));
end $$;
reset role;

-- ⑧ 기존 회원 일정은 실행 전 스냅샷과 같다 (8회차 수정: 회차·완료일도 스냅샷과 비교, 빈 완료일끼리는 같음)
insert into r (name, ok, detail)
select '기존 회원 일정 보존', coalesce(bool_and(m.next_due_date = b.next_due_date and m.round_no = b.round_no
  and m.last_done_date is not distinct from b.last_done_date
  and m.cycle_days = b.cycle_days and m.first_due_date = b.first_due_date), true)
  and count(*) = (select count(*) from before_members), count(*)::text || '건'
from before_members b join public.member_schedules m using (id);

select no, name, ok, detail from r order by no;

rollback;
