'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { DECISION_MESSAGES, parseDecisionForm, validateDecision, type DecisionErrors } from '@/lib/creator/apply-form';
import { reviewApplication } from '@/lib/creator/applications';
import { getSessionRole } from '@/lib/auth/role';

/** M04 폼 결과 */
export interface DecisionState {
  errors?: DecisionErrors;
  message?: string;
  seq?: number;
}

const FAILED = '처리하지 못했어요. 신청은 그대로 대기 중이에요. 다시 누르면 이미 처리됐는지 먼저 확인해요.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 제작자 신청 승인·반려. 화면이 연 신청 행 ID를 보낸다 — 그 행이 이미 결정됐으면 DB가 결과만 돌려주고,
 * 같은 회원의 새 차수에는 옮겨 붙지 않는다. 처리되면 서버 데이터로 다시 그린다.
 */
export async function reviewCreatorAction(_prev: DecisionState, formData: FormData): Promise<DecisionState> {
  const seq = Date.now();
  const id = String(formData.get('applicationId') ?? '');
  const input = parseDecisionForm(formData);
  if (!UUID.test(id) || !input) return { message: FAILED, seq };

  const session = await getSessionRole();
  if (!session || session.role !== 'admin') return { message: '운영자 계정으로 다시 로그인해 주세요.', seq };

  const errors = validateDecision(input);
  if (Object.keys(errors).length > 0) return { errors, seq };

  const result = await reviewApplication(id, input.decision, input.reason, input.checks);
  if (!result.ok) return { message: FAILED, seq };
  const out = result.data;
  switch (out.status) {
    case 'approved':
    case 'rejected':
      refresh();
      return { seq };
    case 'already':
      // 이미 결정된 신청: 지금 누른 결정은 적용하지 않고, 같은 신청의 현재 결과(새 차수가 있으면 그 안내 포함)를 다시 연다
      redirect(`/admin/creators/${id}?already=1`);
    case 'refused':
      if (out.reason === 'checks_required') return { errors: { checks: DECISION_MESSAGES.checks }, seq };
      if (out.reason === 'role_changed') return { message: '이 회원의 역할이 이미 바뀌어 승인하지 않았어요. 신청은 그대로 대기 중이에요.', seq };
      return { errors: { reason: out.reason === 'reason_too_long' ? DECISION_MESSAGES.reasonTooLong : DECISION_MESSAGES.reasonRequired }, seq };
  }
}
