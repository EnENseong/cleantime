-- 6회차: 회원 개인 일정 저장 (U04 → U01 → U05)
-- D13: 무료 단일 팩 = 루틴 하나. 팩 ID를 루틴 식별자로 쓴다.
-- R05: 사용자 × 루틴은 하나만 (DB 유일 제약). R08: 소유자는 서버에서 인증된 사용자. R11: 부위 검증.

create table public.member_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_id text not null references public.packs (id),
  first_due_date date not null,
  -- 처음에는 첫 예정일과 같다. 완료 처리(7회차)에서 갱신한다
  next_due_date date not null,
  cycle_days integer not null check (cycle_days between 1 and 365),
  created_at timestamptz not null default now(),
  constraint member_schedules_user_routine_unique unique (user_id, routine_id)
);

-- 일정 한 건에 고른 부위 여러 개 (부위 없는 팩은 0행)
create table public.member_schedule_areas (
  schedule_id uuid not null references public.member_schedules (id) on delete cascade,
  pack_id text not null,
  area_id text not null,
  primary key (schedule_id, area_id),
  constraint member_schedule_areas_area_fk foreign key (pack_id, area_id) references public.pack_areas (pack_id, id)
);

create index member_schedules_user_idx on public.member_schedules (user_id, next_due_date);

alter table public.member_schedules enable row level security;
alter table public.member_schedule_areas enable row level security;

-- 본인 일정만 읽는다. 쓰기 정책은 두지 않고 아래 함수로만 만든다
create policy "본인 일정 읽기" on public.member_schedules
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "본인 일정의 부위 읽기" on public.member_schedule_areas
  for select to authenticated
  using (exists (
    select 1 from public.member_schedules s
    where s.id = schedule_id and s.user_id = (select auth.uid())
  ));

grant select on public.member_schedules, public.member_schedule_areas to authenticated;

/*
 * 일정 한 건 + 부위를 한 트랜잭션으로 만든다.
 * - 소유자는 auth.uid() (클라이언트가 보낸 값을 쓰지 않는다)
 * - 승인된 무료 팩, 팩에 실제로 있는 부위, 부위 팩은 1곳 이상, 날짜·주기 범위를 검사
 * - 같은 사용자·루틴이 이미 있으면(이중 클릭·두 탭·재시도) 새로 만들지 않고 기존 일정 ID를 돌려준다
 * 반환: { status: 'created' | 'exists', id }
 */
create function public.add_member_schedule(
  p_routine_id text,
  p_area_ids text[],
  p_first_due_date date,
  p_cycle_days integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_areas text[] := coalesce(p_area_ids, '{}');
  v_has_areas boolean;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.packs p
    where p.id = p_routine_id and p.status = 'approved' and p.price_points = 0
  ) then
    raise exception 'pack_unavailable' using errcode = 'P0001';
  end if;

  if p_cycle_days is null or p_cycle_days < 1 or p_cycle_days > 365 then
    raise exception 'invalid_cycle' using errcode = 'P0001';
  end if;

  if p_first_due_date is null or p_first_due_date < v_today - 365 or p_first_due_date > v_today + 365 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;

  select exists (select 1 from public.pack_areas a where a.pack_id = p_routine_id) into v_has_areas;
  if v_has_areas and cardinality(v_areas) = 0 then
    raise exception 'areas_required' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(v_areas) as x(area_id)
    where not exists (select 1 from public.pack_areas a where a.pack_id = p_routine_id and a.id = x.area_id)
  ) then
    raise exception 'invalid_area' using errcode = 'P0001';
  end if;

  insert into public.member_schedules (user_id, routine_id, first_due_date, next_due_date, cycle_days)
  values (v_user, p_routine_id, p_first_due_date, p_first_due_date, p_cycle_days)
  on conflict (user_id, routine_id) do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.member_schedules s
    where s.user_id = v_user and s.routine_id = p_routine_id;
    return jsonb_build_object('status', 'exists', 'id', v_id);
  end if;

  insert into public.member_schedule_areas (schedule_id, pack_id, area_id)
  select distinct v_id, p_routine_id, x.area_id from unnest(v_areas) as x(area_id);

  return jsonb_build_object('status', 'created', 'id', v_id);
end;
$$;

revoke execute on function public.add_member_schedule(text, text[], date, integer) from public, anon;
grant execute on function public.add_member_schedule(text, text[], date, integer) to authenticated;
