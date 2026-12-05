import { loginHref, resolveNext, safeNextPath } from './redirect';

/** 인증 콜백이 어떤 흐름에서 왔는지 (오류 안내 문구를 고르기 위해) */
export type AuthFlow = 'google' | 'email';

/** 로그인 화면 상단 안내 */
export type AuthNoticeKind = 'confirm' | 'google_cancelled' | 'google_failed';

export const AUTH_NOTICE_TEXT: Record<AuthNoticeKind, string> = {
  confirm: '확인 링크로 바로 로그인하지 못했어요. 이메일과 비밀번호로 로그인해 주세요.',
  google_cancelled: 'Google 로그인을 취소했어요. 고른 곳은 그대로예요. 이메일로 로그인하거나 Google로 다시 시도할 수 있어요.',
  google_failed: 'Google 로그인을 마치지 못했어요. 고른 곳은 그대로예요. 잠시 후 Google로 다시 시도하거나 이메일로 로그인해 주세요.',
};

export function parseAuthNotice(raw: string | string[] | undefined): AuthNoticeKind | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value in AUTH_NOTICE_TEXT ? (value as AuthNoticeKind) : null;
}

/**
 * 이메일 확인 링크·Google 로그인이 돌아올 앱 주소.
 * 복귀 주소(next)를 같이 실어 보내 두 방식이 같은 선택으로 돌아오게 한다.
 */
export function authCallbackUrl(origin: string, next: unknown, flow: AuthFlow): string {
  const url = new URL('/auth/callback', origin);
  const safe = safeNextPath(next);
  if (safe) url.searchParams.set('next', safe);
  url.searchParams.set('flow', flow);
  return url.toString();
}

export type CallbackOutcome =
  | { type: 'exchange'; code: string; next: string }
  | { type: 'login'; to: string };

/**
 * 콜백 쿼리를 보고 다음 행동을 정한다.
 * - code가 있으면 세션으로 교환
 * - Google에서 취소(access_denied)·실패, 확인 링크 만료 등은 같은 복귀 주소를 들고 로그인 화면으로
 */
export function callbackOutcome(params: URLSearchParams): CallbackOutcome {
  const next = resolveNext(params.get('next'));
  const code = params.get('code');
  if (code && !params.get('error')) return { type: 'exchange', code, next };
  return { type: 'login', to: loginWithNotice(next, failureNotice(params)) };
}

export function failureNotice(params: URLSearchParams): AuthNoticeKind {
  if (params.get('flow') !== 'google') return 'confirm';
  const error = params.get('error');
  const code = params.get('error_code');
  return error === 'access_denied' || code === 'access_denied' ? 'google_cancelled' : 'google_failed';
}

/** 교환 실패처럼 코드는 있었지만 세션을 못 만든 경우 */
export function loginWithNotice(next: string, notice: AuthNoticeKind): string {
  const url = new URL(loginHref(next), 'http://app.invalid');
  url.searchParams.set('error', notice);
  return `${url.pathname}?${url.searchParams.toString().replaceAll('%2C', ',')}`;
}
