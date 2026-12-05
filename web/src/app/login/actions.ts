'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { resolveNext, safeNextPath, withRestoreMarker } from '@/lib/auth/redirect';
import { authErrorMessage, validateCredentials, type AuthFormState } from '@/lib/auth/form';
import { authCallbackUrl, loginWithNotice } from '@/lib/auth/oauth';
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
  if (error) {
    console.error('[auth] 로그인 실패:', error.code ?? error.message);
    return { status: 'error', fieldErrors: {}, formError: authErrorMessage(error.code, 'login'), email: check.email };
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
 * 가입(일반 사용자). 프로젝트에서 메일 확인이 켜져 있으면 확인 안내를 돌려주고,
 * 확인 링크는 /auth/callback?next=<복귀 주소>로 돌아와 같은 선택을 복원한다.
 */
export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const next = safeNextPath(formData.get('next'));
  const check = validateCredentials(formData.get('email'), formData.get('password'), 'signup');
  if (!check.ok) return check.state;

  const supabase = await createServerSupabase();
  if (!supabase) return NO_CONFIG;
  const { data, error } = await supabase.auth.signUp({
    email: check.email,
    password: check.password,
    options: { emailRedirectTo: authCallbackUrl(await appOrigin(), next, 'email') },
  });
  if (error) {
    console.error('[auth] 가입 실패:', error.code ?? error.message);
    return { status: 'error', fieldErrors: {}, formError: authErrorMessage(error.code, 'signup'), email: check.email };
  }
  if (data.session) redirect(withRestoreMarker(resolveNext(next)));
  return { status: 'confirm', fieldErrors: {}, email: check.email };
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
