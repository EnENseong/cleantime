'use server';

import { getSessionUser } from '@/lib/supabase/server';
import { chargePoints, type ChargeOutcome } from '@/lib/member/points';

export type ChargeResult = ChargeOutcome | { status: 'signed_out' } | { status: 'failed' };

/**
 * 모의 충전(실제 결제 없음). 금액·한도·중복은 DB 함수 charge_points가 판정한다.
 * 같은 요청 ID로 다시 보내면 DB가 already(처음 금액)로 답해 두 번 충전되지 않는다.
 */
export async function chargeAction(amount: number, requestId: string): Promise<ChargeResult> {
  const user = await getSessionUser();
  if (!user) return { status: 'signed_out' };
  const result = await chargePoints(amount, requestId);
  return result.ok ? result.data : { status: 'failed' };
}
