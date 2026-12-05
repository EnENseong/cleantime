import { describe, expect, it } from 'vitest';
import { toPackDetail } from '../catalog/rows';
import { seedFreePackRow } from '../catalog/seed-source';
import { groupMemberSchedules, toCard } from './cards';
import { getPackNames, resolveCatalogSource } from '../catalog/catalog';
import { toLogPage, toMemberSchedule, toRoundLog } from './schedules';

const bathroom = toPackDetail(seedFreePackRow('bathroom-corners')!);

const row = (id: string, due: string, areas: string[] = []) =>
  toMemberSchedule({
    id,
    routine_id: 'bathroom-corners',
    first_due_date: due,
    next_due_date: due,
    created_at: '2026-11-27T00:00:00Z',
    cycle_days: 14,
    round_no: 1,
    last_done_date: null, due_version: 0,
    member_schedule_areas: areas.map((area_id) => ({ area_id })),
  });

describe('toCard', () => {
  it('저장된 부위 ID를 팩 순서의 이름으로', () => {
    const card = toCard(row('a', '2026-12-03', ['faucet', 'sink-pedestal']), bathroom);
    expect(card.title).toBe('화장실 구석 청소');
    expect(card.areaNames).toEqual(['세면대 기둥 뒤', '수전 주변']);
  });
  it('팩을 못 읽으면 이름만 대체', () => {
    expect(toCard(row('a', '2026-12-03'), null).title).toBe('공개가 끝난 루틴');
  });
});

describe('groupMemberSchedules (한국 날짜 기준)', () => {
  it('오늘·밀린·다가오는 구역에 한 번씩, 예정일 순', () => {
    const cards = [row('u2', '2026-12-10'), row('t', '2026-11-27'), row('o', '2026-11-20'), row('u1', '2026-12-01')].map(
      (s) => toCard(s, bathroom),
    );
    const g = groupMemberSchedules(cards, '2026-11-27');
    expect(g.today.map((c) => c.id)).toEqual(['t']);
    expect(g.overdue.map((c) => c.id)).toEqual(['o']);
    expect(g.upcoming.map((c) => c.id)).toEqual(['u1', 'u2']);
  });
});

describe('toMemberSchedule · toRoundLog (7회차 회차 정보)', () => {
  it('회차 번호와 마지막 완료일, 이력 행을 옮긴다', () => {
    const s = toMemberSchedule({
      id: 'a', routine_id: 'bathroom-corners', first_due_date: '2026-12-03', next_due_date: '2026-12-12',
      cycle_days: 14, round_no: 2, last_done_date: '2026-11-28', due_version: 0, created_at: '2026-11-27T09:00:00Z', member_schedule_areas: null,
    });
    expect(s).toMatchObject({ roundNo: 2, lastDoneDate: '2026-11-28', areaIds: [], createdAt: '2026-11-27T09:00:00Z' });
    expect(toRoundLog({ round_no: 1, due_date: '2026-12-03', done_date: '2026-11-28', next_due_date: '2026-12-12' }))
      .toEqual({ roundNo: 1, dueDate: '2026-12-03', doneDate: '2026-11-28', nextDueDate: '2026-12-12' });
  });
});

describe('팩 이름·완료 기록을 한 번에 읽기 (11-2F-1)', () => {
  it('여러 팩의 이름과 부위 이름만, 없는 팩은 빠진다', async () => {
    const result = await getPackNames(['bathroom-corners', 'drain-deep', 'none'], resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
    const names = result.ok ? result.data : new Map();
    expect([...names.keys()].sort()).toEqual(['bathroom-corners', 'drain-deep']);
    expect(toCard(row('a', '2026-12-03', ['faucet']), names.get('bathroom-corners') ?? null)).toMatchObject({
      title: '화장실 구석 청소',
      areaNames: ['수전 주변'],
    });
  });

  const logs = ['2026-12-03', '2026-12-02', '2026-12-02'].map((done_date, i) => ({ schedule_id: `s${i}`, round_no: 1, due_date: done_date, done_date }));

  it('남은 기록이 없으면 끝까지 읽은 것이다', () => {
    expect(toLogPage(logs, 3)).toMatchObject({ from: null, logs: { length: 3 } });
  });

  it('더 남았으면 잘린 날은 통째로 다음 조회로 넘겨 빠지거나 겹치지 않는다', () => {
    const page = toLogPage(logs, 2);
    expect(page.from).toBe('2026-12-03');
    expect(page.logs.map((l) => l.doneDate)).toEqual(['2026-12-03']);
  });
});
