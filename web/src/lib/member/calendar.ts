import { addDays, diffDays, weekdayKo, type ISODate } from '../date';

/**
 * 11-2F-1 내 일정 달력의 규칙(순수). 화면은 이 상태 하나로 주간·월간·선택을 그린다.
 * 날짜를 고르는 것은 목록 필터일 뿐이라 예정일이나 대표 순서를 바꾸지 않는다.
 */
export type CalendarView = 'week' | 'month';

export interface CalendarState {
  view: CalendarView;
  /** 키보드 위치이자 주간에서 보는 주의 기준. 항상 보이는 칸 안에 있다 */
  anchor: ISODate;
  /** 달력에 깔린 달의 1일. 앞뒤 달 날짜를 골라도 그대로라 고른 칸이 자리를 옮기지 않는다 */
  month: ISODate;
  selected: ISODate | null;
  /** 예상 일정 보기(11-2F-2). 처음에는 꺼짐 */
  forecast: boolean;
}

export type CalendarAction =
  | { type: 'view'; view: CalendarView }
  /** 같은 날을 다시 고르면 해제 */
  | { type: 'pick'; date: ISODate }
  /** 그날이 든 달로 옮겨 고른다(이미 골랐어도 해제하지 않는다) */
  | { type: 'show'; date: ISODate }
  | { type: 'clear' }
  | { type: 'forecast' }
  /** 키보드로 하루·한 주 이동 */
  | { type: 'focus'; date: ISODate }
  | { type: 'move'; step: -1 | 1; today: ISODate }
  | { type: 'today'; today: ISODate };

/** 그 날이 든 주의 월요일 */
export function mondayOf(date: ISODate): ISODate {
  return addDays(date, -'월화수목금토일'.indexOf(weekdayKo(date)));
}

const firstOfMonth = (date: ISODate): ISODate => `${date.slice(0, 7)}-01`;
/** 다음 달 1일: 1일에서 31일 뒤는 언제나 다음 달이다 */
const firstOfNextMonth = (first: ISODate): ISODate => firstOfMonth(addDays(first, 31));

export const initialCalendar = (today: ISODate): CalendarState => ({ view: 'week', anchor: today, month: firstOfMonth(today), selected: null, forecast: false });

export interface Range {
  from: ISODate;
  to: ISODate;
}

const holds = ({ from, to }: Range, date: ISODate) => from <= date && date <= to;

/** 달력에 깔린 칸 전체: 그 달이 든 주들(앞뒤 달 날짜 포함) */
export function gridOf(month: ISODate): Range {
  return { from: mondayOf(month), to: addDays(mondayOf(addDays(firstOfNextMonth(month), -1)), 6) };
}

/** 이름에 쓰는 기간: 주간은 그 주, 월간은 그 달 */
export function periodOf({ view, anchor, month }: CalendarState): Range {
  if (view === 'month') return { from: month, to: addDays(firstOfNextMonth(month), -1) };
  return { from: mondayOf(anchor), to: addDays(mondayOf(anchor), 6) };
}

/** 4–6주. 주간도 같은 주들을 깔고 보는 주만 펼친다 */
export function weeksOf(month: ISODate): { start: ISODate; days: ISODate[] }[] {
  const { from, to } = gridOf(month);
  return Array.from({ length: (diffDays(from, to) + 1) / 7 }, (_, w) => {
    const start = addDays(from, w * 7);
    return { start, days: Array.from({ length: 7 }, (_, d) => addDays(start, d)) };
  });
}

/** 깔린 달에 이미 있는 날이면 달을 바꾸지 않는다 */
const monthFor = (date: ISODate, month: ISODate): ISODate => (holds(gridOf(month), date) ? month : firstOfMonth(date));

function moved(state: CalendarState, step: -1 | 1, today: ISODate): CalendarState {
  if (state.view === 'week') {
    const anchor = addDays(state.anchor, 7 * step);
    return { ...state, anchor, month: monthFor(anchor, state.month) };
  }
  const month = step === 1 ? firstOfNextMonth(state.month) : firstOfMonth(addDays(state.month, -1));
  // 이번 달로 돌아오면 1일이 아니라 오늘을 기준으로 — 주간으로 접었을 때 이번 주가 보인다
  return { ...state, month, anchor: month === firstOfMonth(today) ? today : month };
}

/** 안 보이게 된 선택은 푼다 */
function keepVisible(state: CalendarState): CalendarState {
  const shown = state.view === 'month' ? gridOf(state.month) : periodOf(state);
  return state.selected && !holds(shown, state.selected) ? { ...state, selected: null } : state;
}

export function reduceCalendar(state: CalendarState, action: CalendarAction): CalendarState {
  switch (action.type) {
    case 'view':
      return { ...state, view: action.view, anchor: state.selected ?? state.anchor };
    case 'pick':
      return { ...state, anchor: action.date, selected: state.selected === action.date ? null : action.date };
    case 'show':
      return { ...state, anchor: action.date, month: monthFor(action.date, state.month), selected: action.date };
    case 'clear':
      return { ...state, selected: null };
    case 'forecast':
      return { ...state, forecast: !state.forecast };
    case 'focus':
      return keepVisible({ ...state, anchor: action.date, month: monthFor(action.date, state.month) });
    case 'move':
      return keepVisible(moved(state, action.step, action.today));
    case 'today':
      return keepVisible({ ...state, anchor: action.today, month: firstOfMonth(action.today) });
  }
}

/** 달력 위 키보드: 하루·한 주, 주의 처음과 끝. 다른 키면 null */
export function keyTarget(key: string, date: ISODate): ISODate | null {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key];
  if (step) return addDays(date, step);
  if (key === 'Home') return mondayOf(date);
  return key === 'End' ? addDays(mondayOf(date), 6) : null;
}

/** 완료 기록 한 건. 달력에는 예정일이 아니라 실제 완료일(doneDate)에 놓는다 */
export interface CompletionLog {
  scheduleId: string;
  roundNo: number;
  dueDate: ISODate;
  doneDate: ISODate;
}

/** 완료 기록 한 번의 조회 결과: from 이후는 전부 읽었다. null이면 더 오래된 기록이 없다 */
export interface LogPage {
  logs: CompletionLog[];
  from: ISODate | null;
}

export type DayStatus = 'due' | 'late' | 'done' | 'forecast';

export interface DayEntry {
  scheduleId: string;
  title: string;
  status: DayStatus;
}

export const STATUS_KO: Record<DayStatus, string> = { due: '예정', late: '밀림', done: '완료', forecast: '예상' };

interface Routine {
  id: string;
  title: string;
  nextDueDate: ISODate;
  cycleDays: number;
}

/**
 * 예상 날짜(11-2F-2): 확정된 다음 예정일 + 주기 × 1, 2, 3… 가운데 range 안의 것만.
 * 밀린 청소는 언제 끝낼지 모르므로 없다. 완료하면 예정일이 바뀌어 여기서부터 다시 계산된다. 저장하지 않는다.
 */
export function forecastDates({ nextDueDate, cycleDays }: Pick<Routine, 'nextDueDate' | 'cycleDays'>, today: ISODate, range: Range): ISODate[] {
  if (nextDueDate < today || cycleDays < 1) return [];
  const first = Math.max(1, Math.ceil(diffDays(nextDueDate, range.from) / cycleDays));
  const last = Math.floor(diffDays(nextDueDate, range.to) / cycleDays);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => addDays(nextDueDate, (first + i) * cycleDays));
}

/** 예상 근거 한 줄 */
export function forecastReason({ nextDueDate, cycleDays }: Pick<Routine, 'nextDueDate' | 'cycleDays'>, date: ISODate): string {
  const [, m, d] = nextDueDate.split('-').map(Number);
  return addDays(nextDueDate, cycleDays) === date
    ? `${m}월 ${d}일에 청소하면 ${cycleDays}일 뒤예요.`
    : `${m}월 ${d}일부터 ${cycleDays === 1 ? '매일' : `${cycleDays}일마다`} 청소하면 이날이에요.`;
}

/**
 * 날짜 → 그날의 일정. 확정 일정 하나는 다음 예정일 한 곳에만, 완료는 실제 완료일마다.
 * forecast를 주면 그 기간의 예상을 더한다. 밀림·예정 → 완료 → 예상 순이라 실제 일정이 늘 앞이다.
 */
export function entriesByDay(
  cards: readonly Routine[],
  logs: readonly CompletionLog[],
  today: ISODate,
  forecast: Range | null = null,
): ReadonlyMap<ISODate, DayEntry[]> {
  const titles = new Map(cards.map((c) => [c.id, c.title]));
  const due = cards.map((c): [ISODate, DayEntry] => [
    c.nextDueDate,
    { scheduleId: c.id, title: c.title, status: c.nextDueDate < today ? 'late' : 'due' },
  ]);
  // 지금 목록에 없는 일정의 기록은 버린다(다른 탭에서 계정이 바뀐 뒤 읽은 기록이 섞이지 않게)
  const done = logs.flatMap((l): [ISODate, DayEntry][] => {
    const title = titles.get(l.scheduleId);
    return title === undefined ? [] : [[l.doneDate, { scheduleId: l.scheduleId, title, status: 'done' }]];
  });
  const days = new Map<ISODate, DayEntry[]>();
  const guessed = forecast
    ? cards.flatMap((c) => forecastDates(c, today, forecast).map((date): [ISODate, DayEntry] => [date, { scheduleId: c.id, title: c.title, status: 'forecast' }]))
    : [];
  for (const [date, entry] of [...due, ...done, ...guessed]) days.set(date, [...(days.get(date) ?? []), entry]);
  return days;
}

/** 월간 칸에 들어가는 짧은 이름: 거의 모든 이름에 붙는 끝말을 뺀다(‘배수구 심층 세척’ → ‘배수구’) */
export function shortTitle(title: string): string {
  return title.replace(/(\s+(심층|장기))?\s+(청소|관리|세척)$/, '') || title;
}

/** ‘12월 3일 목요일’. 다른 해면 연도를 붙인다 */
export function fullDate(date: ISODate, today: ISODate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${date.slice(0, 4) === today.slice(0, 4) ? '' : `${y}년 `}${m}월 ${d}일 ${weekdayKo(date)}요일`;
}

/** 낭독용 날짜 이름: ‘12월 3일 목요일, 오늘, 예정 1건, 완료 1건’ */
export function dayLabel(date: ISODate, entries: readonly DayEntry[], today: ISODate): string {
  const counts = (['late', 'due', 'done', 'forecast'] as const)
    .map((s) => [s, entries.filter((e) => e.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${STATUS_KO[s]} ${n}건`);
  return [fullDate(date, today), ...(date === today ? ['오늘'] : []), ...(counts.length ? counts : ['일정 없음'])].join(', ');
}

/** 기간 이름. 해가 바뀌는 주도 헷갈리지 않게 연도는 따로 */
export function periodLabel(state: CalendarState): { year: string; range: string } {
  const { from, to } = periodOf(state);
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  if (state.view === 'month') return { year: `${y1}년`, range: `${m1}월` };
  return { year: y1 === y2 ? `${y1}년` : `${y1}–${y2}년`, range: `${m1}.${d1} – ${m2}.${d2}` };
}

/** 고른 날 한 줄: ‘12월 12일 · 배수구 심층 세척’, ‘12월 3일 · 청소 4건 · 예상 1건’. 예상은 실제 건수에 넣지 않는다 */
export function daySummary(date: ISODate, entries: readonly DayEntry[]): string {
  const [, m, d] = date.split('-').map(Number);
  const guessed = entries.filter((e) => e.status === 'forecast').length;
  const real = entries.length - guessed;
  const [first] = entries;
  const counts = [real && `청소 ${real}건`, guessed && `예상 ${guessed}건`].filter(Boolean).join(' · ');
  const what = entries.length === 1 ? `${first.title}${first.status === 'done' || first.status === 'forecast' ? ` ${STATUS_KO[first.status]}` : ''}` : counts || '청소 없음';
  return `${m}월 ${d}일 · ${what}`;
}
