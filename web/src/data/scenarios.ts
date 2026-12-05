import type { ISODate } from '@/lib/date';
import { assertCycleDays, type CleaningLog, type Routine, type Schedule } from '@/lib/schedule';
import { ROUTINES, type RoutineId } from './routines';

interface Seed {
  routineId: RoutineId;
  dueDate: ISODate;
  /** 실제 마지막 완료일. 신규 일정이면 null (R01: 완료 이력을 만들지 않음) */
  lastDoneDate: ISODate | null;
  logs: readonly CleaningLog[];
  name?: string;
}

// 기준일 2026-11-26(목) 기준 예시. 완료 기록이 있으면 dueDate = lastDoneDate + 주기
const SEEDS = {
  drum: { routineId: 'drum', dueDate: '2026-11-26', lastDoneDate: '2026-10-27',
    logs: [{ dueDate: '2026-10-27', doneDate: '2026-10-27' }, { dueDate: '2026-09-25', doneDate: '2026-09-27' }] },
  drain: { routineId: 'drain', dueDate: '2026-11-23', lastDoneDate: '2026-10-24',
    logs: [{ dueDate: '2026-10-24', doneDate: '2026-10-24' }] },
  petNew: { routineId: 'pet', dueDate: '2026-11-20', lastDoneDate: null, logs: [] },
  fan: { routineId: 'fan', dueDate: '2026-11-12', lastDoneDate: '2026-09-13',
    logs: [{ dueDate: '2026-09-11', doneDate: '2026-09-13' }] },
  bedding: { routineId: 'bedding', dueDate: '2026-12-03', lastDoneDate: '2026-09-04',
    logs: [{ dueDate: '2026-09-04', doneDate: '2026-09-04' }] },
  drumLater: { routineId: 'drum', dueDate: '2026-12-10', lastDoneDate: '2026-11-10',
    logs: [{ dueDate: '2026-11-10', doneDate: '2026-11-10' }] },
  drumFirst: { routineId: 'drum', dueDate: '2026-11-28', lastDoneDate: null, logs: [] },
} as const satisfies Record<string, Seed>;

const LONG_NAMES: Partial<Record<RoutineId, string>> = {
  drum: '드럼 세탁기 세탁조와 고무패킹, 세제 투입구까지 한 번에 청소하기',
  fan: '욕실 천장 환풍기 덮개 분리하고 먼지·곰팡이 닦아내기',
};

export const SCENARIOS = {
  base: { label: '밀린 청소 3건 (기본)', desc: '오늘 1 · 밀림 3(기록 없음 1) · 예정 1',
    seeds: [SEEDS.drum, SEEDS.drain, SEEDS.petNew, SEEDS.fan, SEEDS.bedding] },
  firstOnly: { label: '첫 일정만 (완료 기록 없음)', desc: '이번 주말 예정 1건 · 기록 없음', seeds: [SEEDS.drumFirst] },
  long: { label: '긴 한글 제목', desc: '기본 + 긴 청소명 2건',
    seeds: [SEEDS.drum, SEEDS.drain, SEEDS.petNew, SEEDS.fan, SEEDS.bedding].map((s) => ({ ...s, name: LONG_NAMES[s.routineId] })) },
  noToday: { label: '오늘 일정 없음', desc: '오늘 0 · 밀림 3 · 예정 2',
    seeds: [SEEDS.drain, SEEDS.petNew, SEEDS.fan, SEEDS.bedding, SEEDS.drumLater] },
  overdueOnly: { label: '밀린 일정만', desc: '오늘 0 · 밀림 3 · 예정 0', seeds: [SEEDS.drain, SEEDS.petNew, SEEDS.fan] },
  futureOnly: { label: '다가오는 일정만', desc: '오늘 0 · 밀림 0 · 예정 2', seeds: [SEEDS.bedding, SEEDS.drumLater] },
  empty: { label: '가입 직후 (0건)', desc: '등록된 일정 없음', seeds: [] },
} as const satisfies Record<string, { label: string; desc: string; seeds: readonly Seed[] }>;

export type ScenarioKey = keyof typeof SCENARIOS;
export const SCENARIO_KEYS = Object.keys(SCENARIOS) as ScenarioKey[];
export const DEFAULT_SCENARIO: ScenarioKey = 'base';

function toSchedule(seed: Seed): Schedule {
  const routine: Routine = ROUTINES[seed.routineId];
  return {
    id: seed.routineId,
    routine,
    name: seed.name ?? routine.name,
    cycleDays: assertCycleDays(routine.cycleDays),
    dueDate: seed.dueDate,
    lastDoneDate: seed.lastDoneDate,
    logs: seed.logs.map((log) => ({ ...log })),
  };
}

export function buildSchedules(key: ScenarioKey): Schedule[] {
  const seeds: readonly Seed[] = SCENARIOS[key].seeds;
  return seeds.map(toSchedule);
}
