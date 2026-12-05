'use server';

import { refresh } from 'next/cache';
import { getSessionRole } from '@/lib/auth/role';
import { APPLY_MESSAGES } from '@/lib/creator/apply-form';
import { agreeTerms } from '@/lib/creator/applications';

export interface AgreeState {
  error?: string;
  formError?: string;
  seq?: number;
}

/**
 * C01·C02 기존 제작자의 약관 동의. 동의 시각은 DB가 정한다. 성공(또는 이미 동의)하면 같은 화면을 다시 그려
 * 동의 안내 대신 원래 화면(목록·편집기)이 나온다.
 */
export async function agreeTermsAction(_prev: AgreeState, formData: FormData): Promise<AgreeState> {
  const seq = Date.now();
  const session = await getSessionRole();
  if (!session || session.role !== 'creator') return { formError: '제작자 계정으로 다시 로그인해 주세요.', seq };
  const agreed = formData.get('agree') === 'on';
  if (!agreed) return { error: APPLY_MESSAGES.termsRequired, seq };

  const result = await agreeTerms(true, String(formData.get('termsVersion') ?? ''));
  if (!result.ok) return { formError: '동의를 저장하지 못했어요. 잠시 후 다시 눌러 주세요.', seq };
  switch (result.data.status) {
    case 'agreed':
    case 'already':
      refresh();
      return { seq };
    case 'terms_changed':
      refresh();
      return { formError: '약관이 새 버전으로 바뀌었어요. 바뀐 약관을 읽고 다시 동의해 주세요.', seq };
    case 'refused':
      return { error: APPLY_MESSAGES.termsRequired, seq };
  }
}
