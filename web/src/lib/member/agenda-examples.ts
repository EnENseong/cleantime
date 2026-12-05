import type { ISODate } from '../date';
import type { CompletionLog } from './calendar';
import { dueOf, judgeMove, type DueRow, type MoveServer } from './move';

/**
 * 11-2B 검토용 예시 일정(고정 날짜). 실제 회원 화면(/schedule)에는 쓰지 않고 /demo/agenda에서만 보여 준다.
 * 기준일 2026-12-01(화) · 오늘 0 · 밀림 2 · 예정 5(브리프 대표 시연). 팩 이름·주기·부위는 공개 팩과 같다.
 */
export const EXAMPLE_TODAY: ISODate = '2026-12-01';

export interface ExampleCard {
  id: string;
  routineId: string;
  title: string;
  areaNames: string[];
  nextDueDate: ISODate;
  cycleDays: number;
  lastDoneDate: ISODate | null;
  createdAt?: string;
}

const BASE: ExampleCard[] = [
  { id: 'ex-drum', routineId: 'washer-drum', title: '드럼 세탁조·고무패킹 관리', areaNames: [], nextDueDate: '2026-11-28', cycleDays: 30, lastDoneDate: null },
  { id: 'ex-gasket', routineId: 'creator-a9a45ef6-ee87-4173-b56e-819d9a0c89ec', title: '드럼 세탁기 고무패킹 관리', areaNames: [], nextDueDate: '2026-11-30', cycleDays: 30, lastDoneDate: null },
  { id: 'ex-bath', routineId: 'bathroom-corners', title: '화장실 구석 청소', areaNames: ['세면대 기둥 뒤', '수전 주변'], nextDueDate: '2026-12-03', cycleDays: 14, lastDoneDate: '2026-11-19' },
  { id: 'ex-lg', routineId: 'creator-85afbdb3-0fc3-4cd7-bc5c-6a4df816465f', title: 'LG 드럼세탁기 월간 통살균·고무패킹 관리', areaNames: [], nextDueDate: '2026-12-06', cycleDays: 30, lastDoneDate: '2026-11-06' },
  { id: 'ex-top', routineId: 'washer-top', title: '통돌이 세탁조 관리', areaNames: [], nextDueDate: '2026-12-09', cycleDays: 60, lastDoneDate: null },
  { id: 'ex-drain', routineId: 'drain-deep', title: '배수구 심층 세척', areaNames: [], nextDueDate: '2026-12-12', cycleDays: 30, lastDoneDate: '2026-11-12' },
  { id: 'ex-bed', routineId: 'bedding-long', title: '이불·베개 장기 관리', areaNames: [], nextDueDate: '2027-02-26', cycleDays: 90, lastDoneDate: '2026-11-28' },
];

const log = (scheduleId: string, roundNo: number, dueDate: ISODate, doneDate: ISODate): CompletionLog => ({ scheduleId, roundNo, dueDate, doneDate });

/** 기본 예시의 완료 기록: 마지막 완료일 + 주기 = 지금 예정일 */
const BASE_LOGS: CompletionLog[] = [
  log('ex-bath', 1, '2026-11-05', '2026-11-05'),
  log('ex-bath', 2, '2026-11-19', '2026-11-19'),
  log('ex-lg', 1, '2026-11-05', '2026-11-06'),
  log('ex-drain', 1, '2026-11-14', '2026-11-12'),
  log('ex-bed', 1, '2026-11-28', '2026-11-28'),
];

export const EXAMPLE_CASES = {
  base: { label: '오늘 0 · 밀림 2 · 예정 5', cards: BASE },
  today2: {
    label: '오늘 2건',
    cards: [
      { ...BASE[2], nextDueDate: EXAMPLE_TODAY },
      { ...BASE[5], nextDueDate: EXAMPLE_TODAY },
      BASE[0],
      { ...BASE[3], lastDoneDate: EXAMPLE_TODAY },
      BASE[6],
    ],
  },
  future1: { label: '미래 일정만 1건', cards: [BASE[2]] },
  // 11-2C: 오늘 완료해 다음 예정일로 넘어간 일정이 가장 가까워 대표가 된 경우 → ‘오늘 완료 결과 보기’
  doneToday: {
    label: '대표가 오늘 완료',
    // 화장실 구석 청소를 오늘(12.1) 완료 → 다음 12.15(14일). 다른 일정은 그 뒤라 이 일정이 대표가 된다
    cards: [{ ...BASE[2], nextDueDate: '2026-12-15', lastDoneDate: EXAMPLE_TODAY }, { ...BASE[4], nextDueDate: '2026-12-20' }, BASE[6]],
  },
  // 11-2C: 같은 예정일(11.28) 밀림 2건. 입력은 나중 등록이 먼저지만 먼저 등록한 일정이 대표
  sameDay: {
    label: '같은 예정일 2건',
    cards: [
      { ...BASE[1], nextDueDate: '2026-11-28', createdAt: '2026-11-25T09:00:00Z' },
      { ...BASE[0], createdAt: '2026-11-20T09:00:00Z' },
      BASE[2],
    ],
  },
  // 11-2F-1: 한 날에 예정 4건, 오늘 일찍 끝낸 청소와 같은 날 예정이 함께
  busy: {
    label: '한 날에 여러 건',
    cards: [
      { ...BASE[0], nextDueDate: EXAMPLE_TODAY },
      { ...BASE[1], nextDueDate: '2026-12-03' },
      BASE[2],
      { ...BASE[3], nextDueDate: '2026-12-03' },
      { ...BASE[4], nextDueDate: '2026-12-03' },
      { ...BASE[5], nextDueDate: '2026-12-31', lastDoneDate: EXAMPLE_TODAY },
      BASE[6],
    ],
  },
  // 11-2F-2: 12월 3일 예정이던 화장실을 5일에 완료 → 다음 19일(14일 주기). 기준일도 5일
  doneLate: {
    label: '3일 예정을 5일에 완료',
    today: '2026-12-05',
    cards: [...BASE.slice(0, 2), { ...BASE[2], nextDueDate: '2026-12-19', lastDoneDate: '2026-12-05' }, ...BASE.slice(3)],
  },
  // 11-2F-2: 주기가 짧은 청소가 몰리는 달(1·3·7·14·30·365일)
  short: {
    label: '짧은 주기 여러 건',
    cards: [1, 3, 7, 14, 30, 365].map((cycleDays, i) => ({ ...BASE[i + 1], nextDueDate: '2026-12-03', cycleDays, lastDoneDate: null })),
  },
  // 11-2F-1: 일정은 읽었지만 완료 기록만 실패
  logsError: { label: '완료 기록만 실패', cards: BASE },
  empty: { label: '일정 없음', cards: [] },
  error: { label: '조회 실패', cards: null },
} as const satisfies Record<string, { label: string; today?: ISODate; cards: readonly ExampleCard[] | null }>;

export type ExampleCase = keyof typeof EXAMPLE_CASES;

export function exampleToday(current: ExampleCase): ISODate {
  const example = EXAMPLE_CASES[current];
  return 'today' in example ? example.today : EXAMPLE_TODAY;
}

export function parseExampleCase(raw: string | string[] | undefined): ExampleCase {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value in EXAMPLE_CASES ? (value as ExampleCase) : 'base';
}

/** 예시 상황의 완료 기록. 오늘 완료한 상황은 그 기록을 더한다 */
export function exampleLogs(current: ExampleCase): CompletionLog[] {
  if (current === 'doneToday') return [...BASE_LOGS, log('ex-bath', 3, '2026-12-03', EXAMPLE_TODAY)];
  if (current === 'today2') return [...BASE_LOGS, log('ex-lg', 2, '2026-12-06', EXAMPLE_TODAY)];
  if (current === 'busy') return [...BASE_LOGS, log('ex-drain', 2, '2026-12-12', EXAMPLE_TODAY)];
  if (current === 'doneLate') return [...BASE_LOGS, log('ex-bath', 3, '2026-12-03', '2026-12-05')];
  if (current === 'short') return [];
  return BASE_LOGS;
}

/** /demo/agenda의 날짜 변경: 이 탭의 메모리에서만 같은 규칙(judgeMove)으로 바뀐다. 새로고침하면 처음으로 */
export function exampleMoves(current: ExampleCase): MoveServer {
  const today = exampleToday(current);
  const rows = new Map<string, DueRow>();
  const rowOf = (id: string): DueRow => {
    const card = EXAMPLE_CASES[current].cards?.find((c) => exampleId(current, c.id) === id);
    if (!card) throw new Error(`예시에 없는 일정: ${id}`);
    return rows.get(id) ?? { ...dueOf(card), request: null, lastDoneDate: card.lastDoneDate, undo: null };
  };
  return {
    fixedToday: today,
    move: async (id, ask) => {
      const { reply, row } = judgeMove(rowOf(id), ask, today, Date.now());
      rows.set(id, row);
      return reply;
    },
    read: async (id) => rowOf(id),
  };
}

/** 예시마다 날짜가 다르므로 바꾼 날짜가 다른 예시로 넘어가지 않게 */
export const exampleId = (current: ExampleCase, id: string) => `${current}-${id}`;
