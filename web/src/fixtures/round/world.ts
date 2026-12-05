/** 11-2E-3A 로컬 대체 처리기의 ‘DB’(검증 서버 메모리, CHECKOUT_FIXTURES=1 빌드에서만 쓰인다) */

/**
 * 요청 하나를 어떻게 처리할지
 * - ok: 저장 · fail: 저장하지 않고 실패 응답 · login: 로그인 만료 응답
 * - lost: 저장한 뒤 응답 유실 · lost-none: 저장하지 못하고 응답도 없음
 * - unknown: 저장한 뒤 서버가 DB 응답을 잃음 · late: 서버가 DB 응답을 잃었고, 저장은 delay 뒤에 끝남
 */
export interface Plan {
  mode: 'ok' | 'fail' | 'login' | 'lost' | 'lost-none' | 'unknown' | 'late';
  delay: number;
}

export interface RoundCall {
  kind: 'check' | 'read' | 'complete';
  round: number;
  key?: string;
  checked?: boolean;
  mode: Plan['mode'];
  /** DB 판정: saved·stale·completed·already·none */
  result: string;
  /** 요청 도착·처리 끝 (초기화 뒤 ms) */
  from: number;
  to: number;
}

export interface RoundWorld {
  startedAt: number;
  roundNo: number;
  checks: readonly string[];
  completedRounds: readonly number[];
  calls: readonly RoundCall[];
  /** 앞에서부터 하나씩 쓰고, 비면 기본값 */
  checkPlans: readonly Plan[];
  readPlans: readonly Plan[];
  completePlans: readonly Plan[];
  fallback: Plan;
}

const OK: Plan = { mode: 'ok', delay: 0 };
const initial = (): RoundWorld => ({
  startedAt: Date.now(),
  roundNo: 1,
  checks: [],
  completedRounds: [],
  calls: [],
  checkPlans: [],
  readPlans: [],
  completePlans: [],
  fallback: OK,
});

const store = globalThis as unknown as { __roundWorld?: RoundWorld };

export function roundWorld(): RoundWorld {
  return store.__roundWorld ?? initial();
}

export function setRoundWorld(next: Partial<RoundWorld>): void {
  store.__roundWorld = { ...roundWorld(), ...next };
}

export function resetRoundWorld(next: Partial<RoundWorld> = {}): void {
  store.__roundWorld = { ...initial(), ...next };
}

export function takePlan(kind: RoundCall['kind']): Plan {
  const field = `${kind}Plans` as const;
  const [plan, ...rest] = roundWorld()[field];
  if (!plan) return kind === 'check' ? roundWorld().fallback : OK;
  setRoundWorld({ [field]: rest });
  return plan;
}

export function recordRoundCall(call: RoundCall): void {
  setRoundWorld({ calls: [...roundWorld().calls, call] });
}
