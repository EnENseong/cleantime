import { withClient, type QueryResult } from '../supabase/session-query';
import type { ReviewInput } from './review-form';

/** M01 심사 대기 한 줄 (운영자 RLS: 신청된 팩만 보인다) */
export interface PendingReview {
  id: string;
  title: string;
  conditionLabel: string;
  pricePoints: number | null;
  submittedAt: string | null;
  revision: number;
}

interface PendingRow {
  id: string;
  title: string;
  condition_label: string;
  price_points: number | null;
  submitted_at: string | null;
  revision: number;
}

/** 심사 중인 팩, 먼저 신청한 순 */
export function listPendingReviews(): Promise<QueryResult<PendingReview[]>> {
  return withClient('심사 대기 목록', async (c) => {
    const { data, error } = await c
      .from('creator_packs')
      .select('id,title,condition_label,price_points,submitted_at,revision')
      .eq('status', 'in_review')
      .order('submitted_at', { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as PendingRow[]).map((r) => ({
      id: r.id,
      title: r.title,
      conditionLabel: r.condition_label,
      pricePoints: r.price_points,
      submittedAt: r.submitted_at,
      revision: r.revision,
    }));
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
