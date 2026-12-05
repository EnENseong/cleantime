import { describe, expect, it } from 'vitest';
import { agendaSummary, compareAgenda, dustCount, planAgenda, sundayOf } from './agenda';

const item = (id: string, nextDueDate: string) => ({ id, nextDueDate });
const ids = (list: { id: string }[]) => list.map((i) => i.id);

describe('대표 카드의 먼지 (11-2E-2)', () => {
  it('오늘은 하나, 밀리면 둘, 미래에는 없다', () => {
    expect(dustCount('today', false)).toBe(1);
    expect(dustCount('overdue', false)).toBe(2);
    expect(dustCount('upcoming', false)).toBe(0);
  });

  it('오늘 이미 끝낸 일정에는 없다', () => {
    expect(dustCount('today', true)).toBe(0);
    expect(dustCount('overdue', true)).toBe(0);
    expect(dustCount('upcoming', true)).toBe(0);
  });
});

describe('내 일정 대표 선정·배치 (11-2B)', () => {
  // 브리프 예시: 2026-12-01(화), 오늘 0 · 밀림 2 · 예정 5
  const today = '2026-12-01';
  const base = [
    item('lg', '2026-12-06'),
    item('drum', '2026-11-28'),
    item('bath', '2026-12-03'),
    item('gasket', '2026-11-30'),
    item('top', '2026-12-09'),
    item('drain', '2026-12-12'),
    item('bed', '2027-02-26'),
  ];

  it('오늘이 없으면 가장 오래 밀린 일정이 대표이고, 나머지는 한 번씩만 나온다', () => {
    const a = planAgenda(base, today);
    expect(a.focus).toEqual({ item: base[1], reason: 'overdue' });
    expect(ids(a.restOverdue)).toEqual(['gasket']);
    expect(ids(a.thisWeek)).toEqual(['bath', 'lg']);
    expect(ids(a.later)).toEqual(['top', 'drain', 'bed']);
    expect(a.counts).toEqual({ today: 0, overdue: 2, upcoming: 5 });
    const all = [a.focus!.item, ...a.restToday, ...a.restOverdue, ...a.thisWeek, ...a.later];
    expect(all).toHaveLength(base.length);
    expect(new Set(all).size).toBe(base.length);
  });

  it('오늘이 2건이면 첫 건이 대표, 나머지 한 건은 오늘 할 청소에(등록 시각이 없으면 ID 순)', () => {
    const a = planAgenda([item('b', today), item('x', '2026-11-20'), item('a', today)], today);
    expect(a.focus).toEqual({ item: { id: 'a', nextDueDate: today }, reason: 'today' });
    expect(ids(a.restToday)).toEqual(['b']);
    expect(ids(a.restOverdue)).toEqual(['x']);
  });

  it('미래 일정만 1건이면 그 일정이 대표이고 예정표는 비어 있다', () => {
    const a = planAgenda([item('only', '2026-12-20')], today);
    expect(a.focus?.reason).toBe('upcoming');
    expect(a.thisWeek).toEqual([]);
    expect(a.later).toEqual([]);
  });

  it('일정이 없으면 대표가 없다', () => {
    expect(planAgenda([], today).focus).toBeNull();
  });

  it('이번 주 일요일은 월–일 기준이고, 일요일이면 그날이다', () => {
    expect(sundayOf('2026-12-01')).toBe('2026-12-06'); // 화
    expect(sundayOf('2026-12-06')).toBe('2026-12-06'); // 일
    expect(sundayOf('2026-12-07')).toBe('2026-12-13'); // 월
    expect(sundayOf('2026-12-31')).toBe('2027-01-03'); // 연말을 넘어도
  });

  it('같은 예정일이면 등록 시각, 그다음 일정 ID 순으로 대표가 고정된다(입력 순서와 무관)', () => {
    const a = { id: 'b-id', nextDueDate: '2026-11-30', createdAt: '2026-11-20T10:00:00Z' };
    const b = { id: 'a-id', nextDueDate: '2026-11-30', createdAt: '2026-11-21T10:00:00Z' };
    const c = { id: 'c-id', nextDueDate: '2026-11-30', createdAt: '2026-11-20T10:00:00Z' };
    for (const order of [[a, b, c], [c, b, a], [b, c, a]]) {
      const plan = planAgenda(order, today);
      expect(plan.focus?.item.id).toBe('b-id'); // 가장 먼저 등록
      expect(ids(plan.restOverdue)).toEqual(['c-id', 'a-id']); // 같은 시각이면 ID 순 → c-id, 그다음 늦게 등록한 a-id
    }
    expect(compareAgenda(a, c)).toBeLessThan(0);
  });

  it('요약 한 줄', () => {
    expect(agendaSummary({ today: 0, overdue: 2, upcoming: 5 })).toBe('오늘 예정 없음 · 밀린 청소 2건 · 다가오는 청소 5건');
    expect(agendaSummary({ today: 2, overdue: 0, upcoming: 0 })).toBe('오늘 2건');
  });
});
