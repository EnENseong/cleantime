'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { isISODate, type ISODate } from '@/lib/date';
import { initialCalendar, reduceCalendar, type CalendarAction, type CalendarState } from '@/lib/member/calendar';

/**
 * 달력의 보기·선택 날짜. 상세에 다녀오거나(뒤로 가기·‘내 일정으로’) 상세에서 새로고침한 뒤에도 같은 탭이면 이어진다.
 * 주소를 바꾸지 않으므로 서버를 다시 부르지 않는다. 다른 회원이거나 한국 날짜가 바뀌면 주간부터 다시 시작한다.
 */
interface Saved {
  owner: string;
  day: ISODate;
  state: CalendarState;
}

const KEY = 'agenda-calendar';
const listeners = new Set<() => void>();
/** undefined: 아직 저장소를 읽지 않음 */
let memory: Saved | null | undefined;

function parse(raw: string | null): Saved | null {
  const saved = raw ? (JSON.parse(raw) as Saved) : null;
  const { view, anchor, month, selected, forecast } = saved?.state ?? {};
  const valid = (view === 'week' || view === 'month') && isISODate(anchor ?? '') && isISODate(month ?? '') && typeof forecast === 'boolean' && (selected === null || isISODate(selected ?? ''));
  return valid ? saved : null;
}

function readSaved(): Saved | null {
  if (memory === undefined) {
    try {
      memory = parse(window.sessionStorage.getItem(KEY));
    } catch {
      memory = null;
    }
  }
  return memory;
}

function save(next: Saved): void {
  memory = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장소를 못 쓰면 새로고침 전까지만 이어진다
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function useCalendarState(owner: string, today: ISODate): [CalendarState, (action: CalendarAction) => void] {
  const read = useCallback(() => {
    const saved = readSaved();
    return saved?.owner === owner && saved.day === today ? saved.state : null;
  }, [owner, today]);
  const initial = useMemo(() => initialCalendar(today), [today]);
  const state = useSyncExternalStore(subscribe, read, () => null) ?? initial;
  const dispatch = useCallback(
    (action: CalendarAction) => save({ owner, day: today, state: reduceCalendar(read() ?? initialCalendar(today), action) }),
    [owner, today, read],
  );
  return [state, dispatch];
}
