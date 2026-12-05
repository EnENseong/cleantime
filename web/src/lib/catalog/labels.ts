import { PACK_CATEGORIES, PACK_THEMES, type CatalogCategory, type PackCategory, type PackSummary, type PackTheme } from './types';

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  washer: '세탁조',
  bedding: '침구',
  bathroom: '화장실',
  drain: '배수구',
  bundle: '묶음',
};

export function priceLabel(pricePoints: number): string {
  return pricePoints === 0 ? '무료' : `${pricePoints.toLocaleString('ko-KR')}P`;
}

/** 화장실처럼 등록할 때 정하는 팩은 ‘직접 설정’ */
export function cycleLabel(cycleDays: number | null): string {
  return cycleDays === null ? '직접 설정' : `${cycleDays}일마다`;
}

/** URL의 ?category= 값. 모르는 값이면 전체(null) */
export function parseCategory(raw: string | string[] | undefined): PackCategory | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (PACK_CATEGORIES as readonly string[]).includes(value ?? '') ? (value as PackCategory) : null;
}

export function filterByCategory(list: readonly PackSummary[], category: PackCategory | null): PackSummary[] {
  return category ? list.filter((p) => p.category === category) : [...list];
}

/** 9회차 전시 테마 이름 (와이어프레임) */
export const THEME_LABELS: Record<PackTheme, string> = {
  starter: '자취 입문',
  overdue: '미뤄둔 청소',
};

/** URL의 ?theme= 값. 모르는 값이면 전체(null) */
export function parseTheme(raw: string | string[] | undefined): PackTheme | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (PACK_THEMES as readonly string[]).includes(value ?? '') ? (value as PackTheme) : null;
}

export interface PackFilter {
  category: PackCategory | null;
  theme: PackTheme | null;
}

/** 테마와 기기 조건(분류) 필터를 함께 적용한다. 테마가 없는 시스템 팩은 ‘전체’ 테마에서만 보인다 */
export function filterPacks(list: readonly PackSummary[], { category, theme }: PackFilter): PackSummary[] {
  return filterByCategory(list, category).filter((p) => !theme || p.theme === theme);
}

/** 필터 링크 (둘 다 주소에 남겨 뒤로 가기로 복원) */
export function filterHref({ category, theme }: PackFilter): string {
  const q = new URLSearchParams();
  if (theme) q.set('theme', theme);
  if (category) q.set('category', category);
  const text = q.toString();
  return `/packs${text ? `?${text}` : ''}#list`;
}
