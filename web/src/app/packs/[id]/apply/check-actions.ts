'use server';

import { classifyCheckout, type CheckoutCheckInput, type CheckoutStatus } from '@/lib/member/checkout-status';
import { getMyPurchase } from '@/lib/member/purchases';
import { listMySchedules } from '@/lib/member/schedules';
import { getSessionUser } from '@/lib/supabase/server';

/**
 * 11-2C-2A 보완: 확정 응답을 받지 못했을 때 처리 여부만 읽는다(저장·구매·차감 없음, 자동 재요청 없음).
 * 읽기에 실패하면 unknown — 화면은 ‘구매 결과 다시 확인’을 보여 준다.
 */
export async function checkCheckoutAction(input: CheckoutCheckInput): Promise<CheckoutStatus> {
  try {
    if (!(await getSessionUser())) return { status: 'unknown' };
    const needPurchase = input.kind === 'single' || input.kind === 'bundle';
    const [purchase, schedules] = await Promise.all([needPurchase ? getMyPurchase(input.packId) : null, needPurchase ? null : listMySchedules()]);
    if ((purchase && !purchase.ok) || (schedules && !schedules.ok)) return { status: 'unknown' };
    return classifyCheckout(input, {
      purchase: purchase?.ok && purchase.data ? { scheduleId: purchase.data.scheduleId } : null,
      schedules: new Map(schedules?.ok ? schedules.data.map((s) => [s.routineId, s.id]) : []),
    });
  } catch {
    return { status: 'unknown' };
  }
}
