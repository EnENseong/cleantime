import { addDays, type ISODate } from '../date';
import { assertCycleDays, timingOf, type CleaningLog, type Timing } from '../schedule';

/**
 * 7회차 회원 완료 규칙 (R03·R04). DB 함수 member_complete_core()와 같은 순서로 판정한다.
 * 회차는 증가하는 번호로 구별한다 — 한 주기 일찍 완료하면 다음 예정일이 원래 예정일과 같을 수 있어서
 * 날짜(3회차 completeSchedule의 roundDueDate)만으로는 옛 화면의 재전송을 가려낼 수 없다.
 */

/** 일정의 현재 회차 상태 (member_schedules) */
export interface RoundState {
  roundNo: number;
  nextDueDate: ISODate;
  lastDoneDate: ISODate | null;
  cycleDays: number;
}

/** 완료 이력 1건 (member_schedule_logs) */
export interface RoundLog {
  roundNo: number;
  dueDate: ISODate;
  doneDate: ISODate;
  nextDueDate: ISODate;
}

export type CompleteStatus = 'completed' | 'already' | 'done_today';

export type CompleteOutcome =
  | { status: CompleteStatus; log: RoundLog; next: RoundState }
  | { status: 'stale'; currentRound: number };

/**
 * 1) 요청한 회차가 이미 완료됐으면(재시도·두 탭·다음 날 옛 탭) 그 회차의 결과를 그대로
 * 2) 현재 회차가 아니면 stale
 * 3) 오늘(한국 날짜) 이미 완료했으면 오늘의 결과 (같은 날 두 번 완료 금지)
 * 4) 아니면 완료: 다음 예정일 = 실제 완료일 + 개인 주기, 회차 + 1
 */
export function completeRound(
  state: RoundState,
  logs: readonly RoundLog[],
  requestRound: number,
  today: ISODate,
): CompleteOutcome {
  const done = logs.find((l) => l.roundNo === requestRound);
  if (done) return { status: 'already', log: done, next: state };
  if (requestRound !== state.roundNo) return { status: 'stale', currentRound: state.roundNo };
  const todayLog = state.lastDoneDate === today ? logs.find((l) => l.doneDate === today) : undefined;
  if (todayLog) return { status: 'done_today', log: todayLog, next: state };

  const log: RoundLog = {
    roundNo: state.roundNo,
    dueDate: state.nextDueDate,
    doneDate: today,
    nextDueDate: addDays(today, assertCycleDays(state.cycleDays)),
  };
  return {
    status: 'completed',
    log,
    next: { ...state, roundNo: state.roundNo + 1, nextDueDate: log.nextDueDate, lastDoneDate: today },
  };
}

export interface RoundSummary {
  log: RoundLog;
  timing: Timing;
}

/** 오늘 완료한 회차의 결과. 없으면 null — 결과 화면 여부를 알림이 아니라 저장된 이력으로 정한다 */
export function completedToday(state: Pick<RoundState, 'lastDoneDate'>, logs: readonly RoundLog[], today: ISODate): RoundSummary | null {
  if (state.lastDoneDate !== today) return null;
  const log = logs.find((l) => l.doneDate === today);
  return log ? { log, timing: timingOf(toCleaningLog(log)) } : null;
}

/** 3회차 완료 기록 표시(HistoryList·timingOf)를 재사용하기 위한 변환 */
export function toCleaningLog(log: RoundLog): CleaningLog {
  return { dueDate: log.dueDate, doneDate: log.doneDate };
}

/** 최신 회차가 먼저 */
export function sortLogs(logs: readonly RoundLog[]): RoundLog[] {
  return [...logs].sort((a, b) => b.roundNo - a.roundNo);
}
