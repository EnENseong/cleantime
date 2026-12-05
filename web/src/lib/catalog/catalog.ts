import { toPackDetail, toPackNames, toPackSummary, type PackNames } from './rows';
import { seedFreePackRow, seedFreePackRows } from './seed-source';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchBundleParts, fetchPackNameRows, fetchPackRow, fetchPackRows, fetchPackSummaryRow, publicClient, signPackImage, type SupabaseConfig } from './supabase-source';
import { parseDevice, type BundleItem, type BundleStep } from './bundle';
import type { PackDetail, PackSummary } from './types';

export type CatalogSourceKind = 'supabase' | 'seed' | 'seed-empty' | 'seed-error';

export interface CatalogSource {
  kind: CatalogSourceKind;
  /** 검토 영역에 보여 줄 설명 */
  note: string;
  supabase?: SupabaseConfig;
}

const PACK_ID = /^[a-z0-9-]{1,64}$/;

type Env = Record<string, string | undefined>;

/**
 * 데이터 출처 결정.
 * - CATALOG_SOURCE=seed-empty|seed-error|seed: 검증용 강제 지정 (서버 전용)
 * - NEXT_PUBLIC_SUPABASE_URL + 공개 키가 있으면 Supabase
 * - 없으면 같은 시드 데이터 (Supabase 미연결 표시)
 */
export function resolveCatalogSource(env: Env = process.env): CatalogSource {
  const forced = env.CATALOG_SOURCE;
  if (forced === 'seed-empty') return { kind: 'seed-empty', note: '검증용: 공개 팩 0건' };
  if (forced === 'seed-error') return { kind: 'seed-error', note: '검증용: 조회 실패' };
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (forced !== 'seed' && url?.startsWith('https://') && key) {
    return { kind: 'supabase', note: `Supabase 연결 (${new URL(url).host})`, supabase: { url, key } };
  }
  return { kind: 'seed', note: 'Supabase 미연결 · 로컬 시드 데이터(supabase/seed.sql과 같은 내용)' };
}

export type CatalogResult<T> =
  | { ok: true; data: T; source: CatalogSource }
  | { ok: false; message: string; source: CatalogSource };

const USER_ERROR = '전시 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

async function run<T>(source: CatalogSource, task: () => Promise<T>): Promise<CatalogResult<T>> {
  try {
    if (source.kind === 'seed-error') throw new Error('검증용 강제 실패');
    return { ok: true, data: await task(), source };
  } catch (error) {
    console.error('[catalog] 조회 실패:', error);
    return { ok: false, message: USER_ERROR, source };
  }
}

/** 승인된 팩 목록(무료·유료 요약). 누구에게나 같은 내용이라 공개 키로 읽는다 */
export function listPacks(source: CatalogSource = resolveCatalogSource()): Promise<CatalogResult<PackSummary[]>> {
  return run(source, async () => {
    if (source.kind === 'seed-empty') return [];
    const rows = source.supabase ? await fetchPackRows(publicClient(source.supabase)) : seedFreePackRows();
    return rows.map(toPackSummary);
  });
}

/**
 * 공개 팩 상세. 공개되지 않았거나 없는 팩이면 data가 null.
 * viewer: 로그인한 회원의 세션 클라이언트(구매한 유료 팩의 본문을 받는다). 없으면 공개 키 → 유료는 미리보기.
 */
export function getPack(
  id: string,
  source: CatalogSource = resolveCatalogSource(),
  viewer: SupabaseClient | null = null,
): Promise<CatalogResult<PackDetail | null>> {
  return run(source, async () => {
    if (!PACK_ID.test(id) || source.kind === 'seed-empty') return null;
    const client = source.supabase ? (viewer ?? publicClient(source.supabase)) : null;
    const row = client ? await fetchPackRow(client, id) : seedFreePackRow(id);
    if (!row) return null;
    const pack = toPackDetail(row);
    const imageUrl = client && pack.imagePath ? await signPackImage(client, pack.imagePath) : null;
    return { ...pack, imageUrl };
  });
}

/**
 * 12-G-2 공유·검색용 팩 요약. 세션 없이 공개 키로만 읽으므로 구매 여부와 상관없이 누구에게나 같은 값이다.
 * 공개되지 않았거나 없는 팩이면 data가 null.
 */
export function getPackShareSummary(
  id: string,
  source: CatalogSource = resolveCatalogSource(),
): Promise<CatalogResult<PackSummary | null>> {
  return run(source, async () => {
    if (!PACK_ID.test(id) || source.kind === 'seed-empty') return null;
    const row = source.supabase ? await fetchPackSummaryRow(publicClient(source.supabase), id) : seedFreePackRow(id);
    return row ? toPackSummary(row) : null;
  });
}

/** 여러 공개 팩의 이름·부위 이름을 한 번에 읽는다. 공개가 끝난 팩은 결과에 없다 */
export function getPackNames(
  ids: readonly string[],
  source: CatalogSource = resolveCatalogSource(),
): Promise<CatalogResult<ReadonlyMap<string, PackNames>>> {
  return run(source, async () => {
    const valid = ids.filter((id) => PACK_ID.test(id));
    if (valid.length === 0 || source.kind === 'seed-empty') return new Map();
    const rows = source.supabase
      ? await fetchPackNameRows(publicClient(source.supabase), valid)
      : seedFreePackRows().filter((row) => valid.includes(row.id));
    return new Map(rows.map((row) => [row.id, toPackNames(row)]));
  });
}

export interface BundleParts {
  items: BundleItem[];
  /** 구매자가 아니면 빈 배열 */
  steps: BundleStep[];
}

/**
 * 11회차 묶음 구성·작업 순서. 시드(미연결)에는 운영 묶음이 없어 빈 구성.
 * viewer: 로그인 회원의 세션 클라이언트(구매자만 작업 순서를 받는다). 결과를 캐시하지 않는다.
 */
export function getBundleParts(
  id: string,
  source: CatalogSource = resolveCatalogSource(),
  viewer: SupabaseClient | null = null,
): Promise<CatalogResult<BundleParts>> {
  return run(source, async () => {
    if (!PACK_ID.test(id) || !source.supabase) return { items: [], steps: [] };
    const rows = await fetchBundleParts(viewer ?? publicClient(source.supabase), id);
    const items = rows.items.map((i) => ({ routineId: i.routine_id, device: parseDevice(i.device), sortOrder: i.sort_order }));
    const steps = rows.steps
      .filter((s) => s.day === 'sat' || s.day === 'sun')
      .map((s) => ({ stepNo: s.step_no, day: s.day as BundleStep['day'], routineId: s.routine_id, device: parseDevice(s.device), body: s.body }));
    return { items, steps };
  });
}
