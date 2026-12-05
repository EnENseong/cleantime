import { withClient, type QueryResult } from '../supabase/session-query';

/**
 * 11-3A 포인트: 모의 충전 요청과 원장 사유. 화면은 11-3B(components/points).
 * 금액·대상·지급 여부는 DB 함수(charge_points)가 정한다. 여기서는 요청 모양만 확인하고 응답을 해석한다.
 */

import { isChargeUnit } from './point-rules';

export { CHARGE_LIMITS, CHARGE_UNITS, fitsCap, isChargeUnit, suggestUnit, type ChargeUnit } from './point-rules';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 충전 시도마다 화면이 만드는 요청 ID. 응답을 잃어 다시 보낼 때는 같은 값을 쓴다 */
export function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export type ChargeOutcome =
  | { status: 'charged' | 'already'; amount: number; balance: number }
  | { status: 'daily_limit' | 'balance_limit'; limit: number; balance: number }
  | { status: 'refused'; reason: 'invalid_amount' | 'invalid_request' };

/** DB 응답 → 결과 (순수 함수). 모르는 형식은 오류로 */
export function toChargeOutcome(out: Record<string, unknown> | null): ChargeOutcome {
  switch (out?.status) {
    case 'charged':
    case 'already':
      return { status: out.status, amount: Number(out.amount), balance: Number(out.balance) };
    case 'daily_limit':
    case 'balance_limit':
      return { status: out.status, limit: Number(out.limit), balance: Number(out.balance) };
    default:
      throw new Error('충전 결과 형식이 올바르지 않음');
  }
}

/**
 * 모의 충전(실제 결제 없음). 같은 요청 ID를 다시 보내면 DB가 already(처음 금액)로 돌려주므로
 * 응답 유실 뒤 재전송해도 한 번만 반영된다. 모양이 틀린 값은 DB까지 보내지 않는다.
 */
export function chargePoints(amount: number, requestId: string): Promise<QueryResult<ChargeOutcome>> {
  if (!isChargeUnit(amount)) return Promise.resolve({ ok: true, data: { status: 'refused', reason: 'invalid_amount' } });
  if (!isRequestId(requestId)) return Promise.resolve({ ok: true, data: { status: 'refused', reason: 'invalid_request' } });
  return withClient('모의 충전', async (c) => {
    const { data, error } = await c.rpc('charge_points', { p_amount: amount, p_request: requestId });
    if (error) {
      if (error.message === 'invalid_amount' || error.message === 'invalid_request') {
        return { status: 'refused', reason: error.message };
      }
      throw new Error(error.message);
    }
    return toChargeOutcome(data as Record<string, unknown> | null);
  });
}

/** 원장 사유(point_ledger.kind). 11-3B 내역 화면에서 쓴다. 후기·추천 보상은 11-3C 이후 추가 */
export const LEDGER_KIND_LABELS = {
  grant: '시연 지급',
  purchase: '구매',
  sale: '판매 적립',
  signup_bonus: '가입 환영',
  first_approval: '첫 팩 승인',
  free_add: '내 무료 팩 등록',
  free_complete: '내 무료 팩 완료',
  charge: '모의 충전',
} as const;
export type LedgerKind = keyof typeof LEDGER_KIND_LABELS;

export function ledgerKindLabel(kind: string): string {
  return kind in LEDGER_KIND_LABELS ? LEDGER_KIND_LABELS[kind as LedgerKind] : '기타';
}
