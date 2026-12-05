import { describe, expect, it } from 'vitest';
import { buildSchedules } from '@/data/scenarios';
import {
  assertCycleDays,
  bucketOf,
  completeSchedule,
  completionOn,
  groupSchedules,
  relativeLabel,
  timingLabel,
  timingOf,
  type Schedule,
} from './schedule';

const TODAY = '2026-11-26';
const byId = (id: string): Schedule => {
  const found = buildSchedules('base').find((s) => s.id === id);
  if (!found) throw new Error(`예시 일정 없음: ${id}`);
  return found;
};

describe('일정 구역 분류', () => {
  it('예정일로 밀림·오늘·예정을 나눠야 한다', () => {
    expect(bucketOf('2026-11-23', TODAY)).toBe('overdue');
    expect(bucketOf(TODAY, TODAY)).toBe('today');
    expect(bucketOf('2026-12-03', TODAY)).toBe('upcoming');
  });

  it('밀린 일정은 가장 오래된 것부터 정렬해야 한다', () => {
    const groups = groupSchedules(buildSchedules('base'), TODAY);
    expect(groups.today.map((s) => s.id)).toEqual(['drum']);
    expect(groups.overdue.map((s) => s.id)).toEqual(['fan', 'pet', 'drain']);
    expect(groups.upcoming.map((s) => s.id)).toEqual(['bedding']);
  });

  it('상대 일수를 문구로 표시해야 한다', () => {
    expect(relativeLabel('2026-11-23', TODAY)).toBe('3일 지남');
    expect(relativeLabel(TODAY, TODAY)).toBe('오늘');
    expect(relativeLabel('2026-12-03', TODAY)).toBe('7일 후');
  });
});

describe('완료 시점 판정 (R03)', () => {
  it('일찍·제때·늦게를 구분해야 한다', () => {
    expect(timingLabel(timingOf({ dueDate: '2026-12-03', doneDate: TODAY }))).toBe('7일 일찍 완료');
    expect(timingLabel(timingOf({ dueDate: TODAY, doneDate: TODAY }))).toBe('예정일에 완료');
    expect(timingLabel(timingOf({ dueDate: '2026-11-20', doneDate: TODAY }))).toBe('6일 늦게 완료');
  });
});

describe('완료 처리 (R01·R03)', () => {
  it('신규 일정은 완료 기록 없이 시작하고 첫 완료 시 기록 1건이 생겨야 한다', () => {
    const fresh = byId('pet');
    expect(fresh.lastDoneDate).toBeNull();
    expect(fresh.logs).toHaveLength(0);

    const result = completeSchedule(fresh, { roundDueDate: fresh.dueDate, doneDate: TODAY });
    if (!result.ok) throw new Error(result.reason);
    expect(result.schedule.logs).toEqual([{ dueDate: '2026-11-20', doneDate: TODAY }]);
    expect(timingLabel(timingOf(result.log))).toBe('6일 늦게 완료');
    expect(result.schedule.dueDate).toBe('2026-12-26');
  });

  it('기획서 시연 과제: 12/3 예정 90일 주기를 11/26에 끝내면 7일 일찍, 다음은 2027-02-24', () => {
    const bedding = byId('bedding');
    const result = completeSchedule(bedding, { roundDueDate: '2026-12-03', doneDate: TODAY });
    if (!result.ok) throw new Error(result.reason);
    expect(timingLabel(timingOf(result.log))).toBe('7일 일찍 완료');
    expect(result.schedule.dueDate).toBe('2027-02-24');
    expect(result.schedule.lastDoneDate).toBe(TODAY);
  });

  it('제때·늦게 완료해도 다음 예정일은 실제 완료일 + 주기여야 한다', () => {
    const onTime = completeSchedule(byId('drum'), { roundDueDate: TODAY, doneDate: TODAY });
    const late = completeSchedule(byId('fan'), { roundDueDate: '2026-11-12', doneDate: TODAY });
    if (!onTime.ok || !late.ok) throw new Error('완료 실패');
    expect(onTime.schedule.dueDate).toBe('2026-12-26');
    expect(late.schedule.dueDate).toBe('2027-01-25');
    expect(timingLabel(timingOf(late.log))).toBe('14일 늦게 완료');
  });

  it('원본 일정을 바꾸지 않아야 한다', () => {
    const drum = byId('drum');
    const snapshot = structuredClone(drum);
    completeSchedule(drum, { roundDueDate: TODAY, doneDate: TODAY });
    expect(drum).toEqual(snapshot);
  });

  it('같은 회차를 두 번 완료할 수 없어야 한다', () => {
    const first = completeSchedule(byId('bedding'), { roundDueDate: '2026-12-03', doneDate: TODAY });
    if (!first.ok) throw new Error(first.reason);
    // 응답 지연 후 같은 회차(12/3)로 재시도
    expect(completeSchedule(first.schedule, { roundDueDate: '2026-12-03', doneDate: TODAY }))
      .toEqual({ ok: false, reason: 'stale-round' });
    // 새 회차 기준이라도 같은 날 재완료
    expect(completeSchedule(first.schedule, { roundDueDate: '2027-02-24', doneDate: TODAY }))
      .toEqual({ ok: false, reason: 'already-done-today' });
  });

  it('완료 결과는 완료 전에는 없고, 완료 후에는 실제 완료일·판정·다음 청소일을 담아야 한다', () => {
    const bedding = byId('bedding');
    expect(completionOn(bedding, TODAY)).toBeNull();
    const result = completeSchedule(bedding, { roundDueDate: '2026-12-03', doneDate: TODAY });
    if (!result.ok) throw new Error(result.reason);
    expect(completionOn(result.schedule, TODAY)).toEqual({
      log: { dueDate: '2026-12-03', doneDate: TODAY },
      timing: { kind: 'early', days: 7 },
      nextDueDate: '2027-02-24',
    });
    // 다른 날에는 이 회차의 완료 결과를 보여 주지 않는다
    expect(completionOn(result.schedule, '2026-11-27')).toBeNull();
  });

  it('잘못된 날짜 입력은 거부해야 한다', () => {
    expect(completeSchedule(byId('drum'), { roundDueDate: TODAY, doneDate: '11/26' }))
      .toEqual({ ok: false, reason: 'invalid-date' });
  });

  it('주기는 1 이상의 정수여야 한다', () => {
    expect(assertCycleDays(30)).toBe(30);
    expect(() => assertCycleDays(0)).toThrow();
    expect(() => assertCycleDays(1.5)).toThrow();
  });
});
