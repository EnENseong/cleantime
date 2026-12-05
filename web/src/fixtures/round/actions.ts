'use server';

import { refresh } from 'next/cache';
import type { RoundActionResult } from '@/app/schedule/[id]/actions';
import type { CheckSnapshot } from '@/lib/member/check-sync';
import { recordRoundCall, roundWorld, setRoundWorld, takePlan, type RoundCall } from './world';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const clock = () => Date.now() - roundWorld().startedAt;

/** 실제 setStepCheckAction과 같은 응답. 판정은 set_member_step_check와 같다(회차가 다르면 stale) */
export async function fixtureCheckStep(_id: string, round: number, key: string, checked: boolean): Promise<RoundActionResult> {
  const from = clock();
  const { mode, delay } = takePlan('check');
  if (mode === 'late') {
    void wait(delay).then(() => saveCheck({ round, key, checked, mode, from }));
    return { ok: false, reason: 'unknown' };
  }
  await wait(delay);
  const record = (result: string) => recordRoundCall({ kind: 'check', round, key, checked, mode, result, from, to: clock() } satisfies RoundCall);
  if (mode === 'fail' || mode === 'login' || mode === 'lost-none') {
    record('none');
    if (mode === 'lost-none') throw new Error('대체 처리기: 저장 전 응답 유실');
    return { ok: false, reason: mode === 'login' ? 'login' : 'failed' };
  }
  if (saveCheck({ round, key, checked, mode, from }) === 'stale') {
    refresh();
    return { ok: true, status: 'stale' };
  }
  if (mode === 'unknown') return { ok: false, reason: 'unknown' };
  if (mode === 'lost') throw new Error('대체 처리기: 저장 뒤 응답 유실');
  return { ok: true, status: 'checked' };
}

/** set_member_step_check처럼 회차가 다르면 저장하지 않는다 */
function saveCheck(call: Required<Pick<RoundCall, 'round' | 'key' | 'checked' | 'mode' | 'from'>>): 'saved' | 'stale' {
  const { roundNo, checks } = roundWorld();
  const result = call.round === roundNo ? 'saved' : 'stale';
  const others = checks.filter((k) => k !== call.key);
  if (result === 'saved') setRoundWorld({ checks: call.checked ? [...others, call.key] : others });
  recordRoundCall({ kind: 'check', ...call, result, to: clock() });
  return result;
}

/** 실제 readStepChecksAction과 같은 응답 */
export async function fixtureReadChecks(_id: string, round: number): Promise<CheckSnapshot> {
  const from = clock();
  const { mode, delay } = takePlan('read');
  await wait(delay);
  const { roundNo, checks } = roundWorld();
  recordRoundCall({ kind: 'read', round, mode, result: mode === 'ok' ? checks.join(',') || '없음' : 'none', from, to: clock() });
  if (mode !== 'ok') return { status: mode === 'login' ? 'login' : 'unknown' };
  if (round === roundNo) return { status: 'current', checked: checks };
  refresh();
  return { status: 'stale' };
}

/** 실제 completeRoundAction과 같은 응답. 이미 완료한 회차면 already, 아니면 회차 + 1 */
export async function fixtureComplete(_id: string, round: number): Promise<RoundActionResult> {
  const from = clock();
  const { mode, delay } = takePlan('complete');
  await wait(delay);
  const record = (result: string) => recordRoundCall({ kind: 'complete', round, mode, result, from, to: clock() } satisfies RoundCall);
  if (mode === 'fail' || mode === 'login' || mode === 'lost-none') {
    record('none');
    if (mode === 'lost-none') throw new Error('대체 처리기: 완료 전 응답 유실');
    return { ok: false, reason: mode === 'login' ? 'login' : 'failed' };
  }
  const w = roundWorld();
  const status = w.completedRounds.includes(round) ? 'already' : round !== w.roundNo ? 'stale' : 'completed';
  if (status === 'completed') setRoundWorld({ roundNo: w.roundNo + 1, completedRounds: [...w.completedRounds, round] });
  record(status);
  if (mode === 'unknown') return { ok: false, reason: 'unknown' };
  if (mode === 'lost') throw new Error('대체 처리기: 완료 뒤 응답 유실');
  refresh();
  return { ok: true, status };
}
