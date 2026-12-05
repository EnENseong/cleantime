'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import type { AgreeState } from '@/app/studio/terms-actions';
import { loginHref } from '@/lib/auth/redirect';
import { getSessionRole } from '@/lib/auth/role';
import { becomeCreator } from '@/lib/creator/applications';
import { TERMS_CHANGED, TERMS_REQUIRED, WELCOME_PATH } from '@/lib/creator/terms';

const FAILED = '전환하지 못했어요. 다시 누르면 이미 제작자가 됐는지 먼저 확인해요.';

/**
 * A04 제작자로 시작하기(12-J). 사용자는 로그인 세션으로만 정하고(폼에 ID를 받지 않는다) 동의 시각은 DB가 정한다.
 * 전환되면(또는 이미 제작자면) 제작 공간으로 이동한다. 포인트는 지급하지 않는다.
 */
export async function becomeCreatorAction(_prev: AgreeState, formData: FormData): Promise<AgreeState> {
  const seq = Date.now();
  const session = await getSessionRole();
  if (!session) redirect(loginHref('/account/creator'));
  if (session.role === 'creator') redirect('/studio');
  if (session.role !== 'user') redirect('/account');
  if (formData.get('agree') !== 'on') return { error: TERMS_REQUIRED, seq };

  const result = await becomeCreator(true, String(formData.get('termsVersion') ?? ''));
  if (!result.ok) return { formError: FAILED, seq };
  switch (result.data.status) {
    case 'switched':
      redirect(WELCOME_PATH);
    case 'already':
      redirect('/studio');
    case 'not_user':
      redirect('/account');
    case 'terms_changed':
      refresh();
      return { formError: TERMS_CHANGED, seq };
    case 'refused':
      return { error: TERMS_REQUIRED, seq };
  }
}
