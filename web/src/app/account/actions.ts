'use server';

import { redirect } from 'next/navigation';
import { CATALOG_HOME } from '@/lib/routes';
import { createServerSupabase } from '@/lib/supabase/server';

/** 로그아웃하면 공개 전시관으로 (11-2A: 이미 서비스를 아는 사람이라 랜딩이 아닌 전시관 유지) */
export async function signOutAction(): Promise<void> {
  const supabase = await createServerSupabase();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) console.error('[auth] 로그아웃 실패:', error.code ?? error.message);
  }
  redirect(CATALOG_HOME);
}
