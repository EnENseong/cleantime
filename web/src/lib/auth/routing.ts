import { MEMBER_HOME } from '../routes';
import { loginHref, resolveNext, withRestoreMarker } from './redirect';

export type RouteDecision = { type: 'next' } | { type: 'redirect'; to: string };

/** 로그인해야 열리는 개인 화면 (3회차 예시 일정 /demo/schedule은 공개 검토용). 8회차: 제작 공간 /studio, 9회차: 운영자 심사 /admin */
const PROTECTED = ['/schedule', '/account', '/studio', '/admin'] as const;

/** 6회차 U04 일정 등록 (/packs/{id}/apply)도 회원 전용 */
const APPLY_PATH = /^\/packs\/[^/]+\/apply\/?$/;

export function isProtectedPath(pathname: string): boolean {
  return APPLY_PATH.test(pathname) || PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * 세션에 따른 첫 화면·보호 경로 분기 (proxy에서 사용).
 * - `/`: 회원은 내 일정, 비회원은 그대로 첫 방문 랜딩(11-2A, 이전에는 전시관으로 보냄)
 * - 보호 경로를 비회원이 열면 로그인으로, 로그인 뒤 원래 화면으로 복귀
 * - 회원이 로그인 화면을 열면 복귀 주소(없으면 내 일정)로
 */
export function decideRoute(pathname: string, search: string, signedIn: boolean): RouteDecision {
  // 허용 목록에 맞지 않은 복귀 주소는 Supabase가 Site URL(/)로 돌려보낸다. 코드가 실려 오면 콜백으로 넘긴다
  if (pathname === '/' && new URLSearchParams(search).has('code')) return { type: 'redirect', to: `/auth/callback${search}` };
  if (pathname === '/') return signedIn ? { type: 'redirect', to: MEMBER_HOME } : { type: 'next' };
  if (!signedIn && isProtectedPath(pathname)) {
    return { type: 'redirect', to: loginHref(`${pathname}${search}`) };
  }
  if (signedIn && pathname === '/login') {
    const next = new URLSearchParams(search).get('next');
    return { type: 'redirect', to: withRestoreMarker(resolveNext(next)) };
  }
  return { type: 'next' };
}
