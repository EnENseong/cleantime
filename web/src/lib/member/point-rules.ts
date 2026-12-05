/** 11-3B 포인트 규칙(순수, 화면·서버 공용). 판정은 DB 함수 charge_points가 한다 */

/** DB와 같은 충전 단위. 그 밖의 금액은 DB가 invalid_amount로 거절한다 */
export const CHARGE_UNITS = [1000, 3000, 5000] as const;
export type ChargeUnit = (typeof CHARGE_UNITS)[number];

/** DB와 같은 한도(charge_points 상수). 안내 문구용이며 판정은 DB가 한다 */
export const CHARGE_LIMITS = { perDay: 5, maxBalance: 50000 } as const;

export function isChargeUnit(value: unknown): value is ChargeUnit {
  return typeof value === 'number' && (CHARGE_UNITS as readonly number[]).includes(value);
}

/** 충전 뒤 잔액이 상한을 넘지 않는 금액인지(화면 사전 표시용, 판정은 DB) */
export function fitsCap(amount: number, balance: number): boolean {
  return balance + amount <= CHARGE_LIMITS.maxBalance;
}

/** 부족분이 있으면 그것을 채우는 가장 작은 금액, 없으면 상한 안의 가장 작은 금액. 고를 수 없으면 null */
export function suggestUnit(balance: number, need = 0): ChargeUnit | null {
  const open = CHARGE_UNITS.filter((u) => fitsCap(u, balance));
  if (open.length === 0) return null;
  return open.find((u) => u >= need) ?? open[open.length - 1];
}
