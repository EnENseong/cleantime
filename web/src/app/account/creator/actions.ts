'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { getSessionRole } from '@/lib/auth/role';
import { validateApply, type ApplyErrors } from '@/lib/creator/apply-form';
import { applyCreator } from '@/lib/creator/applications';

/** A04 폼 결과. 입력은 화면(클라이언트 상태)이 그대로 들고 있다 */
export interface ApplyState {
  errors?: ApplyErrors;
  formError?: string;
  seq?: number;
}

const FAILED = '신청하지 못했어요. 입력은 그대로예요. 다시 누르면 이미 접수됐는지 먼저 확인하고, 신청이 두 건 생기지 않아요.';

/**
 * 제작자 신청·재신청. 신청자는 로그인 세션으로만 정한다(폼에 사용자 ID를 받지 않는다).
 * 문장·동의는 여기서 한 번, DB 함수가 다시 확인한다. 접수되면(처음이든 이미 대기 중이든) 내 계정으로.
 */
export async function applyCreatorAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const seq = Date.now();
  const session = await getSessionRole();
  if (!session) redirect(loginHref('/account/creator'));
  if (session.role !== 'user') redirect('/account');

  const pitch = String(formData.get('pitch') ?? '');
  const agreed = formData.get('agree') === 'on';
  const termsVersion = String(formData.get('termsVersion') ?? '');
  const basedOn = Number(formData.get('basedOn'));
  const errors = validateApply({ pitch, agreed });
  if (Object.keys(errors).length > 0) return { errors, seq };
  if (!Number.isInteger(basedOn) || basedOn < 0) return { formError: FAILED, seq };

  const result = await applyCreator(pitch, agreed, termsVersion, basedOn);
  if (!result.ok) return { formError: FAILED, seq };
  const out = result.data;
  switch (out.status) {
    case 'submitted':
    case 'exists':
      redirect('/account?applied=1');
    case 'not_user':
      redirect('/account');
    case 'stale':
      refresh();
      return { formError: '그사이 신청 상태가 바뀌었어요. 화면을 다시 불러왔으니 최신 결과를 확인해 주세요.', seq };
    case 'terms_changed':
      refresh();
      return { formError: '약관이 새 버전으로 바뀌었어요. 바뀐 약관을 읽고 다시 동의해 주세요.', errors: { terms: '바뀐 약관에 다시 동의해 주세요.' }, seq };
    case 'refused':
      return { errors: validateApply({ pitch: out.reason === 'pitch_required' ? '' : pitch, agreed: out.reason !== 'terms_required' }), seq };
  }
}
