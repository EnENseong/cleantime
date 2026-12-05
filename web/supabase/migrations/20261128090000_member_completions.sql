-- 7회차: 회원 일정의 단계 체크(R04) · 완료 이력과 다음 예정일(R03)
-- 회차는 날짜가 아니라 증가하는 회차 번호(round_no)로 구별한다. 예정일은 반복될 수 있다(예: 한 주기 일찍 완료).
-- 규칙은 src/lib/member/complete.ts(completeRound)와 같다. 같은 날짜 예제로 대조한다(보고서 14절).

-- 기존 일정은 1회차 · 완료 이력 0건으로 시작한다 (첫 예정일·부위·주기는 그대로)
alter table public.member_schedules
  add column round_no integer not null default 1 check (round_no >= 1),
  add column last_done_date date;

-- 완료 이력: 일정의 한 회차는 한 번, 같은 한국 날짜에도 한 번 (유일 제약)
create table public.member_schedule_logs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.member_schedules (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  round_no integer not null check (round_no >= 1),
  -- 완료 전 그 회차의 예정일 · 실제 완료일(한국 날짜) · 그때 정한 다음 예정일
  due_date date not null,
  done_date date not null,
  next_due_date date not null,
  created_at timestamptz not null default now(),
  constraint member_schedule_logs_round_unique unique (schedule_id, round_no),
  constraint member_schedule_logs_day_unique unique (schedule_id, done_date)
);

-- 현재 회차의 단계 체크 (R04). 회차 번호가 키라 다음 회차는 자동으로 빈 체크리스트다
-- step_key = '<부위 ID 또는 빈 문자열>:<단계 번호>' (pack_steps의 (area_id, step_no))
create table public.member_round_checks (
  schedule_id uuid not null references public.member_schedules (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  round_no integer not null check (round_no >= 1),
  step_key text not null,
  created_at timestamptz not null default now(),
  primary key (schedule_id, round_no, step_key)
);

create index member_schedule_logs_schedule_idx on public.member_schedule_logs (schedule_id, round_no desc);

alter table public.member_schedule_logs enable row level security;
alter table public.member_round_checks enable row level security;

-- 본인 것만 읽는다. 쓰기 정책·권한은 두지 않고 아래 함수로만 쓴다
create policy "본인 완료 이력 읽기" on public.member_schedule_logs
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "본인 단계 체크 읽기" on public.member_round_checks
  for select to authenticated using ((select auth.uid()) = user_id);

grant select on public.member_schedule_logs, public.member_round_checks to authenticated;

/*
 * 완료 처리 본체. 시각(p_now)을 인자로 받아 한국 자정 경계를 고정 시각으로 검사할 수 있게 한다.
 * 앱에서는 직접 부를 수 없고(권한 없음) complete_member_schedule()을 거친다.
 * 순서: 일정 행 잠금(동시 요청 직렬화) → 이미 완료된 회차면 그 결과 → 현재 회차가 아니면 stale
 *       → 오늘 이미 완료했으면 done_today → 이력 추가 + 일정 갱신 + 회차 전환 (한 트랜잭션)
 */
create function public.member_complete_core(
  p_user uuid,
  p_schedule_id uuid,
  p_round_no integer,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  v_s public.member_schedules%rowtype;
  v_log public.member_schedule_logs%rowtype;
begin
  if p_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_s from public.member_schedules s
  where s.id = p_schedule_id and s.user_id = p_user
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- 응답 유실 후 재시도·두 탭·다음 날 옛 탭: 그 회차의 저장 결과를 돌려주고 아무것도 바꾸지 않는다
  select * into v_log from public.member_schedule_logs l
  where l.schedule_id = v_s.id and l.round_no = p_round_no;
  if found then
    return jsonb_build_object('status', 'already', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
      'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
  end if;

  if p_round_no is distinct from v_s.round_no then
    return jsonb_build_object('status', 'stale', 'round_no', v_s.round_no);
  end if;

  if v_s.last_done_date = v_today then
    select * into v_log from public.member_schedule_logs l
    where l.schedule_id = v_s.id and l.done_date = v_today;
    return jsonb_build_object('status', 'done_today', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
      'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
  end if;

  -- 다음 예정일 = 실제 완료일 + 개인 주기. 첫 예정일·부위·주기는 바꾸지 않는다
  insert into public.member_schedule_logs (schedule_id, user_id, round_no, due_date, done_date, next_due_date)
  values (v_s.id, p_user, v_s.round_no, v_s.next_due_date, v_today, v_today + v_s.cycle_days)
  returning * into v_log;

  update public.member_schedules
  set next_due_date = v_log.next_due_date, last_done_date = v_today, round_no = v_s.round_no + 1
  where id = v_s.id;

  return jsonb_build_object('status', 'completed', 'round_no', v_log.round_no, 'due_date', v_log.due_date,
    'done_date', v_log.done_date, 'next_due_date', v_log.next_due_date);
end;
$$;

revoke execute on function public.member_complete_core(uuid, uuid, integer, timestamptz) from public, anon, authenticated;

/* 앱이 부르는 완료 함수: 소유자 = auth.uid(), 완료일 = DB 시각의 한국 날짜 (요청 값을 믿지 않음) */
create function public.complete_member_schedule(p_schedule_id uuid, p_round_no integer)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.member_complete_core(auth.uid(), p_schedule_id, p_round_no, now());
$$;

revoke execute on function public.complete_member_schedule(uuid, integer) from public, anon;
grant execute on function public.complete_member_schedule(uuid, integer) to authenticated;

/*
 * 현재 회차의 단계 체크를 켜고 끈다.
 * 완료 처리와 같은 일정 행을 잠가 순서를 정한다. 완료 뒤 늦게 도착한 옛 회차 요청은 stale로 거절한다.
 * 단계는 그 팩의 공통 단계이거나 이 일정이 고른 부위의 단계여야 한다(R11).
 */
create function public.set_member_step_check(
  p_schedule_id uuid,
  p_round_no integer,
  p_step_key text,
  p_checked boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_s public.member_schedules%rowtype;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_s from public.member_schedules s
  where s.id = p_schedule_id and s.user_id = v_user
  for share;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if p_round_no is distinct from v_s.round_no then
    return jsonb_build_object('status', 'stale', 'round_no', v_s.round_no);
  end if;

  if not exists (
    select 1 from public.pack_steps st
    where st.pack_id = v_s.routine_id
      and coalesce(st.area_id, '') || ':' || st.step_no = p_step_key
      and (st.area_id is null or exists (
        select 1 from public.member_schedule_areas a where a.schedule_id = v_s.id and a.area_id = st.area_id
      ))
  ) then
    raise exception 'invalid_step' using errcode = 'P0001';
  end if;

  if p_checked then
    insert into public.member_round_checks (schedule_id, user_id, round_no, step_key)
    values (v_s.id, v_user, v_s.round_no, p_step_key)
    on conflict do nothing;
  else
    delete from public.member_round_checks c
    where c.schedule_id = v_s.id and c.round_no = v_s.round_no and c.step_key = p_step_key;
  end if;

  return jsonb_build_object('status', 'ok', 'round_no', v_s.round_no);
end;
$$;

revoke execute on function public.set_member_step_check(uuid, integer, text, boolean) from public, anon;
grant execute on function public.set_member_step_check(uuid, integer, text, boolean) to authenticated;
