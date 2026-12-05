'use server';

import { isISODate } from '@/lib/date';
import type { LogPage } from '@/lib/member/calendar';
import { listMyCompletions, type MemberResult } from '@/lib/member/schedules';

/** 달력이 아직 읽지 않은 완료 기록만 읽는다(첫 조회 실패 뒤 다시 시도, 아주 오래된 기간). 로그인이 풀렸으면 RLS가 막는다 */
export async function readCompletionsAction(before: string | null): Promise<MemberResult<LogPage>> {
  if (before !== null && (typeof before !== 'string' || !isISODate(before))) return { ok: false };
  return listMyCompletions(before);
}
