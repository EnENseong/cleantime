import {
  CATALOG_CATEGORIES,
  PACK_THEMES,
  type PackAccess,
  type PackArea,
  type CatalogCategory,
  type PackDetail,
  type PackStep,
  type PackSummary,
  type PackSupplyLink,
  type PackTheme,
  type Supply,
} from './types';

// Supabase(PostgREST) 응답 행의 모양. 시드 데이터도 같은 모양으로 만들어 같은 변환을 거친다.
export interface SupplyRow {
  id: string;
  name: string;
  purpose: string;
  criteria: string | null;
  shop_url: string | null;
  shop_label: string | null;
}

export interface PackRow {
  id: string;
  title: string;
  summary: string;
  category: string;
  condition_label: string;
  price_points: number;
  cycle_days: number | null;
  sort_order: number;
  /** 공개 열에서 빠졌다(10회차). 본문을 읽을 수 있을 때만 pack_source()로 채운다. 시드는 직접 갖는다 */
  source_note?: string | null;
  is_demo_content: boolean;
  preview_supplies?: string[] | null;
  supply_count?: number | null;
  step_count?: number | null;
  theme?: string | null;
  image_path?: string | null;
  pack_areas?: { id: string; name?: string; description?: string; sort_order?: number }[] | null;
  pack_supplies?: { area_id: string | null; sort_order: number; supplies: SupplyRow | null }[] | null;
  pack_steps?: { area_id: string | null; step_no: number; body: string }[] | null;
}

/** 내 일정이 쓰는 팩 이름 */
export interface PackNames {
  title: string;
  areas: { id: string; name: string }[];
}

export type PackNameRow = Pick<PackRow, 'id' | 'title' | 'pack_areas'>;

export function toPackNames(row: PackNameRow): PackNames {
  const areas = [...(row.pack_areas ?? [])].sort(bySortOrder).map((a) => ({ id: a.id, name: a.name ?? '' }));
  return { title: row.title, areas: areas.filter((a) => a.name) };
}

export class CatalogDataError extends Error {}

function fail(message: string): never {
  throw new CatalogDataError(`전시 데이터 형식이 올바르지 않습니다: ${message}`);
}

function isCategory(value: string): value is CatalogCategory {
  return (CATALOG_CATEGORIES as readonly string[]).includes(value);
}

/** 외부 구매처는 https 주소만 링크로 만든다 (javascript: 등 차단) */
export function safeShopUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function toSupply(row: SupplyRow): Supply {
  const url = safeShopUrl(row.shop_url);
  return {
    id: row.id,
    name: row.name,
    purpose: row.purpose,
    criteria: row.criteria,
    shop: url && row.shop_label ? { url, label: row.shop_label } : null,
  };
}

const bySortOrder = <T extends { sort_order?: number }>(a: T, b: T) => (a.sort_order ?? 0) - (b.sort_order ?? 0);

export function toPackSummary(row: PackRow): PackSummary {
  if (!row.id || !row.title) fail('팩 id·이름 누락');
  if (!isCategory(row.category)) fail(`알 수 없는 분류 ${row.category}`);
  if (!Number.isInteger(row.price_points) || row.price_points < 0) fail(`가격 ${row.price_points}`);
  if (row.cycle_days !== null && (!Number.isInteger(row.cycle_days) || row.cycle_days < 1)) {
    fail(`주기 ${row.cycle_days}`);
  }
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    conditionLabel: row.condition_label,
    pricePoints: row.price_points,
    cycleDays: row.cycle_days,
    areaCount: row.pack_areas?.length ?? 0,
    theme: (PACK_THEMES as readonly string[]).includes(row.theme ?? '') ? (row.theme as PackTheme) : null,
    previewSupplies: (row.preview_supplies ?? seedPreviewNames(row)).slice(0, 2),
    supplyCount: row.supply_count ?? new Set((row.pack_supplies ?? []).map((l) => l.supplies?.id)).size,
    stepCount: row.step_count ?? row.pack_steps?.length ?? 0,
  };
}

/** 미리보기 필드가 없는 행(시드)은 준비물 순서대로 앞의 두 이름 */
function seedPreviewNames(row: PackRow): string[] {
  const names = [...(row.pack_supplies ?? [])].sort(bySortOrder).map((l) => l.supplies?.name ?? '');
  return [...new Set(names.filter(Boolean))];
}

/** 무료이거나 출처를 받았으면(= DB가 본문 열람을 허용) 전체, 아니면 미리보기 */
export function accessOf(row: Pick<PackRow, 'price_points' | 'source_note'>): PackAccess {
  return row.price_points === 0 || typeof row.source_note === 'string' ? 'full' : 'preview';
}

export function toPackDetail(row: PackRow): PackDetail {
  const access = accessOf(row);
  if (access === 'preview') {
    // 방어: 미리보기에는 본문이 섞이지 않게 하위 행을 버린다(RLS도 0행을 돌려준다)
    return { ...toPackSummary(row), areas: [], supplies: [], steps: [], source: null, access,
             isDemoContent: row.is_demo_content, imagePath: row.image_path ?? null, imageUrl: null };
  }
  const areas: PackArea[] = [...(row.pack_areas ?? [])]
    .sort(bySortOrder)
    .map((a) => ({ id: a.id, name: a.name ?? fail('부위 이름 누락'), description: a.description ?? '' }));
  const areaIds = new Set(areas.map((a) => a.id));
  const checkArea = (areaId: string | null) => {
    if (areaId !== null && !areaIds.has(areaId)) fail(`없는 부위 ${areaId}`);
    return areaId;
  };
  const supplies: PackSupplyLink[] = [...(row.pack_supplies ?? [])].sort(bySortOrder).map((link) => ({
    areaId: checkArea(link.area_id),
    supply: toSupply(link.supplies ?? fail('준비물 누락')),
  }));
  const steps: PackStep[] = [...(row.pack_steps ?? [])]
    .sort((a, b) => a.step_no - b.step_no)
    .map((s) => ({ areaId: checkArea(s.area_id), stepNo: s.step_no, body: s.body }));
  return {
    ...toPackSummary(row),
    areas,
    supplies,
    steps,
    source: row.source_note ?? null,
    access,
    isDemoContent: row.is_demo_content,
    imagePath: row.image_path ?? null,
    imageUrl: null,
  };
}
