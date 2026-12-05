'use server';

import { refresh } from 'next/cache';
import type { RoundActionResult } from '@/app/schedule/[id]/actions';
import { todayInSeoul } from '@/lib/date';
import { completeRound } from '@/lib/member/complete';
import type { CheckSnapshot } from '@/lib/member/check-sync';
import { judgeMove, type Due, type MoveAsk, type MoveReply } from '@/lib/member/move';
import type { Plan } from '../round/world';
import { findRow, moveWorld, saveRow, setMoveWorld } from './world';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function take(field: 'plans' | 'readPlans'): Plan {
  const [plan, ...rest] = moveWorld()[field];
  if (!plan) return { mode: 'ok', delay: 0 };
  setMoveWorld({ [field]: rest });
  return plan;
}

const record = (kind: string, id: string, mode: string, result: string) => setMoveWorld({ calls: [...moveWorld().calls, { kind, id, mode, result }] });

function save(id: string, ask: MoveAsk, mode: string): MoveReply {
  const row = findRow(id);
  if (!row) return { status: 'failed' };
  const judged = judgeMove(row, ask, todayInSeoul(), Date.now());
  saveRow({ ...row, ...judged.row });
  record(ask.to ? 'move' : 'undo', id, mode, judged.reply.status);
  // 회차가 바뀐 옛 화면은 새 회차로 다시 그린다
  if (judged.reply.status === 'changed' && judged.reply.due.roundNo !== ask.roundNo) refresh();
  return judged.reply;
}

/** 날짜 변경·실행 취소. 판정은 judgeMove(G-1B의 DB 함수가 따를 규칙) */
export async function fixtureMove(id: string, ask: MoveAsk): Promise<MoveReply> {
  const { mode, delay } = take('plans');
  if (mode === 'late') {
    void wait(delay).then(() => save(id, ask, mode));
    return { status: 'unknown' };
  }
  await wait(delay);
  if (mode === 'fail' || mode === 'login' || mode === 'lost-none') {
    record(ask.to ? 'move' : 'undo', id, mode, 'none');
    if (mode === 'lost-none') throw new Error('대체 처리기: 저장 전 응답 유실');
    return { status: mode === 'login' ? 'login' : 'failed' };
  }
  const reply = save(id, ask, mode);
  if (mode === 'lost') throw new Error('대체 처리기: 저장 뒤 응답 유실');
  return mode === 'unknown' ? { status: 'unknown' } : reply;
}

export async function fixtureReadDue(id: string): Promise<Due | null> {
  const { mode, delay } = take('readPlans');
  await wait(delay);
  const row = findRow(id);
  record('read', id, mode, mode === 'ok' && row ? row.dueDate : 'none');
  return mode === 'ok' && row ? { dueDate: row.dueDate, roundNo: row.roundNo, version: row.version, request: row.request } : null;
}

export async function fixtureMoveComplete(id: string, round: number): Promise<RoundActionResult> {
  const row = findRow(id);
  if (!row) return { ok: false, reason: 'failed' };
  const out = completeRound({ ...row, nextDueDate: row.dueDate }, row.logs, round, todayInSeoul());
  if (out.status === 'completed') {
    saveRow({ ...row, dueDate: out.next.nextDueDate, roundNo: out.next.roundNo, lastDoneDate: out.next.lastDoneDate, logs: [out.log, ...row.logs], checks: [] });
  }
  record('complete', id, 'ok', out.status);
  refresh();
  return { ok: true, status: out.status };
}

export async function fixtureMoveCheck(id: string, round: number, key: string, checked: boolean): Promise<RoundActionResult> {
  const row = findRow(id);
  if (!row || row.roundNo !== round) return { ok: true, status: 'stale' };
  const others = row.checks.filter((k) => k !== key);
  saveRow({ ...row, checks: checked ? [...others, key] : others });
  return { ok: true, status: 'checked' };
}

export async function fixtureMoveReadChecks(id: string, round: number): Promise<CheckSnapshot> {
  const row = findRow(id);
  return row?.roundNo === round ? { status: 'current', checked: row.checks } : { status: 'stale' };
}

/** 달력의 완료 기록 */
export async function fixtureMoveLogs() {
  const logs = moveWorld().rows.flatMap((r) => r.logs.map((l) => ({ scheduleId: r.id, roundNo: l.roundNo, dueDate: l.dueDate, doneDate: l.doneDate })));
  return { ok: true as const, data: { logs, from: null } };
}
