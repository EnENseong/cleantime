import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase/session-query', () => ({ withClient: vi.fn() }));

import { withClient } from '../supabase/session-query';
import {
  CHARGE_UNITS, chargePoints, isChargeUnit, isRequestId, ledgerKindLabel, toChargeOutcome,
} from './points';

const REQ = '11111111-0000-4000-8000-000000000001';

describe('11-3A 모의 충전 단위', () => {
  it('1,000·3,000·5,000P만 허용한다', () => {
    expect(CHARGE_UNITS).toEqual([1000, 3000, 5000]);
    expect([1000, 3000, 5000].every(isChargeUnit)).toBe(true);
  });

  it('임의 금액·음수·0·소수·문자열은 거절', () => {
    for (const v of [0, -1000, 1234, 1000.5, 10000, '1000', null, undefined]) expect(isChargeUnit(v)).toBe(false);
  });

  it('요청 ID는 UUID만', () => {
    expect(isRequestId(REQ)).toBe(true);
    for (const v of ['', 'abc', `${REQ}x`, 123, null]) expect(isRequestId(v)).toBe(false);
  });
});

describe('11-3A 충전 응답 해석', () => {
  it('charged·already는 금액과 잔액', () => {
    expect(toChargeOutcome({ status: 'charged', amount: 1000, balance: 1500 })).toEqual({ status: 'charged', amount: 1000, balance: 1500 });
    expect(toChargeOutcome({ status: 'already', amount: 1000, balance: 1500 })).toEqual({ status: 'already', amount: 1000, balance: 1500 });
  });

  it('한도는 한도값과 잔액', () => {
    expect(toChargeOutcome({ status: 'daily_limit', limit: 5, balance: 11500 })).toEqual({ status: 'daily_limit', limit: 5, balance: 11500 });
    expect(toChargeOutcome({ status: 'balance_limit', limit: 50000, balance: 47500 })).toEqual({ status: 'balance_limit', limit: 50000, balance: 47500 });
  });

  it('모르는 형식은 오류', () => {
    expect(() => toChargeOutcome(null)).toThrow();
    expect(() => toChargeOutcome({ status: 'granted' })).toThrow();
  });
});

describe('11-3A 충전 요청', () => {
  it('모양이 틀린 금액·요청 ID는 DB를 부르지 않고 거절', async () => {
    vi.mocked(withClient).mockClear();
    expect(await chargePoints(1234, REQ)).toEqual({ ok: true, data: { status: 'refused', reason: 'invalid_amount' } });
    expect(await chargePoints(1000, 'nope')).toEqual({ ok: true, data: { status: 'refused', reason: 'invalid_request' } });
    expect(withClient).not.toHaveBeenCalled();
  });

  it('올바른 요청은 charge_points에 금액·요청 ID만 보낸다(대상·지급액은 DB가 정함)', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { status: 'charged', amount: 3000, balance: 3500 }, error: null });
    vi.mocked(withClient).mockImplementation(async (_label, task) => ({ ok: true, data: await task({ rpc } as never) }));
    const out = await chargePoints(3000, REQ);
    expect(rpc).toHaveBeenCalledWith('charge_points', { p_amount: 3000, p_request: REQ });
    expect(out).toEqual({ ok: true, data: { status: 'charged', amount: 3000, balance: 3500 } });
  });

  it('DB 거절(invalid_amount)은 refused로', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'invalid_amount' } });
    vi.mocked(withClient).mockImplementation(async (_label, task) => ({ ok: true, data: await task({ rpc } as never) }));
    expect(await chargePoints(5000, REQ)).toEqual({ ok: true, data: { status: 'refused', reason: 'invalid_amount' } });
  });
});

describe('11-3A 원장 사유 이름', () => {
  it('알려진 사유와 기타', () => {
    expect(ledgerKindLabel('sale')).toBe('판매 적립');
    expect(ledgerKindLabel('free_complete')).toBe('내 무료 팩 완료');
    expect(ledgerKindLabel('review')).toBe('기타');
  });
});
