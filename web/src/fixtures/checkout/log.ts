/** 로컬 대체 처리기 호출 기록(검증 서버 메모리, CHECKOUT_FIXTURES=1 빌드에서만 쓰인다) */
export interface FixtureCall {
  at: string;
  kind: string;
  scenario: string;
  fields: Record<string, string>;
}

/** 대체 처리기의 ‘서버 상태’(가격·묶음 새 루틴·처리 여부 조회 횟수). 기록 초기화 때 함께 처음으로 */
export interface FixtureWorld {
  singlePrice: number;
  bundlePrice: number;
  bundleNew: string[];
  checks: number;
}

const INITIAL: FixtureWorld = { singlePrice: 500, bundlePrice: 2500, bundleNew: ['washer-drum', 'drain-deep'], checks: 0 };

const store = globalThis as unknown as { __checkoutCalls?: FixtureCall[]; __checkoutWorld?: FixtureWorld };

export function world(): FixtureWorld {
  return store.__checkoutWorld ?? INITIAL;
}

export function setWorld(next: Partial<FixtureWorld>): void {
  store.__checkoutWorld = { ...world(), ...next };
}

export function recordCall(kind: string, scenario: string, formData: FormData): number {
  const fields = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, String(v)]));
  store.__checkoutCalls = [...(store.__checkoutCalls ?? []), { at: new Date().toISOString(), kind, scenario, fields }];
  return store.__checkoutCalls.length;
}

export function listCalls(): FixtureCall[] {
  return store.__checkoutCalls ?? [];
}

export function resetCalls(): void {
  store.__checkoutCalls = [];
  store.__checkoutWorld = INITIAL;
}
