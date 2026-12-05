import { describe, expect, it } from 'vitest';
import { applyValuesFrom, fieldErrors, parseApply } from './apply';
import { calcHint, calcPending, daysFor, dueChoice, dueReducer, initialDue, liveProblems, modeLabel, nextToday, overdueDays, type DueEvent, type DueState } from './due-plan';

// 기획서 기준일: 2026-12-02(수), 이번 주말 2026-12-05(토)
const TODAY = '2026-12-02';
const days = daysFor(TODAY);
const fresh = () => initialDue({ firstDue: '', cycle: '', lastDone: '' }, days);
const run = (events: DueEvent[], start: DueState = fresh()) => events.reduce(dueReducer, start);
const view = (s: DueState) => ({ 칩: dueChoice(s), 제출값: s.firstDue, 주기: s.cycle });

/** 폼이 서버로 보내는 값 → 서버가 오류와 함께 돌려준 값 → 다시 그린 폼(실제 왕복과 같은 경로) */
function roundTrip(s: DueState): DueState {
  const form = new FormData();
  form.set('firstDue', s.firstDue);
  form.set('cycle', s.cycle);
  form.set('lastDone', s.lastDone);
  form.set('dueMode', s.mode);
  form.set('dueCustom', s.customOpen ? '1' : '');
  form.set('dueTouched', s.touched ? '1' : '0');
  return initialDue(applyValuesFrom(form), days, true);
}

describe('U04 첫 예정일 결정 (11-2C 입력 순서)', () => {
  it('① 14일 → 마지막 청소일 11/25 → 7일: 다시 계산해 오늘 12/2', () => {
    const s = run([{ type: 'cycle', value: '14' }, { type: 'lastDone', value: '2026-11-25' }, { type: 'cycle', value: '7' }]);
    expect(view(s)).toEqual({ 칩: 'today', 제출값: '2026-12-02', 주기: '7' });
    expect(calcHint(s)).toBe('11월 25일 + 7일 → 12월 2일 시작');
    expect(modeLabel(s)).toBe('마지막 청소일 기준');
  });

  it('② 빈 주기에서 11/25 → 14일: 주기가 생기는 시점에 계산해 12/9', () => {
    const mid = run([{ type: 'lastDone', value: '2026-11-25' }]);
    expect(mid.firstDue).toBe(TODAY);
    expect(calcHint(mid)).toBeNull();
    expect(modeLabel(mid)).toBeNull();
    expect(view(dueReducer(mid, { type: 'cycle', value: '14' }))).toEqual({ 칩: 'custom', 제출값: '2026-12-09', 주기: '14' });
  });

  it('③ 이번 주말 → 7일 → 11/25: 칩·제출값 모두 오늘 12/2', () => {
    const s = run([{ type: 'weekend' }, { type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }]);
    expect(view(s)).toEqual({ 칩: 'today', 제출값: '2026-12-02', 주기: '7' });
  });

  it('④ 14일 → 11/25 → 직접 12/12 → 7일: 수동 지정이 우선', () => {
    const s = run([{ type: 'cycle', value: '14' }, { type: 'lastDone', value: '2026-11-25' }, { type: 'custom' }, { type: 'customDate', value: '2026-12-12' }, { type: 'cycle', value: '7' }]);
    expect(view(s)).toEqual({ 칩: 'custom', 제출값: '2026-12-12', 주기: '7' });
    expect(modeLabel(s)).toBe('직접 지정');
  });
});

describe('오류 뒤 복원 (11-2C 날짜 저장)', () => {
  it('수동 지정 후 오류: 7일 → 11/25 → 주말 12/5 → 주기 지움 → 오류 → 14일 = 12/5 유지', () => {
    const before = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }, { type: 'weekend' }, { type: 'cycle', value: '' }]);
    const back = roundTrip(before);
    expect(back.mode).toBe('manual');
    const s = dueReducer(back, { type: 'cycle', value: '14' });
    expect(view(s)).toEqual({ 칩: 'weekend', 제출값: '2026-12-05', 주기: '14' });
  });

  it('직접 날짜를 지우고 제출: 입력란이 열린 채 비어 있고 오늘로 채우지 않는다 → 서버는 첫 날짜 오류', () => {
    const before = run([{ type: 'cycle', value: '7' }, { type: 'custom' }, { type: 'customDate', value: '' }]);
    const back = roundTrip(before);
    expect(back.firstDue).toBe('');
    expect(back.customOpen).toBe(true);
    expect(dueChoice(back)).toBe('custom');
    const form = new FormData();
    form.set('firstDue', '');
    form.set('cycle', '7');
    form.set('lastDone', '');
    const parsed = parseApply({ id: 'x', areas: [] } as never, [], applyValuesFrom(form), TODAY);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.firstDue).toBe('첫 예정일을 골라 주세요.');
    // 고치면 정상
    expect(dueReducer(back, { type: 'customDate', value: '2026-12-10' }).firstDue).toBe('2026-12-10');
  });

  it('같은 날짜, 다른 의도: 11/25 + 7일 = 오늘. 계산 유지 쪽만 14일에 12/9, 고정한 쪽은 12/2', () => {
    const calc = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }]);
    const pinned = dueReducer(calc, { type: 'pin' });
    expect(calc.firstDue).toBe(TODAY);
    expect(pinned.firstDue).toBe(TODAY);
    const a = dueReducer(roundTrip({ ...calc, cycle: '' }), { type: 'cycle', value: '14' });
    const b = dueReducer(roundTrip({ ...pinned, cycle: '' }), { type: 'cycle', value: '14' });
    expect(a.firstDue).toBe('2026-12-09');
    expect(b.firstDue).toBe('2026-12-02');
    expect(modeLabel(b)).toBe('직접 지정');
  });

  it('처음 진입(방식 값 없음)은 오늘 기본값, 방식 표시 없음', () => {
    const s = fresh();
    expect(view(s)).toEqual({ 칩: 'today', 제출값: TODAY, 주기: '' });
    expect(modeLabel(s)).toBeNull();
  });
});

describe('과거 날짜·경계 (오늘−365 ~ 오늘, 첫 예정일 ±365)', () => {
  it('마지막 청소일: 365일 전 허용, 366일 전·내일은 해당 칸 오류(계산하지 않음)', () => {
    const ok = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2025-12-02' }]);
    expect(ok.mode).toBe('calc');
    expect(ok.firstDue).toBe('2025-12-09');
    expect(calcHint(ok)).toBe('2025년 12월 2일 + 7일 → 2025년 12월 9일 시작');
    expect(overdueDays(ok)).toBe(358);

    const old = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2025-12-01' }]);
    expect(old.firstDue).toBe(TODAY);
    expect(calcHint(old)).toBeNull();
    expect(liveProblems(old).lastDone).toBe('마지막 청소일은 2025년 12월 2일부터 고를 수 있어요.');

    // 계산 뒤 범위 밖으로 바꾸면 계산 보류: 방식 표시·계산 안내 없음, 칸 오류만
    const after = dueReducer(ok, { type: 'lastDone', value: '2025-12-01' });
    expect(calcHint(after)).toBeNull();
    expect(modeLabel(after)).toBeNull();
    expect(dueReducer(after, { type: 'lastDone', value: '2026-11-25' }).firstDue).toBe(TODAY);
    // 지우면 기본 상태(사용자가 정한 날로 표시하지 않음)
    expect(modeLabel(dueReducer(ok, { type: 'lastDone', value: '' }))).toBeNull();

    const tomorrow = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-12-03' }]);
    expect(liveProblems(tomorrow).lastDone).toBe('마지막 청소일은 오늘(2026년 12월 2일)까지 고를 수 있어요.');
  });

  it('11/21 + 7일 = 11/28: 4일 밀림 안내, ‘오늘부터 시작’으로 바꿀 수 있다', () => {
    const s = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-21' }]);
    expect(s.firstDue).toBe('2026-11-28');
    expect(overdueDays(s)).toBe(4);
    const today = dueReducer(s, { type: 'today' });
    expect(view(today)).toEqual({ 칩: 'today', 제출값: TODAY, 주기: '7' });
    expect(overdueDays(today)).toBe(0);
  });

  it('첫 예정일 ±365 경계: 화면 안내와 서버 판정이 같다', () => {
    const at = (v: string) => liveProblems({ ...fresh(), firstDue: v }).firstDue;
    expect(at('2025-12-02')).toBeNull();
    expect(at('2027-12-02')).toBeNull();
    const msg = '첫 예정일은 2025년 12월 2일부터 2027년 12월 2일까지 고를 수 있어요.';
    expect(at('2025-12-01')).toBe(msg);
    expect(at('2027-12-03')).toBe(msg);
    const form = new FormData();
    form.set('firstDue', '2027-12-03');
    form.set('cycle', '7');
    form.set('lastDone', '2025-12-01');
    const parsed = parseApply({ id: 'x', areas: [] } as never, [], applyValuesFrom(form), TODAY);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.errors.firstDue).toBe(msg);
      expect(parsed.errors.lastDone).toBe('마지막 청소일은 2025년 12월 2일부터 고를 수 있어요.');
    }
  });
});

describe('자정에 열린 폼 (고정 시각)', () => {
  it('23:59에 연 폼(12/2)에서 00:01: 기준만 12/3으로, 이미 정한 주말 12/5는 그대로', () => {
    const s = dueReducer(run([{ type: 'weekend' }]), { type: 'rollover', days: daysFor(nextToday(TODAY, '2026-12-03').today), moveDefault: true });
    expect(s.firstDue).toBe('2026-12-05');
    expect(dueChoice(s)).toBe('weekend');
  });

  it('건드리지 않은 처음 기본값만 새 오늘로 옮긴다(주기만 바꾼 경우 포함)', () => {
    const s = dueReducer(run([{ type: 'cycle', value: '7' }]), { type: 'rollover', days: daysFor('2026-12-03'), moveDefault: true });
    expect(view(s)).toEqual({ 칩: 'today', 제출값: '2026-12-03', 주기: '7' });
    expect(overdueDays(s)).toBe(0);
  });

  it('직접·계산·고정·‘오늘’을 누른 날짜와 구매 확인 중에는 옮기지 않는다', () => {
    const roll = (st: DueState, moveDefault = true) => dueReducer(st, { type: 'rollover', days: daysFor('2026-12-03'), moveDefault });
    expect(roll(run([{ type: 'today' }])).firstDue).toBe(TODAY); // 오늘을 직접 누름
    expect(roll(run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }])).firstDue).toBe(TODAY); // 계산 = 12/2
    expect(roll(run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }, { type: 'pin' }])).firstDue).toBe(TODAY); // 고정
    // 계산 중 마지막 청소일을 지워 auto가 되어도 건드린 것
    const cleared = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }, { type: 'lastDone', value: '' }]);
    expect(cleared.mode).toBe('auto');
    expect(roll(cleared).firstDue).toBe(TODAY);
    // 구매 확인 중
    expect(roll(fresh(), false).firstDue).toBe(TODAY);
    // 오류 복원(건드림 값 없음)은 건드린 것으로 본다
    expect(roll(initialDue({ firstDue: TODAY, cycle: '', lastDone: '', dueMode: 'auto' }, days, true)).firstDue).toBe(TODAY);
    // 오류 복원이어도 건드리지 않았다고 보냈으면 옮긴다
    expect(roll(initialDue({ firstDue: TODAY, cycle: '', lastDone: '', dueMode: 'auto', dueTouched: '0' }, days, true)).firstDue).toBe('2026-12-03');
  });

  it('날짜가 바뀐 뒤 ‘오늘’을 새로 누르면 새 날짜(12/3)로, 칩 이름과 제출값이 같다', () => {
    const s = dueReducer(fresh(), { type: 'today', days: daysFor('2026-12-03') });
    expect(s.days.today).toBe('2026-12-03');
    expect(view(s)).toEqual({ 칩: 'today', 제출값: '2026-12-03', 주기: '' });
  });

  it('이틀 경과·금→토·일→월에서도 칩 기준과 제출값이 같다', () => {
    expect(nextToday(TODAY, '2026-12-04')).toEqual({ today: '2026-12-04', skew: false });
    // 금(12/4) → 토(12/5): 오늘 = 이번 주말 = 12/5 (주말 칩은 숨고 오늘 칩 하나)
    const sat = dueReducer(initialDue({ firstDue: '', cycle: '7', lastDone: '' }, daysFor('2026-12-04')), { type: 'today', days: daysFor('2026-12-05') });
    expect(sat.days).toEqual({ today: '2026-12-05', weekend: '2026-12-05' });
    expect(view(sat)).toEqual({ 칩: 'today', 제출값: '2026-12-05', 주기: '7' });
    // 일(12/6) → 월(12/7): 이번 주말은 다음 토요일 12/12
    const mon = dueReducer(initialDue({ firstDue: '', cycle: '7', lastDone: '' }, daysFor('2026-12-06')), { type: 'weekend', days: daysFor('2026-12-07') });
    expect(view(mon)).toEqual({ 칩: 'weekend', 제출값: '2026-12-12', 주기: '7' });
  });

  it('기기 날짜가 한국 날짜보다 이전이면 기준을 바꾸지 않고 재확인(skew)', () => {
    expect(nextToday(TODAY, '2026-12-01')).toEqual({ today: TODAY, skew: true });
    expect(nextToday(TODAY, TODAY)).toEqual({ today: TODAY, skew: false });
    expect(nextToday(TODAY, 'bad')).toEqual({ today: TODAY, skew: false });
  });
});

describe('11-2C-2A 복원·계산 보류·확인 전 검사', () => {
  it('방식 값이 없거나 알 수 없어도 오류 복원이면 지운 날짜를 오늘로 채우지 않는다', () => {
    for (const dueMode of [undefined, '', '???']) {
      const s = initialDue({ firstDue: '', cycle: '7', lastDone: '', dueMode }, days, true);
      expect(s.firstDue).toBe('');
      expect(s.customOpen).toBe(true);
      expect(s.mode).toBe('manual');
    }
    // 처음 진입은 오늘
    expect(initialDue({ firstDue: '', cycle: '', lastDone: '' }, days).firstDue).toBe(TODAY);
  });

  it('방식 값 없이 복원된 수동 12/5는 14일 입력에도 12/5', () => {
    const s = dueReducer(initialDue({ firstDue: '2026-12-05', cycle: '', lastDone: '2026-11-25' }, days, true), { type: 'cycle', value: '14' });
    expect(s.firstDue).toBe('2026-12-05');
  });

  it('계산 중 마지막 청소일이 범위 밖이면 계산 보류(확정처럼 보이지 않게)', () => {
    const ok = run([{ type: 'cycle', value: '7' }, { type: 'lastDone', value: '2026-11-25' }]);
    expect(calcPending(ok)).toBe(false);
    const bad = dueReducer(ok, { type: 'lastDone', value: '2026-12-09' });
    expect(calcPending(bad)).toBe(true);
    expect(modeLabel(bad)).toBeNull();
  });

  it('확인 전 검사(fieldErrors)는 서버(parseApply)와 같은 판정', () => {
    const values = { firstDue: '2026-12-05', cycle: '', lastDone: '2025-11-01' };
    const form = new FormData();
    Object.entries(values).forEach(([k, v]) => form.set(k, v));
    const parsed = parseApply({ id: 'x', areas: [] } as never, [], applyValuesFrom(form), TODAY);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(fieldErrors(values, TODAY)).toEqual(parsed.errors);
    expect(fieldErrors({ firstDue: '2026-12-05', cycle: '14', lastDone: '' }, TODAY)).toEqual({});
  });
});
