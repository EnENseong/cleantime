import { CATEGORY_LABELS, filterPacks } from './labels';
import { bundleRoutineIds, DEVICE_LABELS, DEVICES, type BundleItem, type Device } from './bundle';
import { PACK_CATEGORIES, type CatalogCategory, type PackCategory, type PackSummary, type PackTheme } from './types';

/**
 * 11-2A 전시관 배치: 묶음은 ‘무엇을 함께 받는지’ 설명하는 면으로, 개별 팩은 분류별 비교 행으로 나눈다.
 * 순서는 목록(정렬 순서)에서 처음 나온 분류 순을 따른다.
 */
export interface ShelfGroup {
  category: CatalogCategory;
  label: string;
  packs: PackSummary[];
}

export interface Shelf {
  bundles: PackSummary[];
  groups: ShelfGroup[];
}

export function arrangeShelf(list: readonly PackSummary[]): Shelf {
  const bundles = list.filter((p) => p.category === 'bundle');
  const singles = list.filter((p) => p.category !== 'bundle');
  const order = [...new Set(singles.map((p) => p.category))];
  const groups = order.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    packs: singles.filter((p) => p.category === category),
  }));
  return { bundles, groups };
}

export function priceCounts(list: readonly PackSummary[]): { free: number; paid: number } {
  const paid = list.filter((p) => p.pricePoints > 0).length;
  return { free: list.length - paid, paid };
}

/** 묶음의 구성 한 줄: 공통 루틴은 이름, 기기마다 다른 루틴은 ‘드럼/통돌이 중 하나’로 */
export interface BundleLine {
  title: string;
  /** 구성 루틴의 분류(기기별 항목은 첫 선택지의 분류) */
  category: CatalogCategory;
  /** 기기별 항목이면 고를 수 있는 기기와 루틴 이름 */
  choices: { device: Device; title: string }[] | null;
}

/**
 * 공개 구성(pack_bundle_items)과 전시 목록의 이름으로 ‘무엇이 담기는지’를 만든다.
 * 목록에 없는(비공개) 루틴은 건너뛴다. 구성 정보가 없으면 빈 배열(화면은 일반 설명만).
 */
export function bundleLines(items: readonly BundleItem[], list: readonly PackSummary[]): BundleLine[] {
  const packOf = (id: string) => list.find((p) => p.id === id) ?? null;
  const titleOf = (id: string) => packOf(id)?.title ?? null;
  const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
  const lines: BundleLine[] = [];
  let deviceLineAdded = false;
  for (const item of sorted) {
    if (item.device === null) {
      const routine = packOf(item.routineId);
      if (routine) lines.push({ title: routine.title, category: routine.category, choices: null });
      continue;
    }
    if (deviceLineAdded) continue;
    const choices = DEVICES.flatMap((device) => {
      const id = bundleRoutineIds(sorted.filter((i) => i.device !== null), device)[0];
      const title = id ? titleOf(id) : null;
      return title ? [{ device, title }] : [];
    });
    if (choices.length) {
      const first = sorted.find((i) => i.device === choices[0].device);
      lines.push({
        title: choices.map((c) => DEVICE_LABELS[c.device].replace(' 세탁기', '')).join('·') + ' 세탁조 중 하나',
        category: (first && packOf(first.routineId)?.category) || 'washer',
        choices,
      });
      deviceLineAdded = true;
    }
  }
  return lines;
}

/**
 * 11-2A 구현 2 · 전시관 장소 탐색. 기존 분류(?category=)를 사람이 닦는 ‘장소’ 이름으로 보여 준다(DB 변경 없음).
 * 순서 = 상단 주 탐색 순서(전체 다음).
 */
export const PLACE_ORDER: readonly PackCategory[] = ['bathroom', 'washer', 'bedding', 'drain'];

export const PLACE_LABELS: Record<PackCategory, string> = {
  bathroom: '화장실 구석',
  washer: '세탁기',
  bedding: '침구',
  drain: '주방 배수구',
};

export interface PlaceCounts {
  /** 전체 = 공개 묶음까지 포함한 수 */
  all: number;
  /** 장소 = 그 장소의 단일 팩 수(묶음은 장소에 넣지 않는다) */
  byPlace: Record<PackCategory, number>;
}

/** 상단 장소 숫자. 테마가 걸려 있으면 그 테마 안에서 센다(누른 뒤 결과 수와 같게) */
export function placeCounts(list: readonly PackSummary[], theme: PackTheme | null): PlaceCounts {
  const byPlace = Object.fromEntries(
    PACK_CATEGORIES.map((c) => [c, filterPacks(list, { category: c, theme }).length]),
  ) as Record<PackCategory, number>;
  return { all: filterPacks(list, { category: null, theme }).length, byPlace };
}

/** 묶음 홍보 면은 기본 전체 목록(장소·테마 없음)에서만 둔다. 그 밖에서는 묶음도 일반 결과 행으로 */
export function showsBundlePromo(filter: { category: PackCategory | null; theme: PackTheme | null }): boolean {
  return filter.category === null && filter.theme === null;
}

/**
 * 묶음 구성 한 줄(11-2A 구현 2). 공개 구성을 확인했을 때만 개수를 말하고 ‘없는 일정만 추가’를 붙인다.
 * 구성을 못 읽었으면 null → 화면은 팩 자체 소개(summary)를 쓴다(확인되지 않은 개수를 단정하지 않는다).
 */
export function bundleComposition(lines: readonly BundleLine[]): string | null {
  if (lines.length === 0) return null;
  // 전시관 위 장소 이름과 같게(세탁기·침구·주방 배수구)
  const names = [...new Set(lines.map((l) => (l.category === 'bundle' ? CATEGORY_LABELS.bundle : PLACE_LABELS[l.category])))].join('·');
  return `${names} 루틴 ${lines.length}개 구성 · 없는 일정만 추가`;
}

/**
 * 가격 옆 조건. 이 묶음의 개별 가이드는 무료이고, 일부 루틴을 이미 담아도 묶음 가격은 같다
 * (모두 담겨 있으면 U04에서 0P·구매 없음 — 그 판정은 구매 화면이 한다)
 */
export function bundlePriceNote(): string {
  return '이 묶음의 개별 가이드는 무료예요. 일부 루틴을 이미 담아도 묶음 가격은 같아요.';
}

/** 묶음이 유료로 주는 것: 장보기 한 목록 + 주말 작업 순서 */
export const BUNDLE_VALUE = {
  title: '장보기 한 목록과 주말 작업 순서',
  body: '구성 루틴의 준비물을 장보기 한 목록으로 합치고, 주말에 할 작업 순서를 드려요.',
} as const;

