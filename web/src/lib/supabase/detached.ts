import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabasePublicConfig } from './config';

/**
 * 12-L: 쿠키에 세션을 남기지 않는 서버 전용 클라이언트(공개 키).
 * - 인증번호 메일 발송(가입·재전송·비밀번호 재설정): 링크용 PKCE 값을 쿠키에 쓰지 않는다
 * - 비밀번호 재설정: 복구 세션을 일반 로그인 쿠키로 만들지 않고 이 요청 안에서만 쓴다
 */
export function createDetachedSupabase(): SupabaseClient | null {
  const config = supabasePublicConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' },
  });
}
