import { describe, expect, it } from 'vitest';
import { todayInSeoul } from '../date';
import { timingLabel } from '../schedule';
import { completedToday, completeRound, sortLogs, type RoundLog, type RoundState } from './complete';

// DB 검증(supabase/tests/07-member-completions.sql)과 같은 예제: 12/3 예정, 14일 주기
const fresh: RoundState = { roundNo: 1, nextDueDate: '2026-12-03', lastDoneDate: null, cycleDays: 14 };

function completed(state: RoundState, logs: RoundLog[], round: number, today: string) {
  const out = completeRound(state, logs, round, today);
  if (out.status === 'stale') throw new Error('stale');
  return out;
}

describe('completeRound: 일찍·제때·늦게', () => {
  it.each([
    ['2026-11-28', '5일 일찍 완료', '2026-12-12'],
    ['2026-12-03', '예정일에 완료', '2026-12-17'],
    ['2026-12-05', '2일 늦게 완료', '2026-12-19'],
  ])('%s 완료 → %s, 다음 %s', (today, label, next) => {
    const out = completed(fresh, [], 1, today);
    expect(out.status).toBe('completed');
    expect(out.log).toEqual({ roundNo: 1, dueDate: '2026-12-03', doneDate: today, nextDueDate: next });
    expect(out.next).toEqual({ roundNo: 2, nextDueDate: next, lastDoneDate: today, cycleDays: 14 });
    expect(timingLabel(completedToday(out.next, [out.log], today)!.timing)).toBe(label);
  });
});

describe('completeRound: 같은 날짜가 다시 예정일', () => {
  const first = completed(fresh, [], 1, '2026-11-19');
  const logs = [first.log];

  it('11/19 완료 → 다음도 12/3, 회차는 2로', () => {
    expect(first.next).toMatchObject({ roundNo: 2, nextDueDate: '2026-12-03' });
  });

  it('재시도·다음 날 옛 탭(회차 1)은 그 회차 결과만, 상태는 그대로', () => {
    for (const day of ['2026-11-19', '2026-11-20']) {
      const out = completed(first.next, logs, 1, day);
      expect(out.status).toBe('already');
      expect(out.log).toBe(first.log);
      expect(out.next).toBe(first.next);
    }
  });

  it('새 회차(2)는 나중에 정상 완료', () => {
    const out = completed(first.next, logs, 2, '2026-12-03');
    expect(out.status).toBe('completed');
    expect(out.log).toEqual({ roundNo: 2, dueDate: '2026-12-03', doneDate: '2026-12-03', nextDueDate: '2026-12-17' });
  });
});

describe('completeRound: 한국 자정 경계', () => {
  const at2359 = todayInSeoul(new Date('2026-12-03T23:59:00+09:00'));
  const at0001 = todayInSeoul(new Date('2026-12-03T15:01:00Z')); // 한국 12/4 00:01

  it('23:59는 12/3, 00:01은 12/4', () => {
    expect([at2359, at0001]).toEqual(['2026-12-03', '2026-12-04']);
  });

  it('당일 재완료는 막고, 다음 날 새 회차는 완료, 옛 회차는 무효', () => {
    const a = completed(fresh, [], 1, at2359);
    const sameDay = completed(a.next, [a.log], 2, at2359);
    expect(sameDay.status).toBe('done_today');
    expect(sameDay.log.roundNo).toBe(1);
    const nextDay = completed(a.next, [a.log], 2, at0001);
    expect(nextDay.status).toBe('completed');
    expect(nextDay.log).toMatchObject({ dueDate: '2026-12-17', doneDate: '2026-12-04', nextDueDate: '2026-12-18' });
    expect(completed(nextDay.next, [nextDay.log, a.log], 1, at0001).status).toBe('already');
  });
});

describe('completeRound: 회차가 맞지 않으면 stale', () => {
  it('아직 없는 회차', () => {
    expect(completeRound(fresh, [], 2, '2026-11-28')).toEqual({ status: 'stale', currentRound: 1 });
  });
});

describe('completedToday · sortLogs', () => {
  const log: RoundLog = { roundNo: 1, dueDate: '2026-12-03', doneDate: '2026-11-28', nextDueDate: '2026-12-12' };

  it('오늘 완료한 회차만 결과로 (다음 날은 null)', () => {
    expect(completedToday({ lastDoneDate: '2026-11-28' }, [log], '2026-11-28')).toMatchObject({ log, timing: { kind: 'early', days: 5 } });
    expect(completedToday({ lastDoneDate: '2026-11-28' }, [log], '2026-11-29')).toBeNull();
    expect(completedToday({ lastDoneDate: null }, [], '2026-11-28')).toBeNull();
  });

  it('최신 회차가 먼저', () => {
    const later = { ...log, roundNo: 2 };
    expect(sortLogs([log, later]).map((l) => l.roundNo)).toEqual([2, 1]);
  });
});
