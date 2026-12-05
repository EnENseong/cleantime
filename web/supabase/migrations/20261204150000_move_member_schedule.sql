-- 11-2G-1B: 이번 청소일 옮기기 · 실행 취소
-- 다음 예정일(next_due_date) 하나만 바꾼다. 첫 예정일·주기·회차·체크·부위·완료 기록·구매·포인트는 건드리지 않는다.
-- 판정 규칙은 src/lib/member/move.ts(judgeMove)와 같다.

-- 변경 이력은 남기지 않는다. 직전 변경 하나를 가려내고 되돌리는 데 필요한 값만 둔다
alter table public.member_schedules
  -- 날짜가 바뀔 때마다 1씩. 옛 화면의 요청과 A→B→A 뒤의 옛 취소를 가려낸다
  add column due_version integer not null default 0 check (due_version >= 0),
  -- 마지막으로 날짜를 바꾼 요청. 응답을 잃은 화면이 자기 요청이 저장됐는지 확인한다(날짜가 같다고 성공은 아니다)
  add column due_request uuid,
  add column undo_due_date date,
  add column undo_round_no integer,
  add column undo_at timestamptz,
  add constraint member_schedules_undo_all_or_none check (num_nonnulls(undo_due_date, undo_round_no, undo_at) in (0, 3));

/*
 * 날짜 변경(p_to)과 실행 취소(p_to가 null)의 본체. 시각을 인자로 받아 자정과 10분 경계를 고정 시각으로 검사한다.
 * 완료(member_complete_core)와 같은 일정 행을 잠그므로 둘이 동시에 와도 순서가 정해진다.
 * 순서: 같은 요청의 재전송이면 지금 값 → 회차·version이 다르면 changed → 취소 가능 여부 / 날짜 범위 → 저장
 */
create function public.member_move_core(
  p_user uuid,
  p_schedule_id uuid,
  p_round_no integer,
  p_version integer,
  p_request uuid,
  p_to date,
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
  v_status text := 'changed';
begin
  if p_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_request is null then
    raise exception 'invalid_request' using errcode = 'P0001';
  end if;

  select * into v_s from public.member_schedules s
  where s.id = p_schedule_id and s.user_id = p_user
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if v_s.due_request = p_request and v_s.round_no = p_round_no then
    v_status := 'moved';
  elsif v_s.round_no is distinct from p_round_no or v_s.due_version is distinct from p_version then
    v_status := 'changed';
  elsif p_to is null then
    if v_s.undo_round_no is distinct from v_s.round_no or p_now - v_s.undo_at > interval '10 minutes' then
      v_status := 'expired';
    else
      update public.member_schedules
      set next_due_date = v_s.undo_due_date, due_version = v_s.due_version + 1, due_request = p_request,
          undo_due_date = null, undo_round_no = null, undo_at = null
      where id = v_s.id
      returning * into v_s;
      v_status := 'moved';
    end if;
  elsif p_to < v_today + (v_s.last_done_date is not distinct from v_today)::integer or p_to > v_today + 365 then
    v_status := 'range';
  elsif p_to <> v_s.next_due_date then
    update public.member_schedules
    set next_due_date = p_to, due_version = v_s.due_version + 1, due_request = p_request,
        undo_due_date = v_s.next_due_date, undo_round_no = v_s.round_no, undo_at = p_now
    where id = v_s.id
    returning * into v_s;
    v_status := 'moved';
  end if;

  return jsonb_build_object('status', v_status, 'due_date', v_s.next_due_date, 'round_no', v_s.round_no,
    'version', v_s.due_version, 'request', v_s.due_request);
end;
$$;

revoke execute on function public.member_move_core(uuid, uuid, integer, integer, uuid, date, timestamptz) from public, anon, authenticated;

/*
 * 앱이 부르는 함수: 소유자 = auth.uid(). 되돌릴 날짜는 요청이 아니라 저장된 직전 값에서 나온다 */
create function public.move_member_schedule(p_schedule_id uuid, p_round_no integer, p_version integer, p_request uuid, p_to date)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.member_move_core(auth.uid(), p_schedule_id, p_round_no, p_version, p_request, p_to, now());
$$;

revoke execute on function public.move_member_schedule(uuid, integer, integer, uuid, date) from public, anon;
grant execute on function public.move_member_schedule(uuid, integer, integer, uuid, date) to authenticated;
