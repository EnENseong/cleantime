import { describe, expect, it } from 'vitest';
import {
  dayLabel, daySummary, forecastDates, forecastReason, entriesByDay, initialCalendar, keyTarget, periodLabel, periodOf, reduceCalendar, shortTitle, weeksOf,
  type CalendarAction, type CalendarState,
} from './calendar';
import { completeRound } from './complete';

const today = '2026-12-01';
const run = (actions: CalendarAction[], from: CalendarState = initialCalendar(today)) => actions.reduce(reduceCalendar, from);

const at = (over: Partial<CalendarState>): CalendarState => ({ ...initialCalendar(today), ...over });

describe('대표 시연 (11-2F-1)', () => {
  it('3일 선택 → 월간 → 12일 → 주간 7–13일 → 전체 일정', () => {
    const picked = run([{ type: 'pick', date: '2026-12-03' }, { type: 'view', view: 'month' }]);
    expect(picked).toEqual({ view: 'month', anchor: '2026-12-03', month: '2026-12-01', selected: '2026-12-03', forecast: false });
    const week = run([{ type: 'pick', date: '2026-12-12' }, { type: 'view', view: 'week' }], picked);
    expect(week.selected).toBe('2026-12-12');
    expect(periodOf(week)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(run([{ type: 'clear' }], week)).toMatchObject({ view: 'week', anchor: '2026-12-12', selected: null });
  });

  it('같은 날을 다시 고르면 해제된다', () => {
    expect(run([{ type: 'pick', date: '2026-12-03' }, { type: 'pick', date: '2026-12-03' }]).selected).toBeNull();
  });
});

describe('앞뒤 달 날짜 (11-2F-1B)', () => {
  it('첫 주의 11월 30일, 마지막 주의 1월 2일을 골라도 12월 달력 그대로다', () => {
    for (const date of ['2026-11-30', '2027-01-02']) {
      const s = run([{ type: 'view', view: 'month' }, { type: 'pick', date }]);
      expect(s).toMatchObject({ month: '2026-12-01', selected: date });
      // 주간으로 접었다 펴도 같은 달, 같은 선택
      const back = run([{ type: 'view', view: 'week' }, { type: 'view', view: 'month' }], s);
      expect(back).toEqual(s);
    }
  });

  it('주간에서 다음 주로 넘어가 깔린 달을 벗어나면 달이 바뀐다', () => {
    const last = at({ anchor: '2026-12-28' });
    expect(run([{ type: 'move', step: 1, today }], last)).toMatchObject({ anchor: '2027-01-04', month: '2027-01-01' });
  });

  it('보는 주는 언제나 깔린 주 안에 있다', () => {
    let s = initialCalendar(today);
    for (let i = 0; i < 80; i++) {
      s = run([{ type: 'move', step: 1, today }], s);
      expect(weeksOf(s.month).filter((w) => w.days.includes(s.anchor))).toHaveLength(1);
    }
  });
});

describe('기간 경계', () => {
  it('11월 30일이 든 주는 12월로 이어진다', () => {
    expect(periodOf(initialCalendar(today))).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    const weeks = weeksOf('2026-12-01');
    expect(weeks).toHaveLength(5);
    expect(weeks[0].days.slice(0, 2)).toEqual(['2026-11-30', '2026-12-01']);
    expect(weeks[4].days.at(-1)).toBe('2027-01-03');
  });

  it('12월 → 1월, 1월 → 12월', () => {
    const jan = run([{ type: 'view', view: 'month' }, { type: 'move', step: 1, today }]);
    expect(jan.anchor).toBe('2027-01-01');
    expect(periodLabel(jan)).toEqual({ year: '2027년', range: '1월' });
    // 이번 달로 돌아오면 오늘이 기준
    expect(run([{ type: 'move', step: -1, today }], jan).anchor).toBe(today);
    expect(periodLabel(at({ anchor: '2026-12-31' }))).toEqual({ year: '2026–2027년', range: '12.28 – 1.3' });
  });

  it('윤년 2월은 29일. 4주·5주·6주 달력', () => {
    expect(periodOf(at({ view: 'month', month: '2028-02-01' })).to).toBe('2028-02-29');
    expect(periodOf(at({ view: 'month', month: '2027-02-01' })).to).toBe('2027-02-28');
    expect(['2027-02-01', '2026-12-01', '2026-08-01'].map((m) => weeksOf(m).length)).toEqual([4, 5, 6]);
  });

  it('31일에서 다음 달로 가도 달을 건너뛰지 않는다', () => {
    const s = at({ view: 'month', anchor: '2027-01-31', month: '2027-01-01', selected: '2027-01-13' });
    expect(run([{ type: 'move', step: 1, today }], s)).toEqual({ view: 'month', anchor: '2027-02-01', month: '2027-02-01', selected: null, forecast: false });
  });

  it('보이지 않게 된 선택만 푼다', () => {
    const s = at({ view: 'month', anchor: '2026-12-03', selected: '2026-12-03' });
    expect(run([{ type: 'focus', date: '2026-12-10' }], s).selected).toBe('2026-12-03');
    expect(run([{ type: 'focus', date: '2027-01-04' }], s)).toMatchObject({ selected: null, month: '2027-01-01' });
    expect(run([{ type: 'today', today }], s).selected).toBe('2026-12-03');
  });

  it('키보드: 하루·한 주, 주의 처음과 끝, 일요일과 월요일', () => {
    expect(keyTarget('ArrowRight', '2026-12-31')).toBe('2027-01-01');
    expect(keyTarget('ArrowUp', '2026-12-01')).toBe('2026-11-24');
    expect(keyTarget('Home', '2026-12-06')).toBe('2026-11-30');
    expect(keyTarget('End', '2026-12-07')).toBe('2026-12-13');
    expect(keyTarget('Enter', today)).toBeNull();
  });
});

describe('날짜별 일정', () => {
  const cards = [
    { id: 'a', title: '화장실 구석 청소', nextDueDate: '2026-12-03', cycleDays: 14 },
    { id: 'b', title: '배수구 심층 세척', nextDueDate: '2026-11-28', cycleDays: 7 },
    { id: 'c', title: '통돌이', nextDueDate: today, cycleDays: 60 },
  ];
  const logs = [
    { scheduleId: 'b', roundNo: 1, dueDate: '2026-11-30', doneDate: '2026-12-03' },
    { scheduleId: 'a', roundNo: 1, dueDate: '2026-11-05', doneDate: '2026-11-05' },
    { scheduleId: 'a', roundNo: 2, dueDate: '2026-11-19', doneDate: '2026-11-20' },
  ];
  const days = entriesByDay(cards, logs, today);

  it('완료는 예정일이 아닌 실제 완료일에, 한 루틴을 여러 번 해도 모두', () => {
    expect(days.get('2026-12-03')).toEqual([
      { scheduleId: 'a', title: '화장실 구석 청소', status: 'due' },
      { scheduleId: 'b', title: '배수구 심층 세척', status: 'done' },
    ]);
    expect(days.has('2026-11-30')).toBe(false);
    expect(days.has('2026-11-19')).toBe(false);
    expect([...days.values()].flat().filter((e) => e.status === 'done')).toHaveLength(logs.length);
  });

  it('지금 목록에 없는 일정(다른 계정 등)의 기록은 쓰지 않는다', () => {
    expect(entriesByDay(cards, [{ scheduleId: 'other', roundNo: 1, dueDate: today, doneDate: '2026-11-01' }], today).has('2026-11-01')).toBe(false);
  });

  it('오늘은 예정, 지난 날은 밀림', () => {
    expect(days.get(today)?.[0].status).toBe('due');
    expect(days.get('2026-11-28')?.[0].status).toBe('late');
  });

  it('낭독 이름은 건수를 상태별로 읽는다', () => {
    expect(dayLabel('2026-12-03', days.get('2026-12-03')!, today)).toBe('12월 3일 목요일, 예정 1건, 완료 1건');
    expect(dayLabel(today, [], today)).toBe('12월 1일 화요일, 오늘, 일정 없음');
    expect(dayLabel('2027-02-26', [], today)).toBe('2027년 2월 26일 금요일, 일정 없음');
  });

  it('월간 칸의 짧은 이름', () => {
    expect(shortTitle('화장실 구석 청소')).toBe('화장실 구석');
    expect(shortTitle('이불·베개 장기 관리')).toBe('이불·베개');
    expect(shortTitle('청소')).toBe('청소');
  });

  it('고른 날 한 줄 요약', () => {
    expect(daySummary('2026-12-03', days.get('2026-12-03')!)).toBe('12월 3일 · 청소 2건');
    expect(daySummary(today, days.get(today)!)).toBe('12월 1일 · 통돌이');
    expect(daySummary('2026-11-05', days.get('2026-11-05')!)).toBe('11월 5일 · 화장실 구석 청소 완료');
    expect(daySummary('2026-12-04', [])).toBe('12월 4일 · 청소 없음');
  });
});

describe('예상 일정 (11-2F-2)', () => {
  const december = { from: '2026-11-30', to: '2027-01-03' };
  const at = (nextDueDate: string, cycleDays: number) => ({ nextDueDate, cycleDays });

  it('대표 시연: 12월 3일 예정, 14일 주기 → 17일과 31일', () => {
    expect(forecastDates(at('2026-12-03', 14), today, december)).toEqual(['2026-12-17', '2026-12-31']);
  });

  it('3일 예정을 5일에 완료하면 다음 예정일 19일, 예상은 1월 2일로 바뀐다', () => {
    const done = completeRound({ roundNo: 3, nextDueDate: '2026-12-03', lastDoneDate: '2026-11-19', cycleDays: 14 }, [], 3, '2026-12-05');
    const next = done.status === 'completed' ? done.next : null;
    expect(next?.nextDueDate).toBe('2026-12-19');
    expect(forecastDates(next!, '2026-12-05', december)).toEqual(['2027-01-02']);
  });

  it('1·7·14·30·365일 주기', () => {
    expect(forecastDates(at('2026-12-03', 1), today, december)).toHaveLength(31);
    expect(forecastDates(at('2026-12-03', 7), today, december)).toEqual(['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
    expect(forecastDates(at('2026-12-03', 30), today, december)).toEqual(['2027-01-02']);
    expect(forecastDates(at('2026-12-03', 365), today, december)).toEqual([]);
    expect(forecastDates(at('2026-12-03', 365), today, { from: '2027-11-29', to: '2028-01-02' })).toEqual(['2027-12-03']);
  });

  it('월말·연말·윤년을 날짜 수로 센다', () => {
    expect(forecastDates(at('2027-01-31', 30), today, { from: '2027-03-01', to: '2027-04-04' })).toEqual(['2027-03-02', '2027-04-01']);
    expect(forecastDates(at('2028-02-15', 14), '2028-02-01', { from: '2028-01-31', to: '2028-03-05' })).toEqual(['2028-02-29']);
    expect(forecastDates(at('2028-02-29', 365), '2028-02-01', { from: '2029-02-01', to: '2029-03-04' })).toEqual(['2029-02-28']);
  });

  it('밀린 청소는 없고, 오늘 예정인 청소는 있다', () => {
    expect(forecastDates(at('2026-11-30', 7), today, december)).toEqual([]);
    expect(forecastDates(at(today, 30), today, december)).toEqual(['2026-12-31']);
  });

  it('지난 기간이나 먼 미래도 그 기간의 날짜만', () => {
    expect(forecastDates(at('2026-12-03', 14), today, { from: '2026-10-26', to: '2026-11-29' })).toEqual([]);
    expect(forecastDates(at('2026-12-03', 1), today, { from: '2036-01-01', to: '2036-01-07' })).toHaveLength(7);
  });

  const cards = [
    { id: 'a', title: '화장실 구석 청소', ...at('2026-12-03', 14) },
    { id: 'b', title: '배수구 심층 세척', ...at('2026-12-17', 30) },
  ];

  it('겹치면 실제 일정이 앞이고, 건수를 따로 읽는다', () => {
    const entries = entriesByDay(cards, [], today, december).get('2026-12-17')!;
    expect(entries.map((e) => e.status)).toEqual(['due', 'forecast']);
    expect(dayLabel('2026-12-17', entries, today)).toBe('12월 17일 목요일, 예정 1건, 예상 1건');
    expect(daySummary('2026-12-17', entries)).toBe('12월 17일 · 청소 1건 · 예상 1건');
  });

  it('끄면 실제 일정과 기록은 그대로, 예상만 사라진다', () => {
    const on = entriesByDay(cards, [], today, december);
    const real = [...on].map(([d, list]) => [d, list.filter((e) => e.status !== 'forecast')] as const).filter(([, list]) => list.length);
    expect(new Map(real)).toEqual(entriesByDay(cards, [], today));
  });

  it('예상 근거', () => {
    expect(forecastReason(cards[0], '2026-12-17')).toBe('12월 3일에 청소하면 14일 뒤예요.');
    expect(forecastReason(cards[0], '2026-12-31')).toBe('12월 3일부터 14일마다 청소하면 이날이에요.');
    expect(daySummary('2026-12-31', entriesByDay(cards, [], today, december).get('2026-12-31')!)).toBe('12월 31일 · 화장실 구석 청소 예상');
  });

  it('토글은 보기 전환·날짜 선택과 서로 영향을 주지 않는다', () => {
    const s = run([{ type: 'forecast' }, { type: 'view', view: 'month' }, { type: 'pick', date: '2026-12-17' }, { type: 'view', view: 'week' }]);
    expect(s).toMatchObject({ forecast: true, selected: '2026-12-17' });
    expect(periodOf(s)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(run([{ type: 'forecast' }], s)).toEqual({ ...s, forecast: false });
  });
});

describe('옮긴 날 보기(11-2G)', () => {
  it('그날이 든 달로 옮겨 고르고, 이미 골랐어도 해제하지 않는다', () => {
    const shown = reduceCalendar(initialCalendar('2026-12-04'), { type: 'show', date: '2027-02-10' });
    expect(shown).toMatchObject({ anchor: '2027-02-10', month: '2027-02-01', selected: '2027-02-10' });
    expect(reduceCalendar(shown, { type: 'show', date: '2027-02-10' })).toEqual(shown);
  });
});
