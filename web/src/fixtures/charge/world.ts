/** 충전 대체 처리기 메모리 상태(CHECKOUT_FIXTURES=1 빌드에서만 쓰인다) */
export interface World {
  balance: number;
  done: Record<string, number>;
  calls: { at: string; amount: number; requestId: string; result: string }[];
}

const store = globalThis as unknown as { __chargeWorld?: World };
export function chargeWorld(): World {
  store.__chargeWorld ??= { balance: 300, done: {}, calls: [] };
  return store.__chargeWorld;
}
export function resetChargeWorld(balance: number): void {
  store.__chargeWorld = { balance, done: {}, calls: [] };
}

