import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { decideRoute } from './lib/auth/routing';
import { supabasePublicConfig } from './lib/supabase/config';

/**
 * 모든 페이지 요청 전에:
 * 1) Supabase 세션 쿠키를 갱신하고 (만료 토큰 재발급)
 * 2) 세션에 따라 첫 화면·보호 경로·로그인 화면을 분기한다.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = supabasePublicConfig();
  let signedIn = false;

  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    });
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
  }

  const decision = decideRoute(request.nextUrl.pathname, request.nextUrl.search, signedIn);
  if (decision.type === 'next') return response;

  const redirect = NextResponse.redirect(new URL(decision.to, request.url));
  // 갱신된 세션 쿠키와 캐시 금지 헤더를 리디렉션 응답에도 옮긴다
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  response.headers.forEach((value, key) => {
    if (/^(cache-control|expires|pragma)$/i.test(key)) redirect.headers.set(key, value);
  });
  return redirect;
}

export const config = {
  // 정적 파일·이미지·인증 콜백(자체 처리)·검색엔진 파일(robots·sitemap·manifest, 12-G-2)은 제외
  matcher: ['/((?!_next/static|_next/image|favicon.ico|auth/callback|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
