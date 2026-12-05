import { describe, expect, it } from 'vitest';
import { pointsText } from './apply';
import { summarizeSales, type Sale } from './purchases';

const sale = (n: number, price: number, credited = price - price / 5): Sale => ({
  purchaseId: `p${n}`, packId: 'creator-x', packTitle: '유료 팩', soldAt: '2026-11-29T05:00:00Z',
  pricePoints: price, feePoints: price / 5, creatorPoints: price - price / 5, creditedPoints: credited,
});

describe('10회차 C04 판매 합계', () => {
  it('0건이면 모두 0', () => {
    expect(summarizeSales([])).toEqual({ count: 0, price: 0, fee: 0, earning: 0, credited: 0 });
  });

  it('건별 기록을 그대로 더한다: 500P 1건 → 수수료 100P·수익 400P', () => {
    expect(summarizeSales([sale(1, 500)])).toEqual({ count: 1, price: 500, fee: 100, earning: 400, credited: 400 });
  });

  it('여러 건이어도 수수료 + 수익 = 판매액 (5P 단위라 나머지 없음)', () => {
    const total = summarizeSales([sale(1, 500), sale(2, 2500), sale(3, 5)]);
    expect(total).toEqual({ count: 3, price: 3005, fee: 601, earning: 2404, credited: 2404 });
    expect(total.fee + total.earning).toBe(total.price);
  });

  it('11-3A: 개편 전 판매(적립 0)와 새 판매(적립 400)를 나눠 더한다', () => {
    const total = summarizeSales([sale(1, 2500, 0), sale(2, 500)]);
    expect(total.earning).toBe(2400);
    expect(total.credited).toBe(400);
  });
});

describe('모의 포인트 표기', () => {
  it('천 단위 쉼표와 P', () => {
    expect(pointsText(0)).toBe('0P');
    expect(pointsText(4500)).toBe('4,500P');
  });
});
