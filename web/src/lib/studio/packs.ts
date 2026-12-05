import type { PackCategory, PackTheme } from '../catalog/types';
import { withClient, type QueryResult } from '../supabase/session-query';
import type { SupplyInput } from './pack-form';

/** R07 검토 상태 (이번 회차의 전이는 draft → in_review) */
export type PackStatus = 'draft' | 'in_review' | 'approved' | 'rejected';

export interface CreatorPackSummary {
  id: string;
  title: string;
  status: PackStatus;
  updatedAt: string;
  submittedAt: string | null;
  /** 9회차: 신청 차수(첫 신청 1, 재신청마다 +1). 초안은 0 */
  revision: number;
  /** 최근 반려 사유 (반려 상태일 때) */
  rejectReason: string | null;
  theme: PackTheme | null;
  /** 승인되어 공개된 팩 ID (/packs/{id}) */
  publicPackId: string | null;
  priceIsPaid: boolean;
}

export interface CreatorPack extends CreatorPackSummary {
  summary: string;
  category: PackCategory | null;
  conditionLabel: string;
  pricePoints: number | null;
  cycleDays: number | null;
  sourceNote: string;
  imagePath: string | null;
  /** 소유자만 열 수 있는 짧은 서명 주소 (비공개 버킷) */
  imageUrl: string | null;
  supplies: SupplyInput[];
  steps: string[];
  /** 작성자 구분용(UID 앞 8자리) — 운영자 심사 화면에서 같은 제작자의 요청을 알아보는 데만 쓴다 */
  ownerTag: string;
}

export const IMAGE_BUCKET = 'pack-images';
const SIGNED_SECONDS = 60 * 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isPackId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);

const SUMMARY = 'id,title,status,updated_at,submitted_at,revision,reject_reason,theme,public_pack_id,price_points';
const DETAIL = `${SUMMARY},owner_id,summary,category,condition_label,cycle_days,source_note,image_path,creator_pack_supplies(position,name,purpose,criteria),creator_pack_steps(position,body)`;

interface SummaryRow {
  id: string;
  title: string;
  status: PackStatus;
  updated_at: string;
  submitted_at: string | null;
  revision: number;
  reject_reason: string | null;
  theme: PackTheme | null;
  public_pack_id: string | null;
  price_points: number | null;
}

interface DetailRow extends SummaryRow {
  owner_id: string;
  summary: string;
  category: PackCategory | null;
  condition_label: string;
  cycle_days: number | null;
  source_note: string;
  image_path: string | null;
  creator_pack_supplies: (SupplyInput & { position: number })[] | null;
  creator_pack_steps: { position: number; body: string }[] | null;
}

const toSummary = (r: SummaryRow): CreatorPackSummary => ({
  id: r.id,
  title: r.title,
  status: r.status,
  updatedAt: r.updated_at,
  submittedAt: r.submitted_at,
  revision: r.revision,
  rejectReason: r.reject_reason,
  theme: r.theme,
  publicPackId: r.public_pack_id,
  priceIsPaid: (r.price_points ?? 0) > 0,
});

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

export function toCreatorPack(r: DetailRow, imageUrl: string | null): CreatorPack {
  return {
    ...toSummary(r),
    summary: r.summary,
    category: r.category,
    conditionLabel: r.condition_label,
    pricePoints: r.price_points,
    cycleDays: r.cycle_days,
    sourceNote: r.source_note,
    imagePath: r.image_path,
    imageUrl,
    ownerTag: r.owner_id.slice(0, 8),
    // DB가 돌려주는 하위 행 순서는 정해져 있지 않다 → position으로 다시 맞춘다
    supplies: [...(r.creator_pack_supplies ?? [])].sort(byPosition).map(({ name, purpose, criteria }) => ({ name, purpose, criteria })),
    steps: [...(r.creator_pack_steps ?? [])].sort(byPosition).map((s) => s.body),
  };
}

/** C01: 본인 팩만 (RLS). 최근 수정 순 */
export function listMyPacks(): Promise<QueryResult<CreatorPackSummary[]>> {
  return withClient('내 팩 목록', async (c) => {
    const { data, error } = await c.from('creator_packs').select(SUMMARY).order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as SummaryRow[]).map(toSummary);
  });
}

/** 초안·반려본만 제작자가 편집할 수 있다 (DB 함수·Storage 정책과 같은 규칙) */
export const isEditable = (status: PackStatus) => status === 'draft' || status === 'rejected';

/**
 * C02·C03·M02: 팩 한 건. RLS가 보이는 범위를 정한다 — 제작자는 본인 팩, 운영자는 신청된 팩.
 * 없거나 권한이 없으면 null.
 */
export function getMyPack(id: string): Promise<QueryResult<CreatorPack | null>> {
  if (!isPackId(id)) return Promise.resolve({ ok: true, data: null });
  return withClient('내 팩 조회', async (c) => {
    const { data, error } = await c.from('creator_packs').select(DETAIL).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = data as DetailRow;
    const signed = row.image_path ? await c.storage.from(IMAGE_BUCKET).createSignedUrl(row.image_path, SIGNED_SECONDS) : null;
    return toCreatorPack(row, signed?.data?.signedUrl ?? null);
  });
}

export type SaveOutcome = { status: 'saved' } | { status: 'locked'; packStatus: PackStatus };
export type SubmitOutcome =
  | { status: 'submitted' | 'already' }
  | { status: 'locked'; packStatus: PackStatus }
  | { status: 'invalid'; missing: string[] };

type Rpc = { status?: string; pack_status?: PackStatus; missing?: string[] } | null;

/** 임시 저장 (DB 함수가 역할·소유자·초안 상태를 확인하고 행을 잠근다) */
export function saveMyPack(id: string, payload: object): Promise<QueryResult<SaveOutcome>> {
  return withClient('팩 임시 저장', async (c) => {
    const { data, error } = await c.rpc('save_creator_pack', { p_id: id, p_draft: payload });
    if (error) throw new Error(error.message);
    const out = data as Rpc;
    if (out?.status === 'saved') return { status: 'saved' };
    if (out?.status === 'locked' && out.pack_status) return { status: 'locked', packStatus: out.pack_status };
    throw new Error('저장 결과 형식이 올바르지 않음');
  });
}

/** 전시 신청: 저장 + 필수 확인 + 심사 중 전환 (한 트랜잭션). 이미 심사 중이면 already */
export function submitMyPack(id: string, payload: object): Promise<QueryResult<SubmitOutcome>> {
  return withClient('전시 신청', async (c) => {
    const { data, error } = await c.rpc('submit_creator_pack', { p_id: id, p_draft: payload });
    if (error) throw new Error(error.message);
    const out = data as Rpc;
    if (out?.status === 'submitted' || out?.status === 'already') return { status: out.status };
    if (out?.status === 'locked' && out.pack_status) return { status: 'locked', packStatus: out.pack_status };
    if (out?.status === 'invalid') return { status: 'invalid', missing: out.missing ?? [] };
    throw new Error('신청 결과 형식이 올바르지 않음');
  });
}

import { IMAGE_MAX_BYTES, IMAGE_TYPES } from './pack-form';

export { IMAGE_MAX_BYTES, IMAGE_TYPES };

export type ImageOutcome = { status: 'saved'; url: string | null } | { status: 'locked' };

/**
 * 대표 이미지: 새 파일을 <owner>/<pack>/<임의 이름>으로 올리고(Storage 정책: 본인 초안만) → 경로를 붙이고 →
 * 이전 파일을 지운다. 중간에 실패하면 이미 붙어 있던 이미지와 나머지 초안은 그대로다.
 * file이 null이면 이미지를 뗀다.
 */
export function setMyPackImage(ownerId: string, id: string, file: File | null): Promise<QueryResult<ImageOutcome>> {
  return withClient('대표 이미지 저장', async (c) => {
    const bucket = c.storage.from(IMAGE_BUCKET);
    const path = file ? `${ownerId}/${id}/${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}` : null;
    if (file && path) {
      const up = await bucket.upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error(up.error.message);
    }
    const { data, error } = await c.rpc('set_creator_pack_image', { p_id: id, p_path: path });
    const out = data as { status?: string; previous?: string | null } | null;
    if (error || out?.status !== 'saved') {
      if (path) await bucket.remove([path]);
      if (out?.status === 'locked') return { status: 'locked' };
      throw new Error(error?.message ?? '이미지 결과 형식이 올바르지 않음');
    }
    if (out.previous && out.previous !== path) await bucket.remove([out.previous]);
    const signed = path ? await bucket.createSignedUrl(path, SIGNED_SECONDS) : null;
    return { status: 'saved', url: signed?.data?.signedUrl ?? null };
  });
}
