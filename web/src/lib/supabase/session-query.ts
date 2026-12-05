import type { SupabaseClient } from '@supabase/supabase-js';
import { createServerSupabase } from './server';

export type QueryResult<T> = { ok: true; data: T } | { ok: false };

/**
 * 회원 세션으로만 읽고 쓴다(RLS·DB 함수가 소유자를 확인). 캐시하지 않는다 — 사용자별 데이터가 섞이지 않게
 * 요청마다 세션 쿠키로 새 클라이언트를 만든다. 실패는 로그만 남기고 { ok: false }로 돌려준다.
 */
export async function withClient<T>(label: string, task: (c: SupabaseClient) => Promise<T>): Promise<QueryResult<T>> {
  const client = await createServerSupabase();
  if (!client) return { ok: false };
  try {
    return { ok: true, data: await task(client) };
  } catch (error) {
    console.error(`[db] ${label} 실패:`, error instanceof Error ? error.message : error);
    return { ok: false };
  }
}
