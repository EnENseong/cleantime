'use server';

import { refresh } from 'next/cache';
import { isISODate } from '@/lib/date';
import type { Due, MoveAsk, MoveReply } from '@/lib/member/move';
import { getMyDue, moveMySchedule } from '@/lib/member/schedules';
import { getSessionUser } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isCount = (n: unknown, min: number) => Number.isInteger(n) && (n as number) >= min;

function validAsk(id: unknown, ask: MoveAsk): boolean {
  return (
    typeof id === 'string' &&
    UUID.test(id) &&
    typeof ask?.request === 'string' &&
    UUID.test(ask.request) &&
    isCount(ask.roundNo, 1) &&
    isCount(ask.version, 0) &&
    (ask.to === null || (typeof ask.to === 'string' && isISODate(ask.to)))
  );
}

/**
 * 날짜 변경과 실행 취소(to가 null). 허용 날짜·취소 시간·소유자는 DB가 정한다.
 * 화면은 응답의 예정일로 바뀐다. 그사이 완료돼 회차가 다를 때만 화면 전체를 다시 읽는다.
 */
export async function moveDueAction(scheduleId: string, ask: MoveAsk): Promise<MoveReply> {
  if (!validAsk(scheduleId, ask)) return { status: 'failed' };
  if (!(await getSessionUser())) return { status: 'login' };
  const result = await moveMySchedule(scheduleId, ask);
  if (!result.ok) return { status: result.reason };
  if (result.data.status === 'changed' && result.data.due.roundNo !== ask.roundNo) refresh();
  return result.data;
}

/** 응답을 잃은 변경이 저장됐는지 예정일만 읽는다 */
export async function readDueAction(scheduleId: string): Promise<Due | null> {
  const result = await getMyDue(scheduleId);
  return result.ok ? result.data : null;
}
