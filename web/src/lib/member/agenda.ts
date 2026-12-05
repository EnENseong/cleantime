import { addDays, weekdayKo, type ISODate } from '../date';
import { bucketOf } from '../schedule';

/**
 * 11-2B 내 일정(U01) 배치 규칙(순수). 화면을 열면 먼저 볼 한 건(대표)을 고르고, 나머지는 한 번씩만 나눈다.
 * 대표 우선순위: 오늘 예정 → 가장 오래 밀린 일정 → 가장 가까운 미래 일정.
 * 미래 일정은 한국 날짜 기준 이번 주 일요일까지와 그 이후로 나눈다(주는 월–일).
 */
export interface AgendaItem {
  id: string;
  nextDueDate: ISODate;
  /** 등록 시각(ISO). 같은 예정일이면 먼저 등록한 일정이 앞(11-2C) */
  createdAt?: string;
}

/** 예정일 → 등록 시각 → 일정 ID 순. 같은 데이터면 언제 열어도 같은 대표가 나온다(11-2C) */
export function compareAgenda(a: AgendaItem, b: AgendaItem): number {
  return a.nextDueDate.localeCompare(b.nextDueDate) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);
}

export type FocusReason = 'today' | 'overdue' | 'upcoming';

/** 대표 카드의 먼지 수(11-2E-2): 오늘 1, 밀림 2. 미래 일정이나 오늘 이미 끝낸 일정에는 없다 */
export function dustCount(reason: FocusReason, doneToday: boolean): 0 | 1 | 2 {
  if (doneToday || reason === 'upcoming') return 0;
  return reason === 'today' ? 1 : 2;
}

export interface Agenda<T extends AgendaItem> {
  focus: { item: T; reason: FocusReason } | null;
  /** 대표를 뺀 나머지 오늘 일정(예정일·등록 순) */
  restToday: T[];
  /** 대표를 뺀 나머지 밀린 일정(오래된 순) */
  restOverdue: T[];
  /** 대표를 뺀 미래 일정 중 이번 주 일요일까지 */
  thisWeek: T[];
  /** 그 이후 */
  later: T[];
  /** 이번 주 일요일 */
  weekEnd: ISODate;
  /** 원래 개수(대표 포함) */
  counts: { today: number; overdue: number; upcoming: number };
}

/** 한국 날짜 기준 이번 주(월–일)의 일요일. 오늘이 일요일이면 오늘 */
export function sundayOf(today: ISODate): ISODate {
  const index = ['일', '월', '화', '수', '목', '금', '토'].indexOf(weekdayKo(today));
  return addDays(today, (7 - index) % 7);
}

export function planAgenda<T extends AgendaItem>(items: readonly T[], today: ISODate): Agenda<T> {
  // 예정일 → 등록 시각 → 일정 ID(DB가 돌려주는 순서에 기대지 않는다)
  const sorted = [...items].sort(compareAgenda);
  const today_ = sorted.filter((i) => bucketOf(i.nextDueDate, today) === 'today');
  const overdue = sorted.filter((i) => bucketOf(i.nextDueDate, today) === 'overdue');
  const upcoming = sorted.filter((i) => bucketOf(i.nextDueDate, today) === 'upcoming');

  const focus =
    today_.length > 0
      ? { item: today_[0], reason: 'today' as const }
      : overdue.length > 0
        ? { item: overdue[0], reason: 'overdue' as const }
        : upcoming.length > 0
          ? { item: upcoming[0], reason: 'upcoming' as const }
          : null;
  const notFocus = (i: T) => i !== focus?.item;
  const weekEnd = sundayOf(today);
  const future = upcoming.filter(notFocus);

  return {
    focus,
    restToday: today_.filter(notFocus),
    restOverdue: overdue.filter(notFocus),
    thisWeek: future.filter((i) => i.nextDueDate <= weekEnd),
    later: future.filter((i) => i.nextDueDate > weekEnd),
    weekEnd,
    counts: { today: today_.length, overdue: overdue.length, upcoming: upcoming.length },
  };
}

/** 머리 요약 한 줄 */
export function agendaSummary(counts: Agenda<AgendaItem>['counts']): string {
  const parts = [
    counts.today ? `오늘 ${counts.today}건` : '오늘 예정 없음',
    counts.overdue ? `밀린 청소 ${counts.overdue}건` : null,
    counts.upcoming ? `다가오는 청소 ${counts.upcoming}건` : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

/** 머리 날짜: ‘12월 2일 수요일’ */
export function agendaDateLine(today: ISODate): string {
  const [, m, d] = today.split('-').map(Number);
  return `${m}월 ${d}일 ${weekdayKo(today)}요일`;
}
