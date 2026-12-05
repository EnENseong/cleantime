import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import { supabasePublicConfig } from './config';

/**
 * 서버 컴포넌트·서버 액션·라우트 핸들러용 Supabase 클라이언트 (요청마다 새로 만든다).
 * 서버 컴포넌트에서는 쿠키를 쓸 수 없으므로 세션 갱신은 proxy가 맡는다.
 *
 * connection(): 링크 미리 불러오기(partialPrefetching) 단계는 쿠키는 읽을 수 있지만
 * Date.now()를 금지한다. getClaims()·getUser()는 토큰 만료를 Date.now()로 비교하므로
 * 세션 확인은 실제 요청 시점까지 미룬다(그 전에는 Suspense 대체 화면).
 */
export async function createServerSupabase(): Promise<SupabaseClient | null> {
  const config = supabasePublicConfig();
  if (!config) return null;
  await connection();
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // 서버 컴포넌트 렌더 중에는 쿠키를 쓸 수 없다 (proxy에서 갱신됨)
        }
      },
    },
  });
}

export interface SessionUser {
  id: string;
  email: string | null;
}

/** 서명이 검증된 토큰 클레임으로 현재 사용자를 확인한다. 없거나 실패하면 null */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === 'string' ? data.claims.email : null;
  return { id: data.claims.sub, email };
}
