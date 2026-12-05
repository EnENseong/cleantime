import { describe, expect, it } from 'vitest';
import { classifyCheckout, priceChangedMessage } from './checkout-status';

const none = { purchase: null, schedules: new Map<string, string>() };

describe('응답 유실 뒤 처리 여부 판정 (11-2C-2A 보완)', () => {
  it('유료 단일: 구매 기록 있으면 저장된 일정으로, 없으면 미구매', () => {
    expect(classifyCheckout({ kind: 'single', packId: 'p' }, { purchase: { scheduleId: 's1' }, schedules: new Map() })).toEqual({ status: 'done', href: '/schedule/s1' });
    expect(classifyCheckout({ kind: 'single', packId: 'p' }, none)).toEqual({ status: 'not_found' });
  });

  it('무료 단일: 그 루틴 일정이 있으면 저장됨', () => {
    expect(classifyCheckout({ kind: 'free', packId: 'bathroom-corners' }, { purchase: null, schedules: new Map([['bathroom-corners', 's9']]) })).toEqual({
      status: 'done',
      href: '/schedule/s9',
    });
    expect(classifyCheckout({ kind: 'free', packId: 'bathroom-corners' }, none)).toEqual({ status: 'not_found' });
  });

  it('묶음 구매: 구매 기록 기준', () => {
    expect(classifyCheckout({ kind: 'bundle', packId: 'bundle-first-weekend' }, { purchase: { scheduleId: null }, schedules: new Map() })).toEqual({
      status: 'done',
      href: '/schedule?bundle=bundle-first-weekend&done=bought',
    });
    expect(classifyCheckout({ kind: 'bundle', packId: 'bundle-first-weekend' }, none)).toEqual({ status: 'not_found' });
  });

  it('0P 재적용: 전부 생김 = 완료, 하나도 없음 = 미적용, 일부만 = 불명확', () => {
    const input = { kind: 'reapply' as const, packId: 'b', expected: ['washer-drum', 'drain-deep'] };
    expect(classifyCheckout(input, { purchase: null, schedules: new Map([['washer-drum', 'a'], ['drain-deep', 'b']]) }).status).toBe('done');
    expect(classifyCheckout(input, none).status).toBe('not_found');
    expect(classifyCheckout(input, { purchase: null, schedules: new Map([['washer-drum', 'a']]) }).status).toBe('unknown');
  });

  it('가격 변경 안내에 확인 가격과 지금 가격', () => {
    expect(priceChangedMessage(500, 700)).toBe('확인한 가격(500P)과 지금 가격(700P)이 달라 구매하지 않았어요. 차감도 없어요. 바뀐 가격을 확인하고 다시 확정해 주세요.');
  });
});
