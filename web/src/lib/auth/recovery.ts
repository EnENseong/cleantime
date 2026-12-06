import { safeNextPath } from './redirect';
import { OTP_TTL_MINUTES } from './otp';

/** 12-L: 비밀번호 재설정 화면 경로. 로그인 화면 아래에 두지만 proxy의 ‘회원은 /login에서 내보냄’ 대상이 아니다 */
export const RESET_PATH = '/login/reset';

/** 복구 세션을 담는 쿠키. 재설정 화면 경로에만 실리고 스크립트로 읽을 수 없다 */
export const RECOVERY_COOKIE = 'ct_recovery';
export const RECOVERY_COOKIE_OPTIONS = {
  path: RESET_PATH,
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge: OTP_TTL_MINUTES * 60,
};

export interface RecoveryCookie {
  a: string;
  r: string;
  e: string;
}

export function parseRecoveryCookie(raw: string | undefined): RecoveryCookie | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const { a, r, e } = value as Record<string, unknown>;
    return typeof a === 'string' && typeof r === 'string' && typeof e === 'string' && a && r ? { a, r, e } : null;
  } catch {
    return null;
  }
}

/** 재설정 화면 주소(복귀 주소만 싣는다. 이메일은 주소에 싣지 않는다) */
export function resetHref(next?: string | null): string {
  const safe = safeNextPath(next);
  return safe ? `${RESET_PATH}?next=${encodeURIComponent(safe).replaceAll('%2C', ',')}` : RESET_PATH;
}

/** 변경 완료 → 로그인 화면(같은 복귀 주소 + 완료 안내) */
export function passwordChangedHref(next: unknown): string {
  const params = new URLSearchParams();
  const safe = safeNextPath(next);
  if (safe) params.set('next', safe);
  params.set('notice', 'password_changed');
  return `/login?${params.toString().replaceAll('%2C', ',')}`;
}

