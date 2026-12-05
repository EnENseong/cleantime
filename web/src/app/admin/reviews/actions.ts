'use server';

import { refresh } from 'next/cache';
import { errorsFromDb, parseReviewForm, validateReview, type ReviewErrors } from '@/lib/admin/review-form';
import { reviewPack } from '@/lib/admin/reviews';
import { getSessionRole } from '@/lib/auth/role';
import { isPackId } from '@/lib/studio/packs';

/** M02 폼 결과. 입력은 폼(비제어 입력)에 그대로 남는다 */
export interface ReviewState {
  errors?: ReviewErrors;
  /** 폼 위 안내 (오래된 탭·유료 보류·실패) */
  message?: string;
  /** 새 제출본을 다시 열어야 하는 경우 */
  reopen?: boolean;
  seq?: number;
}

const FAILED = '처리하지 못했어요. 신청은 그대로 심사 중이에요. 잠시 후 다시 눌러 주세요.';

/**
 * 승인·반려. 화면이 열었던 신청 차수를 함께 보낸다 — DB가 지금 심사 중인 차수인지, 이미 결정됐는지 확인한다.
 * 처리되면 화면을 서버 데이터로 다시 그려(refresh) 결과와 다음 행동을 보여 준다.
 */
export async function reviewAction(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const seq = Date.now();
  const id = formData.get('packId');
  const revision = Number(formData.get('revision'));
  const input = parseReviewForm(formData);
  if (!isPackId(id) || !Number.isInteger(revision) || revision < 1 || !input) return { message: FAILED, seq };

  const session = await getSessionRole();
  if (!session || session.role !== 'admin') return { message: '운영자 계정으로 다시 로그인해 주세요.', seq };

  const errors = validateReview(input);
  if (Object.keys(errors).length > 0) return { errors, seq };

  const result = await reviewPack(id, revision, input);
  if (!result.ok) return { message: FAILED, seq };
  const out = result.data;
  switch (out.status) {
    case 'approved':
    case 'rejected':
      refresh();
      return { seq };
    case 'paid_hold':
      // 방어: DB에 유료 보류가 남아 있으면(10-C 미적용) 상태를 바꾸지 않고 알린다
      return { message: '유료 승인이 아직 열리지 않았어요. 심사 중으로 그대로 둬요.', seq };
    case 'refused':
      return { errors: errorsFromDb(out.message) ?? {}, message: errorsFromDb(out.message) ? undefined : FAILED, seq };
    case 'already':
      return {
        message:
          out.currentRevision > revision
            ? `${revision}차 신청은 이미 ${out.decision === 'approved' ? '승인' : '반려'}됐고, 제작자가 ${out.currentRevision}차로 다시 신청했어요. 새 제출본을 열어 확인해 주세요.`
            : `이 신청은 이미 ${out.decision === 'approved' ? '승인' : '반려'}됐어요. 다시 열어 현재 결과를 확인해 주세요.`,
        reopen: true,
        seq,
      };
    case 'stale':
      return { message: `지금 심사할 신청은 ${out.currentRevision}차예요. 새 제출본을 열어 확인해 주세요.`, reopen: true, seq };
  }
}
