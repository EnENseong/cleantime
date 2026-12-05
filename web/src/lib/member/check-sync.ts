/**
 * 11-2E-3A 단계 체크 저장(R04). 화면(React)과 분리해 둔다 — 다른 화면으로 이동해도 남은 저장이 이어지고, 순서를 테스트로 확인할 수 있다.
 *
 * 요청은 화면 전체에서 한 번에 하나만 보낸다. 기다리는 동안 누른 것은 want만 바꾸므로 중간 입력이 합쳐지고,
 * 늦은 응답은 want를 바꾸지 않으므로 최신 선택을 덮지 않는다.
 *
 * 응답을 잃으면 저장된 값을 읽기만 한다. 자동으로 다시 저장하면 그사이 다른 탭에서 바꾼 값을 덮는다.
 * 읽은 값이 선택과 다르면 앞선 요청이 아직 처리 중인지, 다른 탭이 바꿨는지 알 수 없으므로 사용자가 정한다.
 */

/** unknown: 저장됐는지 알 수 없음 */
export type CheckReply = 'saved' | 'stale' | 'failed' | 'login' | 'unknown';

/** 지금 저장된 이번 회차 체크 */
export type CheckSnapshot = { status: 'current'; checked: readonly string[] } | { status: 'stale' | 'login' | 'unknown' };

/**
 * failed: 저장 안 됨(되돌림) · login: 로그인 만료 · unread: 저장됐는지 읽지 못함 · differs: 저장된 값이 선택과 다름
 * checking·confirmed: 사용자가 누른 ‘다시 확인’·‘다시 저장’의 진행과 결과
 */
export type CheckNotice = 'failed' | 'login' | 'unread' | 'differs' | 'checking' | 'confirmed';

export interface StepSync {
  /** 사용자가 마지막으로 고른 값. 화면에는 항상 이 값을 보여 준다 */
  want: boolean;
  /** 서버에 있다고 보는 값(마지막으로 보냈거나 읽은 값). want와 다르면 저장할 것이 있다 */
  server: boolean;
  /** 마지막으로 저장이 확인된 값. 명확히 실패하면 이 값으로 되돌린다 */
  saved: boolean;
  /** 응답을 잃은 적이 있어 읽어서 확인해야 한다 */
  doubt: boolean;
  notice: CheckNotice | null;
  /** 누른 횟수. 요청을 보낸 뒤 다시 눌렀는지 구별한다 */
  taps: number;
}

export interface CheckSyncState {
  /** 이 화면에서 한 번이라도 누른 단계만 들어 있다. 나머지는 서버가 준 값을 그대로 보여 준다 */
  steps: Readonly<Record<string, StepSync>>;
  /** 응답이 SLOW_MS보다 늦어지고 있다 */
  slow: boolean;
}

export const READ_DELAY_MS = 1000;
export const SLOW_MS = 4000;

/** 사용자가 다시 누를 때까지 멈추는 상태 */
const STOPPED: readonly (CheckNotice | null)[] = ['failed', 'login', 'unread', 'differs'];

/** 이 단계에 남은 일 */
export function todo(step: StepSync): 'write' | 'read' | null {
  if (STOPPED.includes(step.notice)) return null;
  if (step.want !== step.server) return 'write';
  return step.doubt ? 'read' : null;
}

/** 저장 응답을 반영한다. sent는 요청을 보낸 순간의 상태 */
export function settleWrite(step: StepSync, sent: StepSync, reply: Exclude<CheckReply, 'stale'>): StepSync {
  if (reply === 'saved') return { ...step, server: sent.want, saved: sent.want };
  if (reply === 'unknown') return { ...step, server: sent.want, doubt: true };
  // 실패한 뒤의 새 입력이 있으면 그 값으로 이어서 저장한다
  if (step.taps !== sent.taps) return step;
  if (!step.doubt) return { ...step, want: step.saved, notice: reply };
  // 앞에서 응답을 잃어 되돌릴 기준이 없다. 저장된 값을 읽어 본다
  return reply === 'login' ? { ...step, notice: 'login' } : { ...step, server: sent.want };
}

/** 읽은 값을 반영한다 */
export function settleRead(step: StepSync, stored: boolean): StepSync {
  if (stored !== step.want) return { ...step, server: stored, notice: 'differs' };
  return { ...step, saved: stored, doubt: false, notice: step.notice === 'checking' ? 'confirmed' : null };
}

export interface CheckSync {
  getState: () => CheckSyncState;
  subscribe: (listener: () => void) => () => void;
  /** shown: 누르기 직전에 화면에 보이던 값 */
  toggle: (key: string, shown: boolean) => void;
  /** ‘다시 확인’(읽기) 또는 ‘다시 저장’(사용자가 고른 값으로 저장한 뒤 읽기) */
  retry: (key: string) => void;
  /** 완료하기 전에: 남은 체크를 저장하되 최대 ms까지만 기다리고, 그 뒤로 새 체크 요청을 미룬다 */
  flushAndHold: (ms: number) => Promise<void>;
  /** 완료하지 못했으면 미룬 체크를 이어서 저장한다 */
  release: () => void;
  /** 응답을 기다리는 체크 요청이 있는지 */
  isSending: () => boolean;
}

interface Server {
  save: (key: string, checked: boolean) => Promise<CheckReply>;
  read: () => Promise<CheckSnapshot>;
}

export function createCheckSync(server: Server): CheckSync {
  let state: CheckSyncState = { steps: {}, slow: false };
  let held = false;
  let running: Promise<void> | null = null;
  let sending = false;
  const listeners = new Set<() => void>();

  const update = (next: Partial<CheckSyncState>) => {
    state = { ...state, ...next };
    listeners.forEach((notify) => notify());
  };
  const setStep = (key: string, step: StepSync) => update({ steps: { ...state.steps, [key]: step } });
  const keysTo = (kind: 'write' | 'read') => Object.keys(state.steps).filter((key) => todo(state.steps[key]) === kind);

  const request = async <T>(call: Promise<T>): Promise<T> => {
    sending = true;
    const timer = setTimeout(() => update({ slow: true }), SLOW_MS);
    const reply = await call;
    clearTimeout(timer);
    sending = false;
    if (state.slow) update({ slow: false });
    return reply;
  };

  const save = async (key: string) => {
    const sent = state.steps[key];
    const reply = await request(server.save(key, sent.want).catch((): CheckReply => 'unknown'));
    // 이미 지난 회차다. 화면이 새 회차로 바뀌므로 남은 체크를 보내지 않는다
    if (reply === 'stale') update({ steps: {} });
    else setStep(key, settleWrite(state.steps[key], sent, reply));
  };

  const read = async () => {
    const snapshot = await request(server.read().catch((): CheckSnapshot => ({ status: 'unknown' })));
    if (snapshot.status === 'stale') return update({ steps: {} });
    const settled = keysTo('read').map((key) => {
      const step = state.steps[key];
      if (snapshot.status === 'current') return [key, settleRead(step, snapshot.checked.includes(key))] as const;
      return [key, { ...step, notice: snapshot.status === 'login' ? 'login' : 'unread' } satisfies StepSync] as const;
    });
    update({ steps: { ...state.steps, ...Object.fromEntries(settled) } });
  };

  const sendAll = async () => {
    while (!held) {
      const [next] = keysTo('write');
      if (next) {
        await save(next);
        continue;
      }
      const unsure = keysTo('read');
      if (unsure.length === 0) break;
      if (!unsure.some((key) => state.steps[key].notice === 'checking')) {
        // 응답만 늦은 저장이 끝날 시간을 준다. 그사이 새로 누른 것이 있으면 먼저 저장한다
        await new Promise((resolve) => setTimeout(resolve, READ_DELAY_MS));
        if (held || keysTo('write').length > 0) continue;
      }
      await read();
    }
    running = null;
  };
  const run = () => {
    if (!running && !held && Object.values(state.steps).some(todo)) running = sendAll();
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggle: (key, shown) => {
      const step = state.steps[key] ?? { want: shown, server: shown, saved: shown, doubt: false, notice: null, taps: 0 };
      setStep(key, { ...step, want: !shown, notice: null, taps: step.taps + 1 });
      run();
    },
    retry: (key) => {
      const step = state.steps[key];
      if (step?.notice !== 'unread' && step?.notice !== 'differs') return;
      setStep(key, { ...step, notice: 'checking' });
      run();
    },
    flushAndHold: async (ms) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([running, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
      clearTimeout(timer);
      held = true;
    },
    release: () => {
      held = false;
      run();
    },
    isSending: () => sending,
  };
}
