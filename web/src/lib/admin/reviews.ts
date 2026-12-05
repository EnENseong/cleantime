import { withClient, type QueryResult } from '../supabase/session-query';
import type { PackCategory, PackTheme } from '../catalog/types';
import { IMAGE_BUCKET } from '../studio/packs';
import type { ReviewInput } from './review-form';

/** M01 심사 목록 탭: 대기(심사 중)·승인(공개 중)·반려 */
export const REVIEW_TABS = ['in_review', 'approved', 'rejected'] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];
export const parseReviewTab = (v: unknown): ReviewTab => (REVIEW_TABS as readonly unknown[]).includes(v) ? (v as ReviewTab) : 'in_review';

/** M01 한 줄 (운영자 RLS: 신청된 팩만 보인다) */
export interface PendingReview {
  id: string;
  title: string;
  conditionLabel: string;
  category: PackCategory | null;
  pricePoints: number | null;
  submittedAt: string | null;
  updatedAt: string;
  revision: number;
  /** 작성자 구분용 짧은 표시(제작자 UID 앞 8자리). 이름·이메일은 운영자에게도 보여 주지 않는다 */
  ownerTag: string;
  /** 대표 이미지(비공개 버킷 짧은 서명 주소) */
  imageUrl: string | null;
  rejectReason: string | null;
  publicPackId: string | null;
}

interface ReviewRow {
  id: string;
  title: string;
  condition_label: string;
  category: PackCategory | null;
  price_points: number | null;
  submitted_at: string | null;
  updated_at: string;
  revision: number;
  owner_id: string;
  image_path: string | null;
  reject_reason: string | null;
  public_pack_id: string | null;
}

export interface ReviewBoard {
  tab: ReviewTab;
  counts: Record<ReviewTab, number>;
  rows: PendingReview[];
}

const LIST_LIMIT = 50;

/** 탭별 건수 + 고른 탭의 줄(대기는 먼저 요청한 순, 승인·반려는 최근 처리 순). 이미지 서명은 한 번에 */
export function listReviews(tab: ReviewTab): Promise<QueryResult<ReviewBoard>> {
  return withClient('심사 목록', async (c) => {
    const count = async (status: ReviewTab) => {
      const { count: n, error } = await c.from('creator_packs').select('id', { count: 'exact', head: true }).eq('status', status);
      if (error) throw new Error(error.message);
      return n ?? 0;
    };
    const [inReview, approved, rejected, list] = await Promise.all([
      count('in_review'),
      count('approved'),
      count('rejected'),
      c
        .from('creator_packs')
        .select('id,title,condition_label,category,price_points,submitted_at,updated_at,revision,owner_id,image_path,reject_reason,public_pack_id')
        .eq('status', tab)
        .order(tab === 'in_review' ? 'submitted_at' : 'updated_at', { ascending: tab === 'in_review' })
        .limit(LIST_LIMIT),
    ]);
    if (list.error) throw new Error(list.error.message);
    const rows = (list.data ?? []) as ReviewRow[];
    const paths = rows.map((r) => r.image_path).filter((p): p is string => Boolean(p));
    const signed = paths.length ? (await c.storage.from(IMAGE_BUCKET).createSignedUrls(paths, 60 * 10)).data ?? [] : [];
    const urlOf = (path: string | null) => (path ? (signed.find((x) => x.path === path)?.signedUrl ?? null) : null);
    return {
      tab,
      counts: { in_review: inReview, approved, rejected },
      rows: rows.map((r) => ({
        id: r.id,
        title: r.title,
        conditionLabel: r.condition_label,
        category: r.category,
        pricePoints: r.price_points,
        submittedAt: r.submitted_at,
        updatedAt: r.updated_at,
        revision: r.revision,
        ownerTag: r.owner_id.slice(0, 8),
        imageUrl: urlOf(r.image_path),
        rejectReason: r.reject_reason,
        publicPackId: r.public_pack_id,
      })),
    };
  });
}

/** M02 이 팩의 지난 심사 기록(차수별 결정·사유·테마), 최신부터 */
export interface PastReview {
  revision: number;
  decision: 'approved' | 'rejected';
  reason: string | null;
  theme: PackTheme | null;
  decidedAt: string;
}

export function listPackReviews(packId: string): Promise<QueryResult<PastReview[]>> {
  return withClient('지난 심사 기록', async (c) => {
    const { data, error } = await c
      .from('creator_pack_reviews')
      .select('revision,decision,reason,theme,decided_at')
      .eq('pack_id', packId)
      .order('revision', { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as { revision: number; decision: 'approved' | 'rejected'; reason: string | null; theme: PackTheme | null; decided_at: string }[]).map(
      (r) => ({ revision: r.revision, decision: r.decision, reason: r.reason, theme: r.theme, decidedAt: r.decided_at }),
    );
  });
}

export type ReviewOutcome =
  | { status: 'approved'; publicPackId: string }
  | { status: 'rejected' }
  | { status: 'already'; decision: 'approved' | 'rejected'; publicPackId: string | null; currentRevision: number; packStatus: string }
  | { status: 'stale'; currentRevision: number; packStatus: string }
  | { status: 'paid_hold' }
  | { status: 'refused'; message: string };

type Rpc = {
  status?: string;
  decision?: 'approved' | 'rejected';
  public_pack_id?: string | null;
  current_revision?: number;
  pack_status?: string;
} | null;

/** 업무상 거절(사유·테마·항목 누락 등)은 오류가 아니라 refused로 돌려준다 */
const REFUSALS = ['reason_required', 'theme_required', 'checks_required', 'incomplete'];

/** M02 승인·반려: DB 함수 하나(행 잠금·차수 확인·재검사·공개본 저장이 한 트랜잭션) */
export function reviewPack(id: string, revision: number, input: ReviewInput): Promise<QueryResult<ReviewOutcome>> {
  return withClient('심사 처리', async (c): Promise<ReviewOutcome> => {
    const { data, error } = await c.rpc('review_creator_pack', {
      p_id: id,
      p_revision: revision,
      p_decision: input.decision,
      p_reason: input.decision === 'rejected' ? input.reason : null,
      p_theme: input.decision === 'approved' ? input.theme : null,
      p_checks: input.checks,
    });
    if (error) {
      if (REFUSALS.some((m) => error.message.includes(m))) return { status: 'refused', message: error.message };
      throw new Error(error.message);
    }
    const out = data as Rpc;
    switch (out?.status) {
      case 'approved':
        return { status: 'approved', publicPackId: out.public_pack_id ?? '' };
      case 'rejected':
        return { status: 'rejected' };
      case 'paid_hold':
        return { status: 'paid_hold' };
      case 'already':
        return {
          status: 'already',
          decision: out.decision ?? 'rejected',
          publicPackId: out.public_pack_id ?? null,
          currentRevision: out.current_revision ?? 0,
          packStatus: out.pack_status ?? '',
        };
      case 'stale':
        return { status: 'stale', currentRevision: out.current_revision ?? 0, packStatus: out.pack_status ?? '' };
      default:
        throw new Error('심사 결과 형식이 올바르지 않음');
    }
  });
}
