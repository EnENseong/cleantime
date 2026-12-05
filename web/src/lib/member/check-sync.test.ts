import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCheckSync, READ_DELAY_MS, SLOW_MS, type CheckReply, type CheckSnapshot } from './check-sync';

/** 요청을 모아 두고 원하는 때에 응답한다 */
function setup() {
  const calls: { key: string; on: boolean; reply: (r: CheckReply) => Promise<void>; crash: () => Promise<void> }[] = [];
  const reads: { reply: (r: CheckSnapshot) => Promise<void>; crash: () => Promise<void> }[] = [];
  const flush = () => vi.advanceTimersByTimeAsync(0).then(() => undefined);
  const sync = createCheckSync({
    save: (key, on) =>
      new Promise((resolve, reject) => {
        calls.push({ key, on, reply: (r) => (resolve(r), flush()), crash: () => (reject(new Error('유실')), flush()) });
      }),
    read: () =>
      new Promise((resolve, reject) => {
        reads.push({ reply: (r) => (resolve(r), flush()), crash: () => (reject(new Error('유실')), flush()) });
      }),
  });
  const stored = (...checked: string[]): CheckSnapshot => ({ status: 'current', checked });
  /** 화면처럼 지금 보이는 값을 뒤집는다 */
  const tap = (key: string, times = 1) => {
    for (let i = 0; i < times; i += 1) sync.toggle(key, sync.getState().steps[key]?.want ?? false);
  };
  const step = (key: string) => sync.getState().steps[key];
  const sent = () => calls.map((c) => `${c.key}${c.on ? '+' : '-'}`).join(' ');
  return { sync, calls, reads, stored, tap, step, sent };
}

describe('단계 체크 저장', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each([
    [2, 'a+ a-', false],
    [3, 'a+', true],
    [5, 'a+', true],
  ])('저장 중 모두 %i번 누르면 마지막 선택만 남는다', async (times, requests, final) => {
    const t = setup();
    t.tap('a', times);
    expect(t.step('a').want).toBe(final);
    await t.calls[0].reply('saved');
    expect(t.step('a').want).toBe(final);
    if (t.calls[1]) await t.calls[1].reply('saved');
    expect(t.sent()).toBe(requests);
    expect(t.step('a')).toMatchObject({ want: final, saved: final, notice: null });
  });

  it('서로 다른 단계는 한 번에 하나씩 보낸다', async () => {
    const t = setup();
    t.tap('a');
    t.tap('b');
    t.tap('c', 2);
    expect(t.sent()).toBe('a+');
    await t.calls[0].reply('saved');
    await t.calls[1].reply('saved');
    expect(t.sent()).toBe('a+ b+');
  });

  it('실패하면 저장이 확인된 값으로 되돌리고, 다른 단계를 눌러도 안내가 남는다', async () => {
    const t = setup();
    t.tap('a');
    await t.calls[0].reply('failed');
    t.tap('b');
    await t.calls[1].reply('saved');
    expect(t.step('a')).toMatchObject({ want: false, saved: false, notice: 'failed' });
    t.tap('a');
    expect(t.step('a').notice).toBeNull();
  });

  it('실패한 요청 뒤에 다시 누른 값이 있으면 그 값을 저장한다', async () => {
    const t = setup();
    t.tap('a', 3);
    await t.calls[0].reply('failed');
    await t.calls[1].reply('saved');
    expect(t.sent()).toBe('a+ a+');
    expect(t.step('a')).toMatchObject({ want: true, saved: true, notice: null });
  });

  it('마지막 요청이 실패하면 앞서 저장된 값으로 되돌린다', async () => {
    const t = setup();
    t.tap('a', 2);
    await t.calls[0].reply('saved');
    await t.calls[1].reply('failed');
    expect(t.step('a')).toMatchObject({ want: true, saved: true, notice: 'failed' });
  });

  describe('저장됐는지 모를 때', () => {
    /** a를 체크했는데 응답을 잃고, 저장된 값을 읽기 시작한 상태 */
    async function lost() {
      const t = setup();
      t.tap('a');
      await t.calls[0].crash();
      expect(t.step('a')).toMatchObject({ want: true, doubt: true, notice: null });
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
      return t;
    }

    it('읽은 값이 선택과 같으면 다시 저장하지 않고 확정한다', async () => {
      const t = await lost();
      await t.reads[0].reply(t.stored('a'));
      expect(t.sent()).toBe('a+');
      expect(t.step('a')).toMatchObject({ want: true, saved: true, doubt: false, notice: null });
    });

    it('다른 탭에서 바꿨으면 덮어쓰지도 되돌리지도 않고 사용자가 정하게 한다', async () => {
      const t = await lost();
      await t.reads[0].reply(t.stored());
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS * 5);
      expect(t.sent()).toBe('a+');
      expect(t.step('a')).toMatchObject({ want: true, notice: 'differs' });
    });

    it('다시 저장하면 저장한 뒤 읽어서 알린다', async () => {
      const t = await lost();
      await t.reads[0].reply(t.stored());
      t.sync.retry('a');
      await t.calls[1].reply('saved');
      await t.reads[1].reply(t.stored('a'));
      expect(t.sent()).toBe('a+ a+');
      expect(t.step('a')).toMatchObject({ saved: true, doubt: false, notice: 'confirmed' });
    });

    it('저장된 값을 받아들여 체크를 풀면 저장 없이 확인만 한다', async () => {
      const t = await lost();
      await t.reads[0].reply(t.stored());
      t.tap('a');
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
      await t.reads[1].reply(t.stored());
      expect(t.sent()).toBe('a+');
      expect(t.step('a')).toMatchObject({ want: false, saved: false, notice: null });
    });

    it('읽지 못하면 멈추고, 다시 확인하면 결과를 알린다', async () => {
      const t = await lost();
      await t.reads[0].crash();
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS * 5);
      expect(t.reads).toHaveLength(1);
      expect(t.step('a')).toMatchObject({ want: true, notice: 'unread' });
      t.sync.retry('a');
      await t.reads[1].reply(t.stored('a'));
      expect(t.step('a').notice).toBe('confirmed');
    });

    it('응답을 잃은 뒤 반대로 누르면 저장하고, 앞선 요청이 늦게 덮었는지 읽어 본다', async () => {
      const t = setup();
      t.tap('a');
      await t.calls[0].reply('unknown');
      t.tap('a');
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
      await t.calls[1].reply('saved');
      expect(t.sent()).toBe('a+ a-');
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
      await t.reads[0].reply(t.stored('a'));
      expect(t.step('a')).toMatchObject({ want: false, notice: 'differs' });
    });

    it('다시 저장이 실패하면 되돌리지 않고 읽어 본다', async () => {
      const t = await lost();
      await t.reads[0].reply(t.stored());
      t.sync.retry('a');
      await t.calls[1].reply('failed');
      await t.reads[1].reply(t.stored());
      expect(t.step('a')).toMatchObject({ want: true, notice: 'differs' });
    });

    it('로그인이 끝났으면 선택을 유지한 채 멈춘다', async () => {
      const t = await lost();
      await t.reads[0].reply({ status: 'login' });
      expect(t.step('a')).toMatchObject({ want: true, notice: 'login' });
    });

    it('여러 단계를 한 번에 읽고, 지난 회차면 버린다', async () => {
      const t = setup();
      t.tap('a');
      t.tap('b');
      await t.calls[0].reply('unknown');
      await t.calls[1].reply('unknown');
      await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
      expect(t.reads).toHaveLength(1);
      await t.reads[0].reply({ status: 'stale' });
      expect(t.sync.getState().steps).toEqual({});
    });
  });

  it('완료 전에 남은 체크를 모두 저장한다', async () => {
    const t = setup();
    t.tap('a');
    t.tap('b');
    const ready = vi.fn();
    void t.sync.flushAndHold(1500).then(ready);
    await t.calls[0].reply('saved');
    expect(ready).not.toHaveBeenCalled();
    await t.calls[1].reply('saved');
    expect(ready).toHaveBeenCalled();
  });

  it('저장할 것이 없으면 바로 완료한다', async () => {
    const ready = vi.fn();
    void setup().sync.flushAndHold(1500).then(ready);
    await vi.advanceTimersByTimeAsync(0);
    expect(ready).toHaveBeenCalled();
  });

  it('기다림이 길면 새 요청을 미루고, 완료에 실패하면 이어서 저장한다', async () => {
    const t = setup();
    t.tap('a');
    t.tap('b');
    void t.sync.flushAndHold(1500);
    await vi.advanceTimersByTimeAsync(1500);
    expect(t.sync.isSending()).toBe(true);
    await t.calls[0].reply('saved');
    t.tap('c');
    expect(t.sent()).toBe('a+');
    expect(t.sync.isSending()).toBe(false);
    t.sync.release();
    await t.calls[1].reply('saved');
    await t.calls[2].reply('saved');
    expect(t.sent()).toBe('a+ b+ c+');
  });

  it('자동 확인을 기다리는 사이 완료를 누르면 보내지 않는다', async () => {
    const t = setup();
    t.tap('a');
    await t.calls[0].reply('unknown');
    void t.sync.flushAndHold(READ_DELAY_MS / 2);
    await vi.advanceTimersByTimeAsync(READ_DELAY_MS * 3);
    expect(t.reads).toHaveLength(0);
    t.sync.release();
    await vi.advanceTimersByTimeAsync(READ_DELAY_MS);
    expect(t.reads).toHaveLength(1);
  });

  it('지난 회차 응답이 오면 남은 체크를 보내지 않는다', async () => {
    const t = setup();
    t.tap('a');
    t.tap('b');
    await t.calls[0].reply('stale');
    expect(t.sync.getState().steps).toEqual({});
    expect(t.calls).toHaveLength(1);
  });

  it('응답이 오래 걸리면 알리고, 응답이 오면 거둔다', async () => {
    const t = setup();
    t.tap('a');
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(t.sync.getState().slow).toBe(true);
    await t.calls[0].reply('saved');
    expect(t.sync.getState().slow).toBe(false);
  });

  it('바뀔 때마다 알리고, 구독을 끊으면 알리지 않는다', async () => {
    const t = setup();
    const listener = vi.fn();
    const stop = t.sync.subscribe(listener);
    t.tap('a');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    await t.calls[0].reply('login');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(t.step('a').notice).toBe('login');
  });
});
