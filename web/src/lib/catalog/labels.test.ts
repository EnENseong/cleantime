import { describe, expect, it } from 'vitest';
import { filterHref, filterPacks, parseTheme } from './labels';
describe('9회차 전시 테마 필터', () => {
  const base = { summary: '', conditionLabel: '', pricePoints: 0, cycleDays: 30, areaCount: 0, previewSupplies: [], supplyCount: 0, stepCount: 0 };
  const list = [
    { ...base, id: 'a', title: 'A', category: 'washer' as const, theme: 'overdue' as const },
    { ...base, id: 'b', title: 'B', category: 'washer' as const, theme: null },
    { ...base, id: 'c', title: 'C', category: 'drain' as const, theme: 'overdue' as const },
  ];

  it('테마와 기기 조건을 함께 적용, 테마 없는 팩은 모든 테마에서만', () => {
    expect(filterPacks(list, { category: null, theme: null }).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(filterPacks(list, { category: null, theme: 'overdue' }).map((p) => p.id)).toEqual(['a', 'c']);
    expect(filterPacks(list, { category: 'washer', theme: 'overdue' }).map((p) => p.id)).toEqual(['a']);
  });

  it('주소 값 해석과 필터 링크(둘 다 유지)', () => {
    expect(parseTheme('overdue')).toBe('overdue');
    expect(parseTheme('summer')).toBeNull();
    expect(filterHref({ category: 'washer', theme: 'overdue' })).toBe('/packs?theme=overdue&category=washer#list');
    expect(filterHref({ category: null, theme: null })).toBe('/packs#list');
  });
});
