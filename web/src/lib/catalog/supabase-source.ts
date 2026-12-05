import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PackNameRow, PackRow } from './rows';

export interface SupabaseConfig {
  url: string;
  key: string;
}

// 10회차: 공개 역할이 읽을 수 있는 열만(상세 출처 source_note·원 제작자는 열 권한이 없다)
const PACK_FIELDS =
  'id,title,summary,category,condition_label,price_points,cycle_days,sort_order,is_demo_content,theme,image_path,preview_supplies,supply_count,step_count';
const DETAIL_SELECT = `${PACK_FIELDS},pack_areas(id,name,description,sort_order),pack_supplies(area_id,sort_order,supplies(id,name,purpose,criteria,shop_url,shop_label)),pack_steps(area_id,step_no,body)`;
const LIST_SELECT = `${PACK_FIELDS},pack_areas(id)`;

export class CatalogFetchError extends Error {}

/** 11-2F-1 내 일정 목록·달력용: 이름과 부위 이름만 한 번에(본문·이미지·출처 없음) */
export async function fetchPackNameRows(client: SupabaseClient, ids: readonly string[]): Promise<PackNameRow[]> {
  const { data, error } = await client
    .from('packs')
    .select('id,title,pack_areas(id,name,sort_order)')
    .in('id', [...ids])
    .eq('status', 'approved');
  if (error) throw new CatalogFetchError(`팩 이름 조회 실패: ${error.message}`);
  return data ?? [];
}

/** 비회원(공개 키) 권한의 읽기 전용 클라이언트. 세션을 저장하지 않는다 */
export function publicClient(config: SupabaseConfig, fetchImpl?: typeof fetch): SupabaseClient {
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: fetchImpl ? { fetch: fetchImpl } : undefined,
  });
}

/** 승인된 팩 목록(무료·유료). 목록은 요약 필드만 쓴다. RLS도 승인 상태만 허용하지만 조회 조건에도 명시한다 */
export async function fetchPackRows(client: SupabaseClient): Promise<PackRow[]> {
  const { data, error } = await client
    .from('packs')
    .select(LIST_SELECT)
    .eq('status', 'approved')
    .order('sort_order', { ascending: true });
  if (error) throw new CatalogFetchError(`팩 목록 조회 실패: ${error.message}`);
  return (data ?? []) as unknown as PackRow[];
}

/**
 * 12-G-2: 공유·검색용 승인 팩 한 건. 목록과 같은 공개 열만 읽는다(본문·출처·이미지 서명 없음).
 * 공개 키 클라이언트로만 부른다.
 */
export async function fetchPackSummaryRow(client: SupabaseClient, id: string): Promise<PackRow | null> {
  const { data, error } = await client.from('packs').select(LIST_SELECT).eq('id', id).eq('status', 'approved').maybeSingle();
  if (error) throw new CatalogFetchError(`팩 요약 조회 실패: ${error.message}`);
  return (data as unknown as PackRow | null) ?? null;
}

/**
 * 승인된 팩 상세. 하위 행(부위·준비물·방법)은 RLS가 열람 가능할 때만(무료, 또는 이 클라이언트의 세션이 산 팩) 돌려준다.
 * 상세 출처는 같은 조건의 pack_source()로 받는다 — null이면 미리보기.
 * 클라이언트: 비회원은 공개 키, 로그인 회원은 세션 클라이언트(구매자 본문). 결과를 캐시하지 않는다.
 */
export async function fetchPackRow(client: SupabaseClient, id: string): Promise<PackRow | null> {
  const [{ data, error }, source] = await Promise.all([
    client.from('packs').select(DETAIL_SELECT).eq('id', id).eq('status', 'approved').maybeSingle(),
    client.rpc('pack_source', { p_pack: id }),
  ]);
  if (error) throw new CatalogFetchError(`팩 상세 조회 실패: ${error.message}`);
  if (source.error) throw new CatalogFetchError(`팩 출처 조회 실패: ${source.error.message}`);
  if (!data) return null;
  return { ...(data as unknown as PackRow), source_note: typeof source.data === 'string' ? source.data : null };
}

/**
 * 9회차: 승인된 팩의 대표 이미지(비공개 버킷, 공개 팩이 가리키는 파일만 누구나 읽기 허용)에
 * 요청마다 짧은 서명 주소를 만든다. 서명 주소는 저장하지 않는다. 실패하면 이미지 없이 보여 준다.
 */
export async function signPackImage(client: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await client.storage.from('pack-images').createSignedUrl(path, 60 * 10);
  return error ? null : (data?.signedUrl ?? null);
}

export interface BundlePartRows {
  items: { routine_id: string; device: string | null; sort_order: number }[];
  /** 구매자가 아니면 RLS가 0행을 돌려준다(D14: 작업 순서 원문은 구매자만) */
  steps: { step_no: number; day: string; routine_id: string | null; device: string | null; body: string }[];
}

/** 11회차 묶음 구성(공개)과 주말 작업 순서(구매자만). 클라이언트는 getPack과 같은 규칙(회원은 세션) */
export async function fetchBundleParts(client: SupabaseClient, id: string): Promise<BundlePartRows> {
  const [items, steps] = await Promise.all([
    client.from('pack_bundle_items').select('routine_id,device,sort_order').eq('bundle_id', id),
    client.from('pack_bundle_steps').select('step_no,day,routine_id,device,body').eq('bundle_id', id),
  ]);
  if (items.error) throw new CatalogFetchError(`묶음 구성 조회 실패: ${items.error.message}`);
  if (steps.error) throw new CatalogFetchError(`묶음 작업 순서 조회 실패: ${steps.error.message}`);
  return { items: items.data ?? [], steps: steps.data ?? [] } as BundlePartRows;
}
