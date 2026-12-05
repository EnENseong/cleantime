import { withClient, type QueryResult } from '../supabase/session-query';
import { addDays, type ISODate } from '../date';
import type { ApplyInput } from './apply';
import type { LogPage } from './calendar';
import { sortLogs, type CompleteStatus, type RoundLog } from './complete';
import type { Due, MoveAsk, MoveReply } from './move';
import { writeProblem, type WriteProblem } from './write-problem';

/** 회원 본인의 일정 한 건 (member_schedules + member_schedule_areas) */
export interface MemberSchedule {
  id: string;
  routineId: string;
  firstDueDate: ISODate;
  nextDueDate: ISODate;
  cycleDays: number;
  areaIds: string[];
  /** 7회차: 현재(아직 완료하지 않은) 회차 번호와 마지막 완료일 */
  roundNo: number;
  lastDoneDate: ISODate | null;
  /** 11-2G: 날짜를 바꾼 횟수(화면이 최신인지 가려낸다) */
  dueVersion: number;
  /** 11-2C: 등록 시각(같은 예정일끼리 순서를 고정하는 데 쓴다) */
  createdAt: string;
}

export type MemberResult<T> = QueryResult<T>;

interface ScheduleRow {
  id: string;
  routine_id: string;
  first_due_date: string;
  next_due_date: string;
  cycle_days: number;
  round_no: number;
  last_done_date: string | null;
  due_version: number;
  created_at: string;
  member_schedule_areas: { area_id: string }[] | null;
}

interface LogRow {
  round_no: number;
  due_date: string;
  done_date: string;
  next_due_date: string;
}

const SELECT = 'id,routine_id,first_due_date,next_due_date,cycle_days,round_no,last_done_date,due_version,created_at,member_schedule_areas(area_id)';
const LOG_FIELDS = 'round_no,due_date,done_date,next_due_date';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toMemberSchedule(row: ScheduleRow): MemberSchedule {
  return {
    id: row.id,
    routineId: row.routine_id,
    firstDueDate: row.first_due_date,
    nextDueDate: row.next_due_date,
    cycleDays: row.cycle_days,
    roundNo: row.round_no,
    lastDoneDate: row.last_done_date,
    dueVersion: row.due_version,
    createdAt: row.created_at,
    // DB가 돌려주는 순서는 정해져 있지 않다. 표시·비교는 팩 순서로 다시 맞춘다(normalizeAreaIds)
    areaIds: (row.member_schedule_areas ?? []).map((a) => a.area_id),
  };
}

export function listMySchedules(): Promise<MemberResult<MemberSchedule[]>> {
  return withClient('일정 목록 조회', async (c) => {
    const { data, error } = await c.from('member_schedules').select(SELECT).order('next_due_date');
    if (error) throw new Error(error.message);
    return ((data ?? []) as ScheduleRow[]).map(toMemberSchedule);
  });
}

/** 없거나 다른 사람의 일정이면 data가 null (RLS로 보이지 않음) */
export function getMySchedule(id: string): Promise<MemberResult<MemberSchedule | null>> {
  if (!UUID.test(id)) return Promise.resolve({ ok: true, data: null });
  return withClient('일정 상세 조회', async (c) => {
    const { data, error } = await c.from('member_schedules').select(SELECT).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toMemberSchedule(data as ScheduleRow) : null;
  });
}

export function toRoundLog(row: LogRow): RoundLog {
  return { roundNo: row.round_no, dueDate: row.due_date, doneDate: row.done_date, nextDueDate: row.next_due_date };
}

export interface ScheduleRound {
  schedule: MemberSchedule;
  /** 최신 회차가 먼저 */
  logs: RoundLog[];
  /** 현재 회차에 체크한 단계 키 (R04: 다음 회차는 자동으로 비어 있음) */
  checkedSteps: string[];
}

/** U05: 일정 + 완료 이력 + 현재 회차의 단계 체크. 없거나 남의 일정이면 null */
export function getMyScheduleRound(id: string): Promise<MemberResult<ScheduleRound | null>> {
  if (!UUID.test(id)) return Promise.resolve({ ok: true, data: null });
  return withClient('일정 회차 조회', async (c) => {
    const { data, error } = await c.from('member_schedules').select(SELECT).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const schedule = toMemberSchedule(data as ScheduleRow);
    const [logs, checks] = await Promise.all([
      c.from('member_schedule_logs').select(LOG_FIELDS).eq('schedule_id', id),
      c.from('member_round_checks').select('step_key').eq('schedule_id', id).eq('round_no', schedule.roundNo),
    ]);
    if (logs.error) throw new Error(logs.error.message);
    if (checks.error) throw new Error(checks.error.message);
    return {
      schedule,
      logs: sortLogs(((logs.data ?? []) as LogRow[]).map(toRoundLog)),
      checkedSteps: ((checks.data ?? []) as { step_key: string }[]).map((r) => r.step_key),
    };
  });
}

const LOG_PAGE = 500;

interface CalendarLogRow extends Omit<LogRow, 'next_due_date'> {
  schedule_id: string;
}

/** 한 건 더 읽어 남은 기록이 있는지 본다. 남았으면 중간에 잘렸을 수 있는 마지막 날은 다음 조회로 넘긴다 */
export function toLogPage(rows: readonly CalendarLogRow[], limit: number): LogPage {
  const cut = rows.length > limit ? rows[rows.length - 1].done_date : null;
  return {
    logs: rows
      .filter((r) => cut === null || r.done_date > cut)
      .map((r) => ({ scheduleId: r.schedule_id, roundNo: r.round_no, dueDate: r.due_date, doneDate: r.done_date })),
    from: cut && addDays(cut, 1),
  };
}

/**
 * 11-2F-1 달력용 완료 기록: 모든 일정의 기록을 최근 것부터 한 번에(일정마다 읽지 않는다).
 * before가 있으면 그 날보다 앞선 기록만. 보통은 첫 조회 한 번에 전부 들어온다.
 */
export function listMyCompletions(before: ISODate | null = null): Promise<MemberResult<LogPage>> {
  return withClient('완료 기록 조회', async (c) => {
    const base = c.from('member_schedule_logs').select('schedule_id,round_no,due_date,done_date');
    const { data, error } = await (before ? base.lt('done_date', before) : base)
      .order('done_date', { ascending: false })
      .limit(LOG_PAGE + 1);
    if (error) throw new Error(error.message);
    return toLogPage((data ?? []) as CalendarLogRow[], LOG_PAGE);
  });
}

/** R05: 같은 루틴을 이미 담았는지 */
export function getMyScheduleByRoutine(routineId: string): Promise<MemberResult<MemberSchedule | null>> {
  return withClient('등록 여부 조회', async (c) => {
    const { data, error } = await c.from('member_schedules').select(SELECT).eq('routine_id', routineId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toMemberSchedule(data as ScheduleRow) : null;
  });
}

export type AddOutcome = { status: 'created' | 'exists'; id: string };

/** 한 트랜잭션으로 일정+부위를 만든다. 이미 있으면 기존 ID (DB 함수가 소유자·팩·부위·날짜·주기 재검증) */
export function addMySchedule(input: ApplyInput): Promise<MemberResult<AddOutcome>> {
  return withClient('일정 저장', async (c) => {
    const { data, error } = await c.rpc('add_member_schedule', {
      p_routine_id: input.routineId,
      p_area_ids: input.areaIds,
      p_first_due_date: input.firstDue,
      p_cycle_days: input.cycleDays,
    });
    if (error) throw new Error(error.message);
    const out = data as AddOutcome | null;
    if (!out || (out.status !== 'created' && out.status !== 'exists') || !UUID.test(out.id)) {
      throw new Error('저장 결과 형식이 올바르지 않음');
    }
    return out;
  });
}

export type WriteResult<T> = { ok: true; data: T } | { ok: false; reason: WriteProblem };

/** 저장 함수를 부르고, 실패하면 저장이 안 된 것이 확실한지 구분한다. 답을 읽지 못한 경우는 모두 unknown */
async function write<T>(label: string, fn: string, args: Record<string, unknown>, parse: (data: unknown) => T): Promise<WriteResult<T>> {
  const result = await withClient<WriteResult<T>>(label, async (c) => {
    const { data, error, status } = await c.rpc(fn, args);
    if (!error) return { ok: true, data: parse(data) };
    console.error(`[db] ${label} 실패:`, status, error.message);
    return { ok: false, reason: writeProblem(status, error.code) };
  });
  return result.ok ? result.data : { ok: false, reason: 'unknown' };
}

export type CompleteResponse = { status: CompleteStatus; log: RoundLog } | { status: 'stale' };

/**
 * R03: 완료 1건 + 다음 예정일을 한 트랜잭션으로 (DB 함수 complete_member_schedule).
 * 완료일·소유자는 DB가 정한다. 같은 회차를 다시 보내면 그 회차의 저장 결과(already)를 돌려준다.
 */
export function completeMySchedule(id: string, roundNo: number): Promise<WriteResult<CompleteResponse>> {
  return write('완료 저장', 'complete_member_schedule', { p_schedule_id: id, p_round_no: roundNo }, (data) => {
    const out = data as ({ status: string } & Partial<LogRow>) | null;
    if (out?.status === 'stale') return { status: 'stale' };
    if (out && (out.status === 'completed' || out.status === 'already' || out.status === 'done_today') && out.done_date) {
      return { status: out.status, log: toRoundLog(out as LogRow) };
    }
    throw new Error('완료 결과 형식이 올바르지 않음');
  });
}

/** R04: 현재 회차의 단계 체크. 완료 뒤 늦게 온 옛 회차 요청은 DB가 stale로 거절한다 */
export function setMyStepCheck(id: string, roundNo: number, stepKey: string, checked: boolean): Promise<WriteResult<'ok' | 'stale'>> {
  const args = { p_schedule_id: id, p_round_no: roundNo, p_step_key: stepKey, p_checked: checked };
  return write('단계 체크 저장', 'set_member_step_check', args, (data) => {
    const status = (data as { status?: string } | null)?.status;
    if (status === 'ok' || status === 'stale') return status;
    throw new Error('체크 결과 형식이 올바르지 않음');
  });
}

interface DueColumns {
  due_date: string;
  round_no: number;
  version: number;
  request: string | null;
}

const toDue = (row: DueColumns): Due => ({ dueDate: row.due_date, roundNo: row.round_no, version: row.version, request: row.request });

/** 11-2G 날짜 변경·실행 취소 (DB 함수 move_member_schedule). 다음 예정일 하나만 바뀐다 */
export function moveMySchedule(id: string, ask: MoveAsk): Promise<WriteResult<MoveReply>> {
  const args = { p_schedule_id: id, p_round_no: ask.roundNo, p_version: ask.version, p_request: ask.request, p_to: ask.to };
  return write<MoveReply>('날짜 변경', 'move_member_schedule', args, (data) => {
    const out = data as ({ status: string } & DueColumns) | null;
    if (out?.status === 'moved' || out?.status === 'changed') return { status: out.status, due: toDue(out) };
    if (out?.status === 'range' || out?.status === 'expired') return { status: out.status };
    throw new Error('날짜 변경 결과 형식이 올바르지 않음');
  });
}

/** 예정일만 읽는다. 없거나 남의 일정이면 null */
export function getMyDue(id: string): Promise<MemberResult<Due | null>> {
  if (typeof id !== 'string' || !UUID.test(id)) return Promise.resolve({ ok: true, data: null });
  return withClient('예정일 조회', async (c) => {
    const { data, error } = await c
      .from('member_schedules')
      .select('due_date:next_due_date,round_no,version:due_version,request:due_request')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toDue(data as DueColumns) : null;
  });
}
