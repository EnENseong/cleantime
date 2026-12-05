import { addDays, todayInSeoul, type ISODate } from '@/lib/date';
import type { RoundLog } from '@/lib/member/complete';
import type { DueRow } from '@/lib/member/move';
import type { Plan } from '../round/world';

/** 11-2G 로컬 대체 처리기의 ‘DB’: 일정 여러 건(검증 서버 메모리, CHECKOUT_FIXTURES=1 빌드에서만) */
export interface MoveRow extends DueRow {
  id: string;
  routineId: string;
  areaIds: string[];
  firstDueDate: ISODate;
  cycleDays: number;
  logs: RoundLog[];
  checks: string[];
}

export interface MoveWorld {
  rows: readonly MoveRow[];
  /** 앞에서부터 하나씩 쓴다. 비면 바로 저장 */
  plans: readonly Plan[];
  readPlans: readonly Plan[];
  calls: readonly { kind: string; id: string; mode: string; result: string }[];
}

function row(id: string, routineId: string, dueIn: number, cycleDays: number, areaIds: string[] = []): MoveRow {
  const dueDate = addDays(todayInSeoul(), dueIn);
  return { id, routineId, areaIds, firstDueDate: dueDate, dueDate, cycleDays, roundNo: 1, version: 0, request: null, lastDoneDate: null, undo: null, logs: [], checks: [] };
}

const initial = (): MoveWorld => ({
  rows: [
    row('drum', 'washer-drum', -3, 30),
    row('bath', 'bathroom-corners', 1, 14, ['sink-pedestal', 'faucet']),
    row('drain', 'drain-deep', 8, 30),
    row('bed', 'bedding-long', 80, 90),
  ],
  plans: [],
  readPlans: [],
  calls: [],
});

const store = globalThis as unknown as { __moveWorld?: MoveWorld };

export function moveWorld(): MoveWorld {
  return (store.__moveWorld ??= initial());
}

export function setMoveWorld(next: Partial<MoveWorld>): void {
  store.__moveWorld = { ...moveWorld(), ...next };
}

export function resetMoveWorld(next: Partial<MoveWorld> = {}): void {
  store.__moveWorld = { ...initial(), ...next };
}

export const findRow = (id: string) => moveWorld().rows.find((r) => r.id === id);

export function saveRow(next: MoveRow): void {
  setMoveWorld({ rows: moveWorld().rows.map((r) => (r.id === next.id ? next : r)) });
}
