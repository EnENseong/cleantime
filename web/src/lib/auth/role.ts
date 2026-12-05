import { redirect } from 'next/navigation';
import { createServerSupabase, type SessionUser } from '../supabase/server';
import { loginHref } from './redirect';

export type Role = 'user' | 'creator' | 'admin';

const ROLES: readonly Role[] = ['user', 'creator', 'admin'];

/** A03 접근 권한 화면 */
export const FORBIDDEN_PATH = '/forbidden';

export interface SessionRole {
  user: SessionUser;
  role: Role;
}

/**
 * 서명이 검증된 세션 + profiles의 역할(R08). 역할을 못 읽으면 가장 낮은 권한(user)으로 본다.
 * 화면 분기용이며, 실제 쓰기 권한은 DB 함수(is_creator)가 다시 확인한다.
 */
export async function getSessionRole(): Promise<SessionRole | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const user = { id: data.claims.sub, email: typeof data.claims.email === 'string' ? data.claims.email : null };
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const role = ROLES.includes(profile?.role as Role) ? (profile!.role as Role) : 'user';
  return { user, role };
}

/** 제작자 화면(C01–C03) 입구: 비회원은 로그인 후 같은 주소로, 제작자가 아니면 A03 */
export async function requireCreator(from: string): Promise<SessionRole> {
  const session = await getSessionRole();
  if (!session) redirect(loginHref(from));
  if (session.role !== 'creator') redirect(FORBIDDEN_PATH);
  return session;
}

/** 운영자 화면(M01·M02) 입구: 비회원은 로그인 후 같은 주소로, 운영자가 아니면 A03. DB 심사 함수도 다시 확인한다 */
export async function requireAdmin(from: string): Promise<SessionRole> {
  const session = await getSessionRole();
  if (!session) redirect(loginHref(from));
  if (session.role !== 'admin') redirect(FORBIDDEN_PATH);
  return session;
}
