import { addDays, formatShort, isISODate, type ISODate } from '../date';
import { DATE_RANGE_DAYS, fullDate, weekendShortcut } from './apply';
import type { Range } from './calendar';

/**
 * 11-2G 이번 청소일 옮기기(순수 규칙). 다음 예정일 하나만 바꾸고 주기·체크·부위·완료 기록은 그대로 둔다.
 * judgeMove는 DB 함수 member_move_core와 같은 판정이다. 로컬 대체 처리기와 /demo/agenda가 쓴다.
 */

/** 일정의 지금 예정일. version은 날짜가 바뀔 때마다 1씩 커져, 옛 화면의 요청을 가려낸다(A→B→A도 구별) */
export interface Due {
  dueDate: ISODate;
  roundNo: number;
  version: number;
  /** 마지막으로 날짜를 바꾼 요청. 저장·조회 응답에만 있다 */
  request?: string | null;
}

/** 화면이 아는 일정 */
export interface Movable {
  id: string;
  nextDueDate: ISODate;
  roundNo?: number;
  dueVersion?: number;
}

export const dueOf = (s: Movable): Due => ({ dueDate: s.nextDueDate, roundNo: s.roundNo ?? 1, version: s.dueVersion ?? 0 });

export function isNewer(a: Due, b: Due): boolean {
  return a.roundNo === b.roundNo ? a.version > b.version : a.roundNo > b.roundNo;
}

/** 오늘부터 365일 뒤까지. 오늘 이미 완료했으면 내일부터 */
export function moveRange(today: ISODate, lastDoneDate: ISODate | null): Range {
  return { from: lastDoneDate === today ? addDays(today, 1) : today, to: addDays(today, DATE_RANGE_DAYS) };
}

export interface QuickDate {
  name: string;
  date: ISODate;
}

/** 바로 고르는 날짜. 고를 수 없거나 같은 날은 한 번만(금요일의 ‘이번 주말’은 ‘내일’과 같다) */
export function quickDates(today: ISODate, range: Range): QuickDate[] {
  const all = [
    { name: '오늘', date: today },
    { name: '내일', date: addDays(today, 1) },
    { name: '이번 주말', date: weekendShortcut(today) },
    { name: '7일 뒤', date: addDays(today, 7) },
  ];
  return all.filter((q, i) => q.date >= range.from && all.findIndex((other) => other.date === q.date) === i);
}

/** 직접 고른 날짜의 문제(없으면 null) */
export function moveProblem(raw: string, { from, to }: Range): string | null {
  if (!isISODate(raw)) return '날짜를 골라 주세요.';
  return raw < from || raw > to ? `${fullDate(from)}부터 ${fullDate(to)}까지 고를 수 있어요.` : null;
}

/** to가 null이면 직전 변경 취소. 되돌릴 날짜는 화면이 아니라 저장된 값에서 나온다 */
export interface MoveAsk {
  /** 사용자가 한 번 확정할 때마다 새로 만든다. 다시 시도는 같은 번호로 보내 한 번만 적용된다 */
  request: string;
  roundNo: number;
  version: number;
  to: ISODate | null;
}

export type MoveReply =
  | { status: 'moved' | 'changed'; due: Due }
  /** range: 허용 범위 밖(자정이 지난 화면) · expired: 되돌릴 수 있는 시간이 지남 · unknown: 저장됐는지 알 수 없음 */
  | { status: 'range' | 'expired' | 'failed' | 'login' | 'unknown' };

export interface MoveServer {
  move: (id: string, ask: MoveAsk) => Promise<MoveReply>;
  /** 응답을 잃었을 때 지금 저장된 예정일만 읽는다. 읽지 못하면 null */
  read: (id: string) => Promise<Due | null>;
  /** 예시 화면의 고정 날짜. 없으면 실제 한국 날짜 */
  fixedToday?: ISODate;
}

/** 실행 취소를 보여 주는 시간과, 서버가 받아 주는 시간(안내에 머무는 동안은 멈추므로 더 길다) */
export const UNDO_SHOWN_MS = 10_000;
export const UNDO_LIMIT_MS = 10 * 60_000;

/** 저장된 일정 한 줄 */
export interface DueRow extends Due {
  request: string | null;
  lastDoneDate: ISODate | null;
  /** 직전 변경 하나만, 그 회차 안에서만 되돌린다 */
  undo: { dueDate: ISODate; roundNo: number; at: number } | null;
}

/**
 * 1) 같은 요청을 다시 보낸 것이면 지금 값을 그대로. 날짜가 같다고 성공으로 보지 않는다(다른 탭이 같은 날로 바꿨을 수 있다)
 * 2) 회차나 version이 다르거나 이미 그 날짜면 바꾸지 않고 지금 값을 알려 준다
 * 3) 취소는 직전 변경이 남아 있을 때만(원래 날짜가 과거여도 된다), 변경은 허용 범위 안에서만
 */
export function judgeMove(row: DueRow, ask: MoveAsk, today: ISODate, now: number): { reply: MoveReply; row: DueRow } {
  const stay = (reply: MoveReply) => ({ reply, row });
  const due: Due = { dueDate: row.dueDate, roundNo: row.roundNo, version: row.version, request: row.request };
  if (ask.request === row.request && ask.roundNo === row.roundNo) return stay({ status: 'moved', due });
  if (ask.roundNo !== row.roundNo || ask.version !== row.version) return stay({ status: 'changed', due });

  if (ask.to === null) {
    if (row.undo?.roundNo !== row.roundNo || now - row.undo.at > UNDO_LIMIT_MS) return stay({ status: 'expired' });
  } else if (moveProblem(ask.to, moveRange(today, row.lastDoneDate))) {
    return stay({ status: 'range' });
  } else if (ask.to === row.dueDate) {
    return stay({ status: 'changed', due });
  }
  const next = { ...due, dueDate: ask.to ?? row.undo!.dueDate, version: row.version + 1, request: ask.request };
  return {
    reply: { status: 'moved', due: next },
    row: { ...row, ...next, undo: ask.to === null ? null : { dueDate: row.dueDate, roundNo: row.roundNo, at: now } },
  };
}

/** 요청 번호(UUID). randomUUID는 https·localhost에서만 되므로 휴대폰으로 개발 서버를 열어도 되는 방법으로 */
export function newRequest(): string {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

/** 화면에서 한 번 확정한 변경. undo면 to가 되돌아갈 날짜 */
export interface Change {
  id: string;
  title: string;
  from: ISODate;
  to: ISODate;
  undo: boolean;
  base: Due;
  request: string;
}

/** completed: 그사이 완료해 회차가 바뀜 · unsure: 저장됐는지 확인하지 못함 */
export type Outcome = 'saving' | 'saved' | 'changed' | 'completed' | 'range' | 'expired' | 'failed' | 'login' | 'unsure';

export interface MoveNotice {
  change: Change;
  outcome: Outcome;
  /** 지금 저장돼 있다고 아는 예정일 */
  due: Due;
}

/** 안내 한 줄. 실패하면 지금 저장된 날짜를 함께 말한다 */
export function noticeText({ change, outcome, due }: MoveNotice, today: ISODate): string {
  const to = formatShort(change.to, today);
  const now = `예정일은 ${formatShort(due.dueDate, today)}예요.`;
  switch (outcome) {
    case 'saving':
      return `${to}로 ${change.undo ? '되돌리는' : '옮기는'} 중`;
    case 'saved':
      return `${to}로 ${change.undo ? '되돌렸어요' : '옮겼어요'}`;
    case 'changed':
      return `다른 화면에서 먼저 바꿨어요. ${now}`;
    case 'completed':
      return `그사이 청소를 완료했어요. ${now}`;
    case 'range':
      return `고를 수 없는 날짜예요. ${now}`;
    case 'expired':
      return `되돌릴 수 있는 시간이 지났어요. ${now}`;
    case 'failed':
      return `아직 저장되지 않았어요. ${now}`;
    case 'login':
      return '로그인이 끝났어요. 새로고침해 다시 로그인해 주세요.';
    case 'unsure':
      return '저장됐는지 확인하지 못했어요.';
  }
}
