import { describe, expect, it } from 'vitest';
import { addDays } from '@/lib/date';
import { SCENARIO_KEYS, SCENARIOS, buildSchedules } from '@/data/scenarios';
import { checksOf, initialState, scheduleReducer, type ScheduleState } from './schedule-reducer';
import { resolveToday } from '@/lib/clock';
import { completionOn } from '@/lib/schedule';

const TODAY = '2026-11-26';
const start = (): ScheduleState => initialState('base', TODAY);
const find = (state: ScheduleState, id: string) => state.schedules.find((s) => s.id === id)!;

describe('예시 데이터', () => {
  it('완료 기록이 있는 일정은 예정일 = 마지막 완료일 + 주기여야 한다', () => {
    for (const key of SCENARIO_KEYS) {
      for (const s of buildSchedules(key)) {
        if (s.lastDoneDate) expect(s.dueDate, `${key}/${s.id}`).toBe(addDays(s.lastDoneDate, s.cycleDays));
        expect(s.logs[0]?.doneDate ?? null, `${key}/${s.id}`).toBe(s.lastDoneDate);
      }
    }
  });

  it('긴 제목 시나리오는 이름만 바꿔야 한다', () => {
    expect(SCENARIOS.long.seeds).toHaveLength(5);
    expect(buildSchedules('long').find((s) => s.id === 'drum')?.name).toContain('세제 투입구');
    expect(buildSchedules('empty')).toEqual([]);
  });
});

describe('일정 상태 저장소', () => {
  it('체크를 켜고 꺼야 한다', () => {
    const on = scheduleReducer(start(), { type: 'toggleCheck', scheduleId: 'drum', kind: 'supplies', index: 2 });
    expect(checksOf(on, 'drum').supplies).toEqual([2]);
    const off = scheduleReducer(on, { type: 'toggleCheck', scheduleId: 'drum', kind: 'supplies', index: 2 });
    expect(checksOf(off, 'drum').supplies).toEqual([]);
  });

  it('완료하면 일정 갱신·체크 초기화·완료 피드백이 함께 일어나야 한다', () => {
    const checked = scheduleReducer(start(), { type: 'toggleCheck', scheduleId: 'bedding', kind: 'steps', index: 0 });
    const done = scheduleReducer(checked, { type: 'complete', scheduleId: 'bedding', roundDueDate: '2026-12-03' });
    expect(find(done, 'bedding').dueDate).toBe('2027-02-24');
    expect(checksOf(done, 'bedding')).toEqual({ supplies: [], steps: [] });
    expect(done.notice).toMatchObject({ scheduleId: 'bedding', nextDueDate: '2027-02-24', log: { dueDate: '2026-12-03', doneDate: TODAY } });
  });

  it('두 번 연속 완료 요청해도 기록은 1건만 늘어야 한다', () => {
    const action = { type: 'complete', scheduleId: 'drum', roundDueDate: TODAY } as const;
    const once = scheduleReducer(start(), action);
    const twice = scheduleReducer(once, action);
    expect(find(twice, 'drum').logs).toHaveLength(3);
    expect(twice).toBe(once);
  });

  it('없는 일정 완료 요청은 무시해야 한다', () => {
    const state = start();
    expect(scheduleReducer(state, { type: 'complete', scheduleId: 'nope', roundDueDate: TODAY })).toBe(state);
  });

  it('다른 일정을 열면 완료 피드백을 내리고 같은 일정이면 유지해야 한다', () => {
    const done = scheduleReducer(start(), { type: 'complete', scheduleId: 'drum', roundDueDate: TODAY });
    expect(scheduleReducer(done, { type: 'viewed', scheduleId: 'drum' }).notice).not.toBeNull();
    const other = scheduleReducer(done, { type: 'viewed', scheduleId: 'fan' });
    expect(other.notice).toBeNull();
    expect(other.lastViewedId).toBe('fan');
  });

  it('일부 체크 후 완료 → 다른 일정 열기 → 다시 열기에도 완료 결과가 유지되고 기록은 1건만 늘어야 한다', () => {
    const checked = scheduleReducer(start(), { type: 'toggleCheck', scheduleId: 'drum', kind: 'supplies', index: 0 });
    const done = scheduleReducer(checked, { type: 'complete', scheduleId: 'drum', roundDueDate: TODAY });
    const away = scheduleReducer(done, { type: 'viewed', scheduleId: 'fan' });
    const back = scheduleReducer(away, { type: 'viewed', scheduleId: 'drum' });
    expect(back.notice).toBeNull(); // 일시적인 알림은 사라져도
    expect(completionOn(find(back, 'drum'), TODAY)).toMatchObject({ timing: { kind: 'onTime' }, nextDueDate: '2026-12-26' });
    expect(find(back, 'drum').logs).toHaveLength(3); // 기존 2건 + 1건
    expect(checksOf(back, 'drum')).toEqual({ supplies: [], steps: [] }); // 다음 회차는 빈 상태
  });

  it('펼침 상태를 저장하고 시나리오를 바꾸면 처음 상태로 돌아가야 한다', () => {
    const expanded = scheduleReducer(start(), { type: 'setOverdueExpanded', expanded: true });
    expect(expanded.overdueExpanded).toBe(true);
    const reset = scheduleReducer(expanded, { type: 'loadScenario', scenario: 'empty' });
    expect(reset).toMatchObject({ scenario: 'empty', schedules: [], overdueExpanded: false, notice: null });
  });
});

describe('기준일 결정', () => {
  it('환경 변수가 없거나 잘못되면 시연 기준일을 써야 한다', () => {
    expect(resolveToday(undefined)).toBe(TODAY);
    expect(resolveToday('2026-13-01')).toBe(TODAY);
    expect(resolveToday('2026-12-01')).toBe('2026-12-01');
    expect(resolveToday('real')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
