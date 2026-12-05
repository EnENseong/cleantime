import { addDays, diffDays, isISODate, type ISODate } from './date';

export interface Supply {
  name: string;
  short: string;
  qty: string;
}

export interface Routine {
  id: string;
  name: string;
  pack: string;
  place: string;
  cycleDays: number;
  supplies: readonly Supply[];
  criteria: readonly string[];
  steps: readonly string[];
  source: string;
}

/** 완료 기록 1건 = 회차 예정일 + 실제 완료일 (cleaning_logs) */
export interface CleaningLog {
  dueDate: ISODate;
  doneDate: ISODate;
}

/** 사용자 일정 (my_schedules). logs는 최신순 */
export interface Schedule {
  id: string;
  routine: Routine;
  name: string;
  cycleDays: number;
  dueDate: ISODate;
  lastDoneDate: ISODate | null;
  logs: CleaningLog[];
}

export type Bucket = 'overdue' | 'today' | 'upcoming';

export function bucketOf(dueDate: ISODate, today: ISODate): Bucket {
  const days = diffDays(today, dueDate);
  if (days < 0) return 'overdue';
  return days === 0 ? 'today' : 'upcoming';
}

export interface ScheduleGroups {
  today: Schedule[];
  overdue: Schedule[];
  upcoming: Schedule[];
}

/** 모든 구역을 예정일 오름차순으로 정렬 (밀린 일정은 가장 오래된 것부터) */
export function groupSchedules(list: readonly Schedule[], today: ISODate): ScheduleGroups {
  const sorted = [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return {
    today: sorted.filter((s) => bucketOf(s.dueDate, today) === 'today'),
    overdue: sorted.filter((s) => bucketOf(s.dueDate, today) === 'overdue'),
    upcoming: sorted.filter((s) => bucketOf(s.dueDate, today) === 'upcoming'),
  };
}

export function relativeLabel(dueDate: ISODate, today: ISODate): string {
  const days = diffDays(today, dueDate);
  if (days < 0) return `${-days}일 지남`;
  return days === 0 ? '오늘' : `${days}일 후`;
}

export type TimingKind = 'early' | 'onTime' | 'late';

export interface Timing {
  kind: TimingKind;
  days: number;
}

/** R03: 회차 예정일과 실제 완료일 비교 */
export function timingOf(log: CleaningLog): Timing {
  const days = diffDays(log.dueDate, log.doneDate);
  if (days < 0) return { kind: 'early', days: -days };
  return days === 0 ? { kind: 'onTime', days: 0 } : { kind: 'late', days };
}

export function timingLabel(timing: Timing): string {
  if (timing.kind === 'early') return `${timing.days}일 일찍 완료`;
  return timing.kind === 'onTime' ? '예정일에 완료' : `${timing.days}일 늦게 완료`;
}

export function isDoneOn(schedule: Schedule, date: ISODate): boolean {
  return schedule.lastDoneDate === date;
}

export interface CompletionSummary {
  log: CleaningLog;
  timing: Timing;
  nextDueDate: ISODate;
}

/**
 * 주어진 날짜에 완료한 회차의 결과. 완료하지 않았으면 null.
 * 일시적인 완료 알림이 아니라 일정 데이터에서 계산하므로, 다른 화면을 다녀와도 같은 결과를 보여 준다.
 */
export function completionOn(schedule: Schedule, date: ISODate): CompletionSummary | null {
  if (!isDoneOn(schedule, date)) return null;
  const log = schedule.logs.find((l) => l.doneDate === date);
  if (!log) return null;
  return { log, timing: timingOf(log), nextDueDate: schedule.dueDate };
}

export function assertCycleDays(days: number): number {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(`주기는 1 이상의 정수 일수여야 합니다: ${days}`);
  }
  return days;
}

export interface CompleteInput {
  /** 사용자가 완료를 누른 화면에 표시된 회차 예정일 */
  roundDueDate: ISODate;
  /** 실제 완료일 (한국 날짜) */
  doneDate: ISODate;
}

export type CompleteResult =
  | { ok: true; schedule: Schedule; log: CleaningLog }
  | { ok: false; reason: 'stale-round' | 'already-done-today' | 'invalid-date' };

/**
 * R03: 완료 기록 1건과 다음 예정일(실제 완료일 + 주기)을 함께 만든다.
 * 이미 지나간 회차를 다시 완료하거나 같은 날 두 번 완료하면 아무것도 바꾸지 않는다.
 * R04: 체크 초기화는 호출하는 쪽(상태 저장소)에서 함께 처리한다.
 */
export function completeSchedule(schedule: Schedule, input: CompleteInput): CompleteResult {
  if (!isISODate(input.doneDate) || !isISODate(input.roundDueDate)) {
    return { ok: false, reason: 'invalid-date' };
  }
  if (input.roundDueDate !== schedule.dueDate) return { ok: false, reason: 'stale-round' };
  if (isDoneOn(schedule, input.doneDate)) return { ok: false, reason: 'already-done-today' };

  const log: CleaningLog = { dueDate: schedule.dueDate, doneDate: input.doneDate };
  const next: Schedule = {
    ...schedule,
    dueDate: addDays(input.doneDate, assertCycleDays(schedule.cycleDays)),
    lastDoneDate: input.doneDate,
    logs: [log, ...schedule.logs],
  };
  return { ok: true, schedule: next, log };
}
