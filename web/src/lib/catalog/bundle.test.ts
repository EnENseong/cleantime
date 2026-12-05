import { describe, expect, it } from 'vitest';
import {
  bundleApplyHref,
  bundleHref,
  bundleRoutineIds,
  bundleStepsFor,
  mergeShoppingList,
  parseDevice,
  planBundle,
  planCountText,
  type BundleItem,
} from './bundle';
import { toPackDetail } from './rows';
import { seedFreePackRow } from './seed-source';
import type { PackDetail } from './types';

const ITEMS: BundleItem[] = [
  { routineId: 'washer-drum', device: 'drum', sortOrder: 1 },
  { routineId: 'washer-top', device: 'top', sortOrder: 2 },
  { routineId: 'bedding-long', device: null, sortOrder: 3 },
  { routineId: 'drain-deep', device: null, sortOrder: 4 },
];

const seed = (id: string): PackDetail => toPackDetail(seedFreePackRow(id)!);
const ROUTINES = ['washer-drum', 'washer-top', 'bedding-long', 'drain-deep'].map(seed);
const shoppingOf = (device: 'drum' | 'top') =>
  mergeShoppingList(
    bundleRoutineIds(ITEMS, device).map((id) => {
      const p = ROUTINES.find((r) => r.id === id)!;
      return { title: p.title, supplies: p.supplies.map((l) => l.supply) };
    }),
  );

describe('묶음 구성 · 기기 선택', () => {
  it('드럼은 드럼 세탁조 + 침구 + 배수구, 통돌이는 세탁조 한 행만 바뀐다', () => {
    expect(bundleRoutineIds(ITEMS, 'drum')).toEqual(['washer-drum', 'bedding-long', 'drain-deep']);
    expect(bundleRoutineIds(ITEMS, 'top')).toEqual(['washer-top', 'bedding-long', 'drain-deep']);
  });

  it('주소의 기기 값은 drum/top만, 나머지는 선택 안 함', () => {
    expect(parseDevice('drum')).toBe('drum');
    expect(parseDevice(['top', 'drum'])).toBe('top');
    expect(parseDevice('dryer')).toBeNull();
    expect(parseDevice(undefined)).toBeNull();
    expect(bundleHref('bundle-first-weekend', 'top')).toBe('/packs/bundle-first-weekend?device=top');
    expect(bundleApplyHref('bundle-first-weekend', 'drum', true)).toBe('/packs/bundle-first-weekend/apply?device=drum&reapply=1');
  });

  it('작업 순서는 공통 + 고른 기기 단계만, 번호 순', () => {
    const steps = [
      { stepNo: 3, day: 'sat' as const, routineId: 'washer-top', device: 'top' as const, body: 't' },
      { stepNo: 1, day: 'sat' as const, routineId: null, device: null, body: 'c' },
      { stepNo: 2, day: 'sat' as const, routineId: 'washer-drum', device: 'drum' as const, body: 'd' },
    ];
    expect(bundleStepsFor(steps, 'drum').map((s) => s.body)).toEqual(['c', 'd']);
    expect(bundleStepsFor(steps, 'top').map((s) => s.body)).toEqual(['c', 't']);
  });
});

describe('통합 장보기 (시드 기준)', () => {
  it('드럼 9종 · 통돌이 8종', () => {
    expect(shoppingOf('drum')).toHaveLength(9);
    expect(shoppingOf('top')).toHaveLength(8);
  });

  it('고무장갑은 한 줄 + 세탁조·배수구 쓰는 곳을 함께', () => {
    const gloves = shoppingOf('drum').find((l) => l.supply.id === 'rubber-gloves')!;
    expect(gloves.usedBy).toEqual(['드럼 세탁조·고무패킹 관리', '배수구 심층 세척']);
  });

  it('기기별 전용 세정제는 따로(드럼에는 통돌이용이 없다)', () => {
    const ids = shoppingOf('drum').map((l) => l.supply.id);
    expect(ids).toContain('drum-tub-cleaner');
    expect(ids).toContain('drain-cleaner');
    expect(ids).not.toContain('top-tub-cleaner');
    expect(shoppingOf('top').map((l) => l.supply.id)).toContain('top-tub-cleaner');
  });
});

describe('새로 추가 / 이미 있음 나누기', () => {
  const owned = (ids: string[]) => ids.map((routineId, i) => ({ id: `s${i}`, routineId, nextDueDate: '2027-01-01', cycleDays: 30 }));

  it.each([
    [[], 3, 0, '새로 추가 3개'],
    [['bedding-long'], 2, 1, '새로 추가 2개 · 이미 있는 일정 1개'],
    [['washer-drum', 'drain-deep'], 1, 2, '새로 추가 1개 · 이미 있는 일정 2개'],
    [['washer-drum', 'bedding-long', 'drain-deep'], 0, 3, '새로 추가 0개 · 이미 있는 일정 3개'],
  ])('보유 %j → 새 %i · 기존 %i', (have, n, k, text) => {
    const plan = planBundle(ITEMS, 'drum', ROUTINES, owned(have))!;
    expect(plan.newIds).toHaveLength(n);
    expect(plan.keptCount).toBe(k);
    expect(planCountText(plan)).toBe(text);
  });

  it('다른 기기 일정(통돌이)은 드럼 구성에서 보유로 세지 않는다', () => {
    const plan = planBundle(ITEMS, 'drum', ROUTINES, owned(['washer-top']))!;
    expect(plan.newIds).toEqual(['washer-drum', 'bedding-long', 'drain-deep']);
  });

  it('구성 루틴이 공개 목록에 없으면 null', () => {
    expect(planBundle(ITEMS, 'drum', ROUTINES.slice(1), [])).toBeNull();
  });
});
