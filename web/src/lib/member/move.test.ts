import { describe, expect, it } from 'vitest';
import { forecastDates } from './calendar';
import { completeRound } from './complete';
import { judgeMove, moveProblem, moveRange, newRequest, noticeText, quickDates, UNDO_LIMIT_MS, type Change, type DueRow, type MoveAsk } from './move';

const TODAY = '2026-12-04';
const row: DueRow = { dueDate: '2026-12-05', roundNo: 2, version: 0, request: null, lastDoneDate: '2026-11-21', undo: null };
let count = 0;
/** 부를 때마다 새 요청 */
const ask = (to: string | null, version = 0, roundNo = 2, request = `r${++count}`): MoveAsk => ({ to, version, roundNo, request });

describe('고를 수 있는 날짜', () => {
  it('오늘부터 365일 뒤까지, 오늘 완료했으면 내일부터', () => {
    expect(moveRange(TODAY, null)).toEqual({ from: TODAY, to: '2027-12-04' });
    expect(moveRange(TODAY, TODAY).from).toBe('2026-12-05');
  });

  it('같은 날은 한 번만, 고를 수 없는 날은 뺀다', () => {
    const names = (today: string, lastDone: string | null = null) => quickDates(today, moveRange(today, lastDone)).map((q) => `${q.name} ${q.date.slice(5)}`);
    expect(names('2026-12-02')).toEqual(['오늘 12-02', '내일 12-03', '이번 주말 12-05', '7일 뒤 12-09']);
    // 금요일: 이번 주말 = 내일, 토·일요일: 이번 주말 = 오늘
    expect(names('2026-12-04')).toEqual(['오늘 12-04', '내일 12-05', '7일 뒤 12-11']);
    expect(names('2026-12-06')).toEqual(['오늘 12-06', '내일 12-07', '7일 뒤 12-13']);
    expect(names('2026-12-06', '2026-12-06')).toEqual(['내일 12-07', '7일 뒤 12-13']);
  });

  it('월말·연말·윤년을 넘는다', () => {
    const dates = (today: string) => quickDates(today, moveRange(today, null)).map((q) => q.date);
    expect(dates('2026-12-31')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-07']);
    expect(dates('2028-02-28')).toEqual(['2028-02-28', '2028-02-29', '2028-03-04', '2028-03-06']);
  });

  it('직접 고른 날짜의 문제를 알려 준다', () => {
    const range = moveRange(TODAY, null);
    expect(moveProblem('2026-12-03', range)).toContain('2026년 12월 4일부터');
    expect(moveProblem('2027-12-05', range)).toContain('2027년 12월 4일까지');
    expect(moveProblem('', range)).toBe('날짜를 골라 주세요.');
    expect(moveProblem('2027-12-04', range)).toBeNull();
  });
});

describe('저장 판정', () => {
  it('날짜와 version만 바꾸고, 취소하면 원래 날짜로 돌아온다', () => {
    const moved = judgeMove(row, ask('2026-12-07'), TODAY, 0);
    expect(moved.reply).toMatchObject({ status: 'moved', due: { dueDate: '2026-12-07', roundNo: 2, version: 1 } });
    expect(moved.row.lastDoneDate).toBe(row.lastDoneDate);
    const undone = judgeMove(moved.row, ask(null, 1), TODAY, UNDO_LIMIT_MS);
    expect(undone.row).toMatchObject({ dueDate: '2026-12-05', version: 2, undo: null });
  });

  it('밀린 청소는 취소할 때만 과거로 돌아간다', () => {
    const late = { ...row, dueDate: '2026-11-28' };
    expect(judgeMove(late, ask('2026-11-30'), TODAY, 0).reply.status).toBe('range');
    const moved = judgeMove(late, ask(TODAY), TODAY, 0).row;
    expect(judgeMove(moved, ask(null, 1), TODAY, 1).row.dueDate).toBe('2026-11-28');
  });

  it('오늘 완료했으면 오늘로 옮길 수 없다', () => {
    expect(judgeMove({ ...row, lastDoneDate: TODAY }, ask(TODAY), TODAY, 0).reply.status).toBe('range');
  });

  it('A→B→A로 돌아온 뒤의 옛 취소는 최신 날짜를 덮지 않는다', () => {
    const b = judgeMove(row, ask('2026-12-07'), TODAY, 0).row;
    const a = judgeMove(b, ask('2026-12-05', 1), TODAY, 1).row;
    const old = judgeMove(a, ask(null, 1), TODAY, 2);
    expect(old.reply).toMatchObject({ status: 'changed', due: { dueDate: '2026-12-05', roundNo: 2, version: 2 } });
    expect(old.row).toBe(a);
  });

  it('응답을 잃고 다시 보낸 같은 변경과 취소는 한 번만 적용된다', () => {
    const move = ask('2026-12-07');
    const moved = judgeMove(row, move, TODAY, 0).row;
    expect(judgeMove(moved, move, TODAY, 1)).toMatchObject({ reply: { status: 'moved', due: { version: 1 } }, row: moved });
    const undo = ask(null, 1);
    const undone = judgeMove(moved, undo, TODAY, 2).row;
    expect(judgeMove(undone, undo, TODAY, 3)).toMatchObject({ reply: { status: 'moved', due: { version: 2 } }, row: undone });
  });

  it('다른 탭이 먼저 같은 날짜로 바꿨으면 내 요청은 성공이 아니다', () => {
    const other = judgeMove(row, ask('2026-12-07'), TODAY, 0).row;
    const mine = judgeMove(other, ask('2026-12-07'), TODAY, 1);
    expect(mine.reply).toMatchObject({ status: 'changed', due: { dueDate: '2026-12-07', request: other.request } });
    expect(mine.row).toBe(other);
  });

  it('완료로 회차가 바뀌면 옛 변경과 옛 취소를 적용하지 않는다', () => {
    const moved = judgeMove(row, ask('2026-12-07'), TODAY, 0).row;
    const done = { ...moved, dueDate: '2026-12-18', roundNo: 3, lastDoneDate: TODAY };
    expect(judgeMove(done, ask(null, 1), TODAY, 1).reply.status).toBe('changed');
    expect(judgeMove(done, ask(null, 1, 3), TODAY, 1).reply.status).toBe('expired');
  });

  it('되돌릴 수 있는 시간이 지나면 그대로 둔다', () => {
    const moved = judgeMove(row, ask('2026-12-07'), TODAY, 0).row;
    expect(judgeMove(moved, ask(null, 1), TODAY, UNDO_LIMIT_MS + 1)).toEqual({ reply: { status: 'expired' }, row: moved });
  });

  it('같은 날짜면 아무것도 바꾸지 않는다', () => {
    expect(judgeMove(row, ask('2026-12-05'), TODAY, 0).row).toBe(row);
  });
});

describe('대표 시연: 12월 8일 완료, 14일 주기', () => {
  const state = { roundNo: 1, nextDueDate: '2026-12-07', lastDoneDate: null, cycleDays: 14 };
  const out = completeRound(state, [], 1, '2026-12-08');
  if (out.status === 'stale') throw new Error('완료되지 않음');
  const january = { from: '2026-12-21', to: '2027-01-31' };
  const next = (dueDate: string) => forecastDates({ nextDueDate: dueDate, cycleDays: 14 }, '2026-12-08', january)[0];

  it('22일을 20일로 앞당기면 예상은 1월 3일, 취소하면 22일과 1월 5일', () => {
    const start: DueRow = { ...out.next, dueDate: out.next.nextDueDate, version: 0, request: null, undo: null };
    expect([start.dueDate, next(start.dueDate)]).toEqual(['2026-12-22', '2027-01-05']);
    const moved = judgeMove(start, ask('2026-12-20'), '2026-12-08', 0).row;
    expect([moved.dueDate, next(moved.dueDate)]).toEqual(['2026-12-20', '2027-01-03']);
    const undone = judgeMove(moved, ask(null, 1), '2026-12-08', 1).row;
    expect([undone.dueDate, next(undone.dueDate)]).toEqual(['2026-12-22', '2027-01-05']);
    // 기록은 완료 당시 값 그대로
    expect(out.log).toMatchObject({ dueDate: '2026-12-07', nextDueDate: '2026-12-22' });
  });
});

describe('요청 번호', () => {
  it('UUID 모양이고 매번 다르다', () => {
    expect(newRequest()).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(newRequest()).not.toBe(newRequest());
  });
});

describe('안내 문구', () => {
  const change: Change = { id: 'a', title: '배수구', from: '2026-12-05', to: '2026-12-07', undo: false, base: row, request: 'r' };
  it('실패하면 지금 저장된 날짜를 함께 말한다', () => {
    expect(noticeText({ change, outcome: 'saved', due: row }, TODAY)).toBe('12.7 (월)로 옮겼어요');
    expect(noticeText({ change: { ...change, undo: true }, outcome: 'saved', due: row }, TODAY)).toBe('12.7 (월)로 되돌렸어요');
    expect(noticeText({ change, outcome: 'failed', due: row }, TODAY)).toBe('아직 저장되지 않았어요. 예정일은 12.5 (토)예요.');
  });
});
