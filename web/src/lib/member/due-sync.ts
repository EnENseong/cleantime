import type { ISODate } from '../date';
import { READ_DELAY_MS } from './check-sync';
import { dueOf, isNewer, newRequest, type Change, type Due, type Movable, type MoveNotice, type MoveReply, type MoveServer, type Outcome } from './move';

/**
 * 11-2G 날짜 변경 상태. U01과 U05가 함께 보므로 화면(React) 밖에 하나만 둔다 — 화면을 옮겨도 저장과 실행 취소가 이어진다.
 * 서버가 준 일정과 여기 있는 값 가운데 더 새것을 보여 주므로, 저장한 뒤 목록 전체를 다시 읽지 않아도 된다.
 */
export interface DueSyncState {
  /** 저장이 확인된 예정일 */
  dues: Readonly<Record<string, Due>>;
  /** 저장 중인 일정이 보여 줄 날짜. 있는 동안 같은 일정은 다시 바꿀 수 없다 */
  pending: Readonly<Record<string, ISODate>>;
  notice: MoveNotice | null;
}

const START: DueSyncState = { dues: {}, pending: {}, notice: null };

export type ServerOf = Pick<MoveServer, 'move' | 'read'>;

export function createDueSync(isLogin: (error: unknown) => boolean = () => false) {
  let state = START;
  const listeners = new Set<() => void>();
  const update = (next: Partial<DueSyncState>) => {
    state = { ...state, ...next };
    listeners.forEach((notify) => notify());
  };

  const toReply = (error: unknown): MoveReply => ({ status: isLogin(error) ? 'login' : 'unknown' });

  /** 응답을 잃으면 저장된 값을 읽기만 한다. 자동으로 다시 저장하면 그사이 바뀐 날짜를 덮는다 */
  async function readBack(server: ServerOf, { id, base, request }: Change): Promise<[Outcome, Due]> {
    const due = await server.read(id).catch(() => null);
    if (!due) return ['unsure', base];
    if (!isNewer(due, base)) return ['failed', due];
    if (due.roundNo !== base.roundNo) return ['completed', due];
    // 날짜가 같아도 다른 탭의 변경일 수 있다. 내 요청 번호로만 판정한다
    return [due.request === request ? 'saved' : 'changed', due];
  }

  async function settle(server: ServerOf, change: Change, reply: MoveReply): Promise<[Outcome, Due]> {
    if (reply.status === 'unknown') {
      // 응답만 늦은 저장이 끝날 시간을 준다
      await new Promise((resolve) => setTimeout(resolve, READ_DELAY_MS));
      return readBack(server, change);
    }
    if (reply.status === 'moved') return ['saved', reply.due];
    if (reply.status !== 'changed') return [reply.status, change.base];
    return [reply.due.roundNo === change.base.roundNo ? 'changed' : 'completed', reply.due];
  }

  async function track(change: Change, work: () => Promise<[Outcome, Due]>) {
    const { id, to, base } = change;
    if (id in state.pending) return;
    update({ pending: { ...state.pending, [id]: to }, notice: { change, outcome: 'saving', due: base } });
    const [outcome, due] = await work();
    const pending = Object.fromEntries(Object.entries(state.pending).filter(([key]) => key !== id));
    const known = state.dues[id];
    update({ pending, dues: { ...state.dues, [id]: known && isNewer(known, due) ? known : due }, notice: { change, outcome, due } });
  }

  return {
    getState: () => state,
    getServerState: () => START,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** 날짜 변경·실행 취소·다시 시도 */
    save: (server: ServerOf, change: Change) =>
      track(change, async () => {
        const { id, base, to, undo, request } = change;
        const reply = await server.move(id, { request, roundNo: base.roundNo, version: base.version, to: undo ? null : to }).catch(toReply);
        return settle(server, change, reply);
      }),
    /** ‘다시 확인’: 읽기만 한다 */
    check: (server: ServerOf, change: Change) => track(change, () => readBack(server, change)),
    /** 안내에 머무는 동안 서버의 취소 시간이 지났다 */
    expire: (notice: MoveNotice) => {
      if (state.notice === notice) update({ notice: { ...notice, outcome: 'expired' } });
    },
    dismiss: () => update({ notice: null }),
  };
}

export type DueSync = ReturnType<typeof createDueSync>;

/** 서버가 준 일정에 이 탭에서 확인한 더 새로운 예정일과 저장 중인 날짜를 얹는다 */
export function withDue<T extends Movable>(schedule: T, state: DueSyncState): T {
  const server = dueOf(schedule);
  const known = state.dues[schedule.id];
  const due = known && isNewer(known, server) ? known : server;
  const nextDueDate = state.pending[schedule.id] ?? due.dueDate;
  if (due === server && nextDueDate === schedule.nextDueDate) return schedule;
  return { ...schedule, nextDueDate, roundNo: due.roundNo, dueVersion: due.version };
}

/** 방금 저장한 변경을 되돌리는 변경 */
export function undoOf({ change, due }: MoveNotice): Change {
  return { ...change, from: change.to, to: change.from, undo: true, base: due, request: newRequest() };
}
