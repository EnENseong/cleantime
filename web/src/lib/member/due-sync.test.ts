import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDueSync, undoOf, withDue, type ServerOf } from './due-sync';
import type { Change, Due, MoveReply } from './move';

const base: Due = { dueDate: '2026-12-05', roundNo: 1, version: 0 };
const change: Change = { id: 'a', title: '배수구', from: base.dueDate, to: '2026-12-07', undo: false, base, request: 'mine' };
const saved: Due = { dueDate: '2026-12-07', roundNo: 1, version: 1, request: 'mine' };
const card = { id: 'a', nextDueDate: base.dueDate, roundNo: 1, dueVersion: 0 };

const server = (reply: MoveReply | Error, stored: Due | null = null) => {
  const move = vi.fn(async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  });
  const read = vi.fn(async () => stored);
  return { move, read } satisfies ServerOf;
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function run(target: ServerOf, request = change, sync = createDueSync()) {
  const work = sync.save(target, request);
  await vi.runAllTimersAsync();
  await work;
  return sync;
}

describe('날짜 변경 저장', () => {
  it('저장 중에는 새 날짜를 보여 주고 같은 일정의 중복 요청은 보내지 않는다', async () => {
    const sync = createDueSync();
    const target = server({ status: 'moved', due: saved });
    const first = sync.save(target, change);
    void sync.save(target, { ...change, to: '2026-12-09' });
    expect(withDue(card, sync.getState()).nextDueDate).toBe('2026-12-07');
    await first;
    expect(target.move).toHaveBeenCalledTimes(1);
    expect(sync.getState()).toMatchObject({ pending: {}, notice: { outcome: 'saved' } });
  });

  it('실행 취소는 날짜를 보내지 않고 저장된 직전 값으로 되돌린다', async () => {
    const sync = await run(server({ status: 'moved', due: saved }));
    const target = server({ status: 'moved', due: { ...base, version: 2 } });
    await run(target, undoOf(sync.getState().notice!), sync);
    expect(target.move).toHaveBeenCalledWith('a', { request: expect.not.stringMatching('mine'), roundNo: 1, version: 1, to: null });
    expect(withDue(card, sync.getState()).nextDueDate).toBe('2026-12-05');
  });

  it('확실히 실패하면 그 일정만 되돌린다', async () => {
    const sync = await run(server({ status: 'moved', due: saved }));
    await run(server({ status: 'failed' }), { ...change, id: 'b' }, sync);
    expect(withDue({ ...card, id: 'b' }, sync.getState()).nextDueDate).toBe('2026-12-05');
    expect(withDue(card, sync.getState()).nextDueDate).toBe('2026-12-07');
  });

  it.each([
    ['이미 저장됨', saved, 'saved', '2026-12-07'],
    ['저장 안 됨', base, 'failed', '2026-12-05'],
    ['다른 탭이 같은 날짜로 바꿈', { ...saved, request: 'other' }, 'changed', '2026-12-07'],
    ['다른 탭이 바꿈', { ...saved, dueDate: '2026-12-09', version: 2, request: 'other' }, 'changed', '2026-12-09'],
    ['그사이 완료', { dueDate: '2026-12-18', roundNo: 2, version: 0 }, 'completed', '2026-12-18'],
    ['읽기도 실패', null, 'unsure', '2026-12-05'],
  ])('응답을 잃으면 다시 저장하지 않고 읽는다: %s', async (_, stored, outcome, date) => {
    const target = server(new Error('응답 없음'), stored);
    const sync = await run(target);
    expect(target.move).toHaveBeenCalledTimes(1);
    expect(sync.getState().notice?.outcome).toBe(outcome);
    expect(withDue(card, sync.getState()).nextDueDate).toBe(date);
  });

  it('확인하지 못했으면 ‘다시 확인’이 읽기만 한다', async () => {
    const sync = await run(server({ status: 'unknown' }, null));
    const target = server({ status: 'failed' }, saved);
    await sync.check(target, change);
    expect(target.move).not.toHaveBeenCalled();
    expect(sync.getState().notice?.outcome).toBe('saved');
  });

  it('옛 화면의 요청은 최신 날짜로 맞추고, 완료됐으면 구별한다', async () => {
    const other = await run(server({ status: 'changed', due: { ...saved, version: 3 } }));
    expect(other.getState().notice?.outcome).toBe('changed');
    const done = await run(server({ status: 'changed', due: { dueDate: '2026-12-18', roundNo: 2, version: 0 } }));
    expect(done.getState().notice?.outcome).toBe('completed');
  });

  it('안내에 머무는 동안 시간이 지나면 만료로 바꾸고, 그사이 바뀐 안내는 건드리지 않는다', async () => {
    const sync = await run(server({ status: 'moved', due: saved }));
    const notice = sync.getState().notice!;
    sync.expire(notice);
    expect(sync.getState().notice?.outcome).toBe('expired');
    await run(server({ status: 'moved', due: saved }), { ...change, id: 'b' }, sync);
    sync.expire(notice);
    expect(sync.getState().notice?.outcome).toBe('saved');
  });

  it('로그인이 끝난 오류를 구별한다', async () => {
    const sync = await run(server(new Error('x')), change, createDueSync(() => true));
    expect(sync.getState().notice?.outcome).toBe('login');
  });

  it('서버가 더 새로운 일정을 주면 이 탭의 값을 쓰지 않는다', async () => {
    const sync = await run(server({ status: 'moved', due: saved }));
    const completed = { ...card, nextDueDate: '2026-12-18', roundNo: 2 };
    expect(withDue(completed, sync.getState())).toBe(completed);
    sync.dismiss();
    expect(sync.getState().notice).toBeNull();
  });
});
