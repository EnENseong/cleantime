'use server';

import type { ChargeResult } from '@/app/account/points/actions';
import { CHARGE_LIMITS, isChargeUnit } from '@/lib/member/point-rules';

/**
 * 11-3B 충전 대체 처리기(CHECKOUT_FIXTURES=1 빌드만, 원격 쓰기 0). DB 함수 charge_points와 같은 규칙을 메모리로 흉내 낸다:
 * 같은 요청 ID는 한 번만(already), 하루 5회, 잔액 50,000P. scenario: ok | slow | lost(처리 뒤 응답 유실) | fail(처리 뒤 서버 실패)
 */
import { chargeWorld } from './world';

export async function fixtureCharge(scenario: string, amount: number, requestId: string): Promise<ChargeResult> {
  const w = chargeWorld();
  const log = (result: string) => (w.calls = [...w.calls, { at: new Date().toISOString(), amount, requestId, result }]);
  if (scenario === 'slow' || scenario === 'lost' || scenario === 'fail') await new Promise((r) => setTimeout(r, 1200));
  if (!isChargeUnit(amount)) return log('refused'), { status: 'refused', reason: 'invalid_amount' };
  if (w.done[requestId] !== undefined) return log('already'), { status: 'already', amount: w.done[requestId], balance: w.balance };
  if (Object.keys(w.done).length >= CHARGE_LIMITS.perDay) return log('daily_limit'), { status: 'daily_limit', limit: 5, balance: w.balance };
  if (w.balance + amount > CHARGE_LIMITS.maxBalance) return log('balance_limit'), { status: 'balance_limit', limit: CHARGE_LIMITS.maxBalance, balance: w.balance };
  w.balance += amount;
  w.done = { ...w.done, [requestId]: amount };
  const firstTime = Object.values(w.calls).every((c) => c.requestId !== requestId);
  log('charged');
  // 처음 처리한 요청만 응답을 잃는다(같은 ID로 다시 확인하면 already)
  if (scenario === 'lost' && firstTime) throw new Error('대체 처리기: 처리 뒤 응답 유실');
  if (scenario === 'fail' && firstTime) return { status: 'failed' };
  return { status: 'charged', amount, balance: w.balance };
}
