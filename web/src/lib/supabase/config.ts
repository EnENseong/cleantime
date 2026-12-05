export interface SupabasePublicConfig {
  url: string;
  key: string;
}

/** 공개(publishable/anon) 키 설정. 비밀(service_role) 키는 앱에서 쓰지 않는다 */
export function supabasePublicConfig(env: Record<string, string | undefined> = process.env): SupabasePublicConfig | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url?.startsWith('https://') && key ? { url, key } : null;
}
