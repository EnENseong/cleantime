import { describe, expect, it } from 'vitest';
import { bundleValuesFrom, firstBundleError, parseBundleApply, parseIdList } from './bundle-apply';
import { toBundleOutcome } from './purchases';

const TODAY = '2026-11-30';

describe('묶음 U04 입력 검증', () => {
  it('새 항목마다 날짜·주기를 따로 받아 그대로 넘긴다', () => {
    const out = parseBundleApply(['washer-drum', 'drain-deep'], {
      'washer-drum': { firstDue: '2026-12-05', cycle: '28' },
      'drain-deep': { firstDue: '2026-12-06', cycle: '21' },
      'bedding-long': { firstDue: '', cycle: '' },
    }, TODAY);
    expect(out).toEqual({ ok: true, items: [
      { routineId: 'washer-drum', firstDue: '2026-12-05', cycleDays: 28 },
      { routineId: 'drain-deep', firstDue: '2026-12-06', cycleDays: 21 },
    ] });
  });

  it('한 칸 오류는 그 칸만, 첫 오류는 화면 순서(루틴 → 날짜 → 주기)', () => {
    const out = parseBundleApply(['washer-drum', 'drain-deep'], {
      'washer-drum': { firstDue: '2026-12-05', cycle: '' },
      'drain-deep': { firstDue: '2028-01-01', cycle: '0' },
    }, TODAY);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(Object.keys(out.errors)).toEqual(['washer-drum:cycle', 'drain-deep:firstDue', 'drain-deep:cycle']);
    expect(firstBundleError(out.errors, ['washer-drum', 'drain-deep'])).toBe('washer-drum:cycle');
  });

  it('이미 있는 항목(새 목록에 없음)은 검증하지 않는다', () => {
    expect(parseBundleApply([], { 'bedding-long': { firstDue: 'x', cycle: 'y' } }, TODAY)).toEqual({ ok: true, items: [] });
  });

  it('폼 읽기: due:{ID}·cycle:{ID}, ID 목록은 형식이 맞는 것만', () => {
    const fd = new FormData();
    fd.set('due:washer-drum', '2026-12-05');
    fd.set('cycle:washer-drum', '30');
    expect(bundleValuesFrom(fd, ['washer-drum', 'drain-deep'])).toEqual({
      'washer-drum': { firstDue: '2026-12-05', cycle: '30' },
      'drain-deep': { firstDue: '', cycle: '' },
    });
    expect(parseIdList('washer-drum, ,DROP;x,drain-deep,washer-drum')).toEqual(['washer-drum', 'drain-deep']);
  });
});

describe('묶음 DB 응답 → 화면 결과', () => {
  it('구매: 추가·유지 개수와 잔액', () => {
    expect(toBundleOutcome({ status: 'purchased', added: [{}, {}], kept: [{}], balance: 2000 }))
      .toEqual({ status: 'purchased', addedCount: 2, keptCount: 1, balance: 2000 });
  });

  it('전부 보유·이미 구매·구성 변경·부족', () => {
    expect(toBundleOutcome({ status: 'all_exist', kept: [] })).toEqual({ status: 'all_exist' });
    expect(toBundleOutcome({ status: 'exists' })).toEqual({ status: 'exists' });
    expect(toBundleOutcome({ status: 'changed', missing: [] })).toEqual({ status: 'changed' });
    expect(toBundleOutcome({ status: 'insufficient', balance: 2499, price: 2500, shortfall: 1 }))
      .toEqual({ status: 'insufficient', balance: 2499, price: 2500, shortfall: 1 });
    expect(() => toBundleOutcome({ status: 'weird' })).toThrow();
  });
});
