'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { validateEmail, validateNewPassword, type NewPasswordErrors } from '@/lib/auth/form';
import { isCompleteOtp, isNetworkFailure, normalizeOtp, OTP_INCOMPLETE, retryAfterSeconds, sendFailureMessage } from '@/lib/auth/otp';
import { RECOVERY_COOKIE, RECOVERY_COOKIE_OPTIONS, parseRecoveryCookie, passwordChangedHref } from '@/lib/auth/recovery';
import { createDetachedSupabase } from '@/lib/supabase/detached';
import { createServerSupabase } from '@/lib/supabase/server';

/**
 * 12-L 비밀번호 재설정: 이메일 → 6자리 인증번호(recovery) → 새 비밀번호 → 로그인 화면.
 * 복구 세션은 일반 로그인 쿠키가 아니라 이 경로(/login/reset)에만 실리는 httpOnly 쿠키에 10분 동안만 둔다.
 * 그래서 인증 뒤에도 앱의 다른 화면에서는 로그인 상태가 아니고, 변경이 끝나면 세션을 모두 정리한다.
 */

const NO_CONFIG = '비밀번호 재설정 설정이 아직 준비되지 않았어요. 관리자에게 알려 주세요.';

export interface ResetSendResult {
  ok: boolean;
  email?: string;
  message?: string;
  fieldError?: string;
  wait?: number;
}

/** 재설정 인증번호 보내기. 가입 여부와 관계없이 같은 결과를 돌려준다(계정 유무를 드러내지 않음) */
export async function sendResetCodeAction(rawEmail: string): Promise<ResetSendResult> {
  const check = validateEmail(rawEmail);
  if (!check.ok) return { ok: false, fieldError: check.error };
  const supabase = createDetachedSupabase();
  if (!supabase) return { ok: false, message: NO_CONFIG };
  const { error } = await supabase.auth.resetPasswordForEmail(check.email);
  if (!error) return { ok: true, email: check.email };
  const code = isNetworkFailure(error) ? 'network' : error.code;
  const wait = retryAfterSeconds(error.message);
  console.error('[auth] 재설정 메일 실패:', code ?? error.status);
  return { ok: false, email: check.email, message: sendFailureMessage(code, wait), wait: wait ?? undefined };
}

export interface ResetVerifyResult {
  ok: boolean;
  code?: string;
  message?: string;
}

/** 복구 인증번호 확인. type 'recovery'는 복구 토큰만 받는다(가입 인증번호로는 통과하지 않는다) */
export async function verifyResetCodeAction(rawEmail: string, rawCode: string): Promise<ResetVerifyResult> {
  const check = validateEmail(rawEmail);
  const token = normalizeOtp(rawCode);
  if (!check.ok) return { ok: false, code: 'email', message: check.error };
  if (!isCompleteOtp(token)) return { ok: false, code: 'incomplete', message: OTP_INCOMPLETE };
  const supabase = createDetachedSupabase();
  if (!supabase) return { ok: false, code: 'config', message: NO_CONFIG };
  const { data, error } = await supabase.auth.verifyOtp({ email: check.email, token, type: 'recovery' });
  if (error || !data.session) {
    const code = isNetworkFailure(error) ? 'network' : (error?.code ?? 'no_session');
    console.error('[auth] 재설정 인증 실패:', code);
    return { ok: false, code };
  }
  const store = await cookies();
  store.set(RECOVERY_COOKIE, JSON.stringify({ a: data.session.access_token, r: data.session.refresh_token, e: check.email }), RECOVERY_COOKIE_OPTIONS);
  return { ok: true };
}

export interface ChangePasswordResult {
  ok: false;
  /** 'expired'면 인증부터 다시 */
  code: 'invalid' | 'expired' | 'same' | 'weak' | 'network' | 'failed';
  errors?: NewPasswordErrors;
  message?: string;
}

/** 새 비밀번호 저장. 복구 쿠키가 없으면(인증 안 함·만료) 바꾸지 않는다. 성공하면 세션을 정리하고 로그인 화면으로 */
export async function changePasswordAction(rawPassword: string, rawConfirm: string, rawNext: string | null): Promise<ChangePasswordResult> {
  const check = validateNewPassword(rawPassword, rawConfirm);
  if (!check.ok) return { ok: false, code: 'invalid', errors: check.errors };

  const store = await cookies();
  const recovery = parseRecoveryCookie(store.get(RECOVERY_COOKIE)?.value);
  if (!recovery) return { ok: false, code: 'expired', message: '인증 시간이 지났어요. 인증번호를 다시 받아 주세요.' };

  const supabase = createDetachedSupabase();
  if (!supabase) return { ok: false, code: 'failed', message: NO_CONFIG };
  const { error: sessionError } = await supabase.auth.setSession({ access_token: recovery.a, refresh_token: recovery.r });
  if (sessionError) {
    store.delete({ name: RECOVERY_COOKIE, path: RECOVERY_COOKIE_OPTIONS.path });
    if (isNetworkFailure(sessionError)) return { ok: false, code: 'network' };
    return { ok: false, code: 'expired', message: '인증 시간이 지났어요. 인증번호를 다시 받아 주세요.' };
  }
  const { error } = await supabase.auth.updateUser({ password: check.password });
  if (error) {
    if (isNetworkFailure(error)) return { ok: false, code: 'network' };
    console.error('[auth] 비밀번호 변경 실패:', error.code ?? error.status);
    if (error.code === 'same_password') return { ok: false, code: 'same', errors: { password: '지금 쓰는 비밀번호와 달라야 해요.' } };
    if (error.code === 'weak_password') return { ok: false, code: 'weak', errors: { password: '더 안전한 비밀번호를 써 주세요(흔한 비밀번호 제외).' } };
    return { ok: false, code: 'failed', message: '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }

  // 정리: 복구 세션을 포함해 이 계정의 모든 세션을 끝내고(다른 기기 포함), 이 브라우저의 쿠키도 지운다
  const { error: outError } = await supabase.auth.signOut({ scope: 'global' });
  if (outError) console.error('[auth] 재설정 뒤 세션 정리 실패:', outError.code ?? outError.status);
  store.delete({ name: RECOVERY_COOKIE, path: RECOVERY_COOKIE_OPTIONS.path });
  const cookieClient = await createServerSupabase();
  await cookieClient?.auth.signOut({ scope: 'local' });
  redirect(passwordChangedHref(rawNext));
}

/** ‘처음부터 다시’: 남은 복구 쿠키를 지운다 */
export async function abandonResetAction(): Promise<void> {
  const store = await cookies();
  store.delete({ name: RECOVERY_COOKIE, path: RECOVERY_COOKIE_OPTIONS.path });
}
