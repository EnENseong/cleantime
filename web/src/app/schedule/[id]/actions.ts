'use server';

import { refresh } from 'next/cache';
import type { CheckSnapshot } from '@/lib/member/check-sync';
import { completeMySchedule, getMyScheduleRound, setMyStepCheck } from '@/lib/member/schedules';
import type { WriteProblem } from '@/lib/member/write-problem';
import { getSessionUser } from '@/lib/supabase/server';

/** 화면에 돌려줄 결과. 날짜는 화면이 서버 데이터를 다시 읽어 표시한다(refresh) */
export type RoundActionResult =
  | { ok: true; status: 'completed' | 'already' | 'done_today' | 'stale' | 'checked' }
  | { ok: false; reason: WriteProblem };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STEP_KEY = /^[a-z0-9-]{0,64}:\d{1,4}$/;

const validRound = (id: unknown, round: unknown): round is number =>
  typeof id === 'string' && UUID.test(id) && Number.isInteger(round) && (round as number) >= 1;

/**
 * R03: 오늘 청소 완료. 회차 번호만 보낸다 — 완료일·다음 예정일·소유자는 DB가 정한다.
 * 저장됐거나(completed) 이미 저장된 회차(already·done_today)면 화면을 서버 데이터로 다시 그려 결과를 보여 준다.
 */
export async function completeRoundAction(scheduleId: string, roundNo: number): Promise<RoundActionResult> {
  if (!validRound(scheduleId, roundNo)) return { ok: false, reason: 'failed' };
  if (!(await getSessionUser())) return { ok: false, reason: 'login' };
  const result = await completeMySchedule(scheduleId, roundNo);
  if (!result.ok) return result;
  refresh();
  return { ok: true, status: result.data.status };
}

/** R04: 현재 회차의 단계 체크. 회차가 이미 바뀌었으면(stale) 화면을 새 회차로 다시 그린다 */
export async function setStepCheckAction(
  scheduleId: string,
  roundNo: number,
  stepKey: string,
  checked: boolean,
): Promise<RoundActionResult> {
  if (!validRound(scheduleId, roundNo) || typeof stepKey !== 'string' || !STEP_KEY.test(stepKey) || typeof checked !== 'boolean') {
    return { ok: false, reason: 'failed' };
  }
  if (!(await getSessionUser())) return { ok: false, reason: 'login' };
  const result = await setMyStepCheck(scheduleId, roundNo, stepKey, checked);
  if (!result.ok) return result;
  if (result.data === 'stale') {
    refresh();
    return { ok: true, status: 'stale' };
  }
  return { ok: true, status: 'checked' };
}

/** 응답을 잃은 체크가 저장됐는지 읽기만 한다(다른 탭에서 바꾼 값을 덮지 않도록 다시 저장하지 않는다) */
export async function readStepChecksAction(scheduleId: string, roundNo: number): Promise<CheckSnapshot> {
  if (!validRound(scheduleId, roundNo)) return { status: 'unknown' };
  if (!(await getSessionUser())) return { status: 'login' };
  const result = await getMyScheduleRound(scheduleId);
  if (!result.ok || !result.data) return { status: 'unknown' };
  if (result.data.schedule.roundNo !== roundNo) {
    refresh();
    return { status: 'stale' };
  }
  return { status: 'current', checked: result.data.checkedSteps };
}
