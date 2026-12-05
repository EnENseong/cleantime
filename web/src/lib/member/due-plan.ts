import { diffDays, isISODate, type ISODate } from '../date';
import { CYCLE_MAX, CYCLE_MIN, firstDueProblem, fullDate, lastDoneProblem, monthDay, suggestFromLastDone, weekendShortcut } from './apply';

/**
 * U04 첫 예정일 결정 규칙(순수). 칩 표시·확정 요약·폼 제출값이 모두 이 상태 하나에서 나온다.
 *
 * - 방식: auto(처음 들어온 기본값) · calc(마지막 청소일 + 주기) · manual(사용자가 정한 날, 빈칸 포함)
 * - 마지막 청소일을 넣으면 calc. 유효한 주기가 생기는 시점(나중에 주기를 골라도)에 계산하고, calc인 동안 주기를 바꾸면 다시 계산한다.
 * - 오늘·이번 주말·직접 선택·‘이 날짜로 고정’은 manual. 이후 주기 변경은 반복 간격에만 적용된다. 마지막 청소일을 다시 넣으면 calc로 돌아간다.
 * - 칩은 날짜 값에서 정한다(사용자가 ‘직접 선택’을 열었으면 그대로). 접기·펼치기는 상태를 바꾸지 않는다.
 * - 오류 뒤에는 폼이 함께 보낸 방식·열림 값으로 그대로 되살린다(날짜 세 값으로 추측하지 않는다). 빈 날짜도 빈 값 그대로.
 * - 날짜 기준(오늘·이번 주말)은 상태에 들고 있다가 ‘오늘’·‘이번 주말’을 누를 때 새 기준으로 바꾼다(자정을 넘긴 폼).
 */
export type DueMode = 'auto' | 'calc' | 'manual';
export type DueChoice = 'today' | 'weekend' | 'custom';

export interface DueDays {
  today: ISODate;
  weekend: ISODate;
}

export interface DueState {
  firstDue: string;
  cycle: string;
  lastDone: string;
  mode: DueMode;
  /** 사용자가 ‘직접 선택’을 열어 둔 상태 */
  customOpen: boolean;
  days: DueDays;
  /**
   * 11-2C-2A 보완: 첫 예정일을 사용자가 한 번이라도 건드렸는지(칩·직접 입력·고정·마지막 청소일).
   * mode 'auto'만으로는 알 수 없다 — 계산 중 마지막 청소일을 지워도 auto가 되고, 오류 복원에도 auto가 올 수 있다.
   */
  touched: boolean;
}

export type DueEvent =
  | { type: 'today'; days?: DueDays }
  | { type: 'weekend'; days?: DueDays }
  | { type: 'custom' }
  | { type: 'customDate'; value: string }
  | { type: 'pin' }
  | { type: 'cycle'; value: string }
  | { type: 'lastDone'; value: string }
  /**
   * 자정이 지나 한국 날짜가 바뀜: 칩 기준을 바꾼다. 건드리지 않은 처음 기본값(오늘)만 새 오늘로 옮기고(moveDefault),
   * 직접·계산·고정한 날짜와 구매 확인 중(moveDefault=false)에는 날짜를 바꾸지 않는다.
   */
  | { type: 'rollover'; days: DueDays; moveDefault: boolean };

export function daysFor(today: ISODate): DueDays {
  return { today, weekend: weekendShortcut(today) };
}

/**
 * 지금 기준 날짜(11-2C-2A): 기기의 한국 날짜가 지금 기준보다 뒤면(자정·이틀 경과·오래 열린 탭) 그 날로 넘어간다.
 * 앞이면(기기 시계가 한국 날짜보다 이전) 기준을 바꾸지 않고 skew로 알린다 — 화면은 재확인 안내만 하고 입력을 보존한다.
 */
export function nextToday(current: ISODate, device: string): { today: ISODate; skew: boolean } {
  if (!isISODate(device)) return { today: current, skew: false };
  const gap = diffDays(current, device);
  return gap >= 0 ? { today: gap > 0 ? device : current, skew: false } : { today: current, skew: true };
}

export function validCycle(raw: string): number | null {
  if (!/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= CYCLE_MIN && n <= CYCLE_MAX ? n : null;
}

/** 계산에 쓸 수 있는 마지막 청소일(오늘−365일~오늘) */
export function validLastDone(raw: string, today: ISODate): ISODate | null {
  return raw && lastDoneProblem(raw, today) === null ? raw : null;
}

/** 계산 결과(둘 다 유효할 때만) */
export function calcFirstDue(lastDone: string, cycle: string, today: ISODate): ISODate | null {
  const last = validLastDone(lastDone, today);
  const days = validCycle(cycle);
  return last && days !== null ? suggestFromLastDone(last, days) : null;
}

function applyCalc(state: DueState): DueState {
  const next = calcFirstDue(state.lastDone, state.cycle, state.days.today);
  return next ? { ...state, firstDue: next, customOpen: false } : state;
}

export function dueReducer(state: DueState, event: DueEvent): DueState {
  const next = reduceDue(state, event);
  // 날짜를 정하는 조작이면 ‘건드림’으로 남긴다(주기 변경·날짜 기준 갱신은 아님)
  return event.type === 'cycle' || event.type === 'rollover' || next.touched ? next : { ...next, touched: true };
}

function reduceDue(state: DueState, event: DueEvent): DueState {
  switch (event.type) {
    case 'today': {
      const days = event.days ?? state.days;
      return { ...state, days, firstDue: days.today, mode: 'manual', customOpen: false };
    }
    case 'weekend': {
      const days = event.days ?? state.days;
      return { ...state, days, firstDue: days.weekend, mode: 'manual', customOpen: false };
    }
    case 'custom':
      return { ...state, mode: 'manual', customOpen: true };
    case 'customDate':
      return { ...state, firstDue: event.value, mode: 'manual', customOpen: true };
    case 'pin':
      return { ...state, mode: 'manual' };
    case 'rollover': {
      const untouchedDefault = event.moveDefault && !state.touched && state.mode === 'auto' && state.firstDue === state.days.today;
      if (untouchedDefault) return { ...state, days: event.days, firstDue: event.days.today, customOpen: false };
      return { ...state, days: event.days, customOpen: state.customOpen || (state.firstDue !== event.days.today && state.firstDue !== event.days.weekend) };
    }
    case 'cycle': {
      const next = { ...state, cycle: event.value };
      return next.mode === 'calc' ? applyCalc(next) : next;
    }
    case 'lastDone': {
      const next = { ...state, lastDone: event.value };
      if (validLastDone(event.value, state.days.today)) return applyCalc({ ...next, mode: 'calc' });
      // 지우면 계산을 멈춘다(날짜는 그대로, 사용자가 정한 날로 표시하지 않음).
      // 범위 밖이면 방식은 그대로 두고 계산만 보류 — 칸 오류가 보이고 서버도 저장을 막는다
      if (!event.value) return next.mode === 'calc' ? { ...next, mode: 'auto' } : next;
      return next;
    }
  }
}

/** 칩 표시: 날짜 값이 기준. 사용자가 직접 선택을 열었으면 직접 선택 */
export function dueChoice(state: Pick<DueState, 'firstDue' | 'customOpen' | 'days'>): DueChoice {
  if (state.customOpen) return 'custom';
  if (state.firstDue === state.days.today) return 'today';
  return state.firstDue === state.days.weekend ? 'weekend' : 'custom';
}

const MODES: readonly DueMode[] = ['auto', 'calc', 'manual'];

/**
 * 처음 상태.
 * - 처음 진입(restored=false): 첫 예정일 기본값은 오늘.
 * - 오류 뒤 복원(restored=true): 사용자가 보낸 날짜를 그대로(빈 값도). 방식 값이 없거나 알 수 없으면 ‘직접 지정’으로 본다 —
 *   다시 계산해 몰래 날짜를 바꾸지 않는 쪽(11-2C-2A).
 */
export function initialDue(
  values: { firstDue: string; cycle: string; lastDone: string; dueMode?: string; dueCustom?: string; dueTouched?: string },
  days: DueDays,
  restored = false,
): DueState {
  if (restored) {
    const mode = MODES.find((m) => m === values.dueMode) ?? 'manual';
    const onChip = values.firstDue === days.today || values.firstDue === days.weekend;
    // 건드림 값이 없으면 건드린 것으로 본다(몰래 옮기지 않는 쪽)
    const touched = values.dueTouched !== '0';
    return { firstDue: values.firstDue, cycle: values.cycle, lastDone: values.lastDone, mode, customOpen: values.dueCustom === '1' || !onChip, days, touched };
  }
  const firstDue = values.firstDue || days.today;
  return {
    firstDue,
    cycle: values.cycle,
    lastDone: values.lastDone,
    mode: 'auto',
    customOpen: firstDue !== days.today && firstDue !== days.weekend,
    days,
    touched: false,
  };
}

/** 오늘과 연도가 다르면 연도까지 */
export function dayText(date: ISODate, today: ISODate): string {
  return date.slice(0, 4) === today.slice(0, 4) ? monthDay(date) : fullDate(date);
}

/** 펼친 계산 칸 안내: ‘11월 25일 + 7일 → 12월 2일 시작’. 계산이 적용된 상태가 아니면 null(성공처럼 보이지 않게) */
export function calcHint(state: DueState): string | null {
  if (state.mode !== 'calc') return null;
  const { today } = state.days;
  const result = calcFirstDue(state.lastDone, state.cycle, today);
  if (!result || result !== state.firstDue) return null;
  return `${dayText(state.lastDone, today)} + ${Number(state.cycle)}일 → ${dayText(result, today)} 시작`;
}

/** 확정 요약에 붙이는 방식 표시: 계산 적용 중 / 사용자가 정한 날. 처음 기본값(auto)에는 붙이지 않는다 */
export function modeLabel(state: DueState): string | null {
  if (state.mode === 'calc') return calcHint(state) ? '마지막 청소일 기준' : null;
  return state.mode === 'manual' ? '직접 지정' : null;
}

/** 계산 방식인데 마지막 청소일이 범위 밖이라 계산을 보류한 상태(이전 계산일을 확정처럼 보이지 않게) */
export function calcPending(state: DueState): boolean {
  return state.mode === 'calc' && Boolean(state.lastDone) && lastDoneProblem(state.lastDone, state.days.today) !== null;
}

/** 지난 날짜로 저장할 때 미리 알리는 밀린 일수(오늘 이후면 0) */
export function overdueDays(state: DueState): number {
  if (firstDueProblem(state.firstDue, state.days.today)) return 0;
  return Math.max(0, diffDays(state.firstDue, state.days.today));
}

/** 화면에서 바로 보여 줄 날짜 문제(제출 전). 빈 첫 예정일은 제출할 때만 알린다 */
export function liveProblems(state: DueState): { firstDue: string | null; lastDone: string | null } {
  const { today } = state.days;
  return {
    firstDue: state.firstDue ? firstDueProblem(state.firstDue, today) : null,
    lastDone: lastDoneProblem(state.lastDone, today),
  };
}

