import type { ISODate } from '@/lib/date';
import { completeSchedule, type CleaningLog, type Schedule } from '@/lib/schedule';
import { buildSchedules, type ScenarioKey } from '@/data/scenarios';

export type CheckKind = 'supplies' | 'steps';

/** R04: 회차 진행 상태. 준비물 체크 저장 여부는 미정이라 이번 회차는 화면 상태로만 둔다 */
export interface RoundChecks {
  supplies: readonly number[];
  steps: readonly number[];
}

export interface DoneNotice {
  scheduleId: string;
  name: string;
  log: CleaningLog;
  nextDueDate: ISODate;
}

export interface ScheduleState {
  scenario: ScenarioKey;
  today: ISODate;
  schedules: readonly Schedule[];
  checks: Readonly<Record<string, RoundChecks>>;
  notice: DoneNotice | null;
  overdueExpanded: boolean;
  lastViewedId: string | null;
}

export type ScheduleAction =
  | { type: 'loadScenario'; scenario: ScenarioKey }
  | { type: 'toggleCheck'; scheduleId: string; kind: CheckKind; index: number }
  | { type: 'complete'; scheduleId: string; roundDueDate: ISODate }
  | { type: 'setOverdueExpanded'; expanded: boolean }
  | { type: 'viewed'; scheduleId: string };

export const EMPTY_CHECKS: RoundChecks = { supplies: [], steps: [] };

export function initialState(scenario: ScenarioKey, today: ISODate): ScheduleState {
  return {
    scenario,
    today,
    schedules: buildSchedules(scenario),
    checks: {},
    notice: null,
    overdueExpanded: false,
    lastViewedId: null,
  };
}

export function checksOf(state: ScheduleState, scheduleId: string): RoundChecks {
  return state.checks[scheduleId] ?? EMPTY_CHECKS;
}

function toggleIndex(list: readonly number[], index: number): readonly number[] {
  return list.includes(index) ? list.filter((i) => i !== index) : [...list, index].sort((a, b) => a - b);
}

function complete(state: ScheduleState, scheduleId: string, roundDueDate: ISODate): ScheduleState {
  const target = state.schedules.find((s) => s.id === scheduleId);
  if (!target) return state;
  const result = completeSchedule(target, { roundDueDate, doneDate: state.today });
  // 같은 회차 재요청·같은 날 재완료는 상태를 바꾸지 않는다 (R03)
  if (!result.ok) return state;
  return {
    ...state,
    schedules: state.schedules.map((s) => (s.id === scheduleId ? result.schedule : s)),
    checks: { ...state.checks, [scheduleId]: EMPTY_CHECKS }, // R04: 다음 회차는 빈 체크리스트
    notice: { scheduleId, name: target.name, log: result.log, nextDueDate: result.schedule.dueDate },
  };
}

export function scheduleReducer(state: ScheduleState, action: ScheduleAction): ScheduleState {
  switch (action.type) {
    case 'loadScenario':
      return initialState(action.scenario, state.today);
    case 'toggleCheck': {
      const current = checksOf(state, action.scheduleId);
      const next = { ...current, [action.kind]: toggleIndex(current[action.kind], action.index) };
      return { ...state, checks: { ...state.checks, [action.scheduleId]: next } };
    }
    case 'complete':
      return complete(state, action.scheduleId, action.roundDueDate);
    case 'setOverdueExpanded':
      return { ...state, overdueExpanded: action.expanded };
    case 'viewed': {
      // 다른 일정을 열면 이전 완료 피드백은 내린다
      const keepNotice = state.notice?.scheduleId === action.scheduleId;
      return { ...state, lastViewedId: action.scheduleId, notice: keepNotice ? state.notice : null };
    }
  }
}
