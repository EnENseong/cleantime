'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { resolveNext, safeNextPath, withRestoreMarker } from '@/lib/auth/redirect';
import { authErrorMessage, validateCredentials, validateEmail, type AuthFormState } from '@/lib/auth/form';
import { authCallbackUrl, loginWithNotice } from '@/lib/auth/oauth';
import { isCompleteOtp, isNetworkFailure, normalizeOtp, retryAfterSeconds, sendFailureMessage, OTP_INCOMPLETE } from '@/lib/auth/otp';
import { createDetachedSupabase } from '@/lib/supabase/detached';
import { createServerSupabase } from '@/lib/supabase/server';

const NO_CONFIG: AuthFormState = {
  status: 'error',
  fieldErrors: {},
  formError: '로그인 설정이 아직 준비되지 않았어요. 관리자에게 알려 주세요.',
};

/** 이메일·비밀번호 로그인. 성공하면 복귀 주소(팩이면 선택 포함, 없으면 내 일정)로 이동 */
export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const next = resolveNext(formData.get('next'));
  const check = validateCredentials(formData.get('email'), formData.get('password'), 'login');
  if (!check.ok) return check.state;

  const supabase = await createServerSupabase();
  if (!supabase) return NO_CONFIG;
  const { error } = await supabase.auth.signInWithPassword({ email: check.email, password: check.password });
  if (error?.code === 'email_not_confirmed') {
    // 12-L: 비밀번호가 맞는데 가입 인증만 남은 경우 → 새 인증번호를 보내고 같은 화면에서 입력받는다
    const sent = await sendSignupCode(check.email);
    return { status: 'confirm', fieldErrors: {}, email: check.email, unconfirmed: true, ...sent };
  }
  if (error) {
    console.error('[auth] 로그인 실패:', error.code ?? error.message);
    return { status: 'error', fieldErrors: {}, formError: authErrorMessage(isNetworkFailure(error) ? 'network' : error.code, 'login'), email: check.email };
  }
  redirect(withRestoreMarker(next));
}

/** 요청한 앱 주소. 확인 메일 링크가 이 앱의 /auth/callback으로 돌아오게 한다 */
async function appOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get('origin');
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/**
 * 가입(일반 사용자). 12-L: 메일 확인은 6자리 인증번호로 — 이 단계는 메일만 보내고 세션은 만들지 않는다.
 * 같은 화면에서 verifySignupAction으로 인증하면 로그인되고 복귀 주소(next)로 돌아간다.
 * 발송은 쿠키를 쓰지 않는 클라이언트로(링크용 PKCE 값을 남기지 않음). 확인 링크가 담긴 예전 메일을 위해
 * emailRedirectTo는 그대로 둔다.
 */
export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const next = safeNextPath(formData.get('next'));
  const check = validateCredentials(formData.get('email'), formData.get('password'), 'signup');
  if (!check.ok) return check.state;

  const supabase = createDetachedSupabase();
  if (!supabase) return NO_CONFIG;
  const { data, error } = await supabase.auth.signUp({
    email: check.email,
    password: check.password,
    options: { emailRedirectTo: authCallbackUrl(await appOrigin(), next, 'email') },
  });
  if (error) {
    const network = isNetworkFailure(error);
    console.error('[auth] 가입 실패:', network ? 'network' : (error.code ?? error.status));
    return { status: 'error', fieldErrors: {}, formError: authErrorMessage(network ? 'network' : error.code, 'signup'), email: check.email };
  }
  // 메일 확인을 끈 프로젝트라면 바로 세션이 온다(현재 설정은 켜짐). 그때는 쿠키 클라이언트로 다시 로그인한다
  if (data.session) {
    const cookieClient = await createServerSupabase();
    await cookieClient?.auth.signInWithPassword({ email: check.email, password: check.password });
    redirect(withRestoreMarker(resolveNext(next)));
  }
  return { status: 'confirm', fieldErrors: {}, email: check.email };
}

type SendResult = Pick<AuthFormState, 'sendError' | 'resendIn'>;

/** 가입 인증번호 다시 보내기. 계정 유무를 드러내지 않도록 성공·실패 문구는 계정과 무관하다 */
async function sendSignupCode(email: string): Promise<SendResult> {
  const supabase = createDetachedSupabase();
  if (!supabase) return { sendError: NO_CONFIG.formError };
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  if (!error) return {};
  const code = isNetworkFailure(error) ? 'network' : error.code;
  const wait = retryAfterSeconds(error.message);
  console.error('[auth] 인증번호 재발송 실패:', code ?? error.status);
  return { sendError: sendFailureMessage(code, wait), resendIn: wait ?? undefined };
}

export interface ResendResult {
  ok: boolean;
  message?: string;
  /** 다시 받기까지 기다릴 초 */
  wait?: number;
}

export async function resendSignupCodeAction(rawEmail: string): Promise<ResendResult> {
  const check = validateEmail(rawEmail);
  if (!check.ok) return { ok: false, message: check.error };
  const sent = await sendSignupCode(check.email);
  return sent.sendError ? { ok: false, message: sent.sendError, wait: sent.resendIn } : { ok: true };
}

export interface VerifyResult {
  ok: false;
  /** Supabase 오류 코드(문구는 화면이 보낸 시각과 함께 고른다) 또는 'incomplete'·'network' */
  code: string;
  message?: string;
}

/**
 * 가입 인증번호 확인 → 로그인 쿠키 → 복귀 주소. type 'signup'은 가입 확인 토큰만 받는다
 * (비밀번호 재설정 번호로는 가입 인증·로그인이 되지 않는다).
 */
export async function verifySignupAction(rawEmail: string, rawCode: string, rawNext: string | null): Promise<VerifyResult> {
  const check = validateEmail(rawEmail);
  const token = normalizeOtp(rawCode);
  if (!check.ok) return { ok: false, code: 'email', message: check.error };
  if (!isCompleteOtp(token)) return { ok: false, code: 'incomplete', message: OTP_INCOMPLETE };

  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false, code: 'config', message: NO_CONFIG.formError };
  const { data, error } = await supabase.auth.verifyOtp({ email: check.email, token, type: 'signup' });
  if (error || !data.session) {
    const code = isNetworkFailure(error) ? 'network' : (error?.code ?? 'no_session');
    console.error('[auth] 가입 인증 실패:', code);
    return { ok: false, code };
  }
  redirect(withRestoreMarker(resolveNext(rawNext)));
}

/**
 * ‘Google로 계속하기’. 이메일 입력과 무관하게 동작하고, 복귀 주소(next)만 들고 간다.
 * Supabase가 Google 동의 화면 주소를 돌려주면 그곳으로 보내고(PKCE 검증값은 쿠키에 저장),
 * 돌아올 때는 이메일 확인과 같은 /auth/callback에서 세션을 만든 뒤 같은 팩·선택으로 복귀한다.
 * 첫 가입은 일반 사용자(profiles 트리거), 같은 검증된 이메일의 기존 계정은 Supabase가 자동으로 연결한다.
 */
export async function signInWithGoogleAction(formData: FormData): Promise<void> {
  const next = resolveNext(formData.get('next'));
  const supabase = await createServerSupabase();
  if (!supabase) redirect(loginWithNotice(next, 'google_failed'));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: authCallbackUrl(await appOrigin(), safeNextPath(formData.get('next')), 'google') },
  });
  if (error || !data.url) {
    console.error('[auth] Google 로그인 시작 실패:', error?.code ?? error?.message ?? 'url 없음');
    redirect(loginWithNotice(next, 'google_failed'));
  }
  redirect(data.url);
}
