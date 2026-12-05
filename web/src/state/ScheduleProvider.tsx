'use client';

import { createContext, useContext, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';
import { DEFAULT_SCENARIO } from '@/data/scenarios';
import { resolveToday } from '@/lib/clock';
import { initialState, scheduleReducer, type ScheduleAction, type ScheduleState } from './schedule-reducer';

interface ScheduleContextValue {
  state: ScheduleState;
  dispatch: Dispatch<ScheduleAction>;
}

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

/**
 * 예시 데이터 기반 모의 상태. 루트 레이아웃에 두어 화면을 이동해도 유지된다.
 * 새로고침하면 처음 상태로 돌아간다 (저장은 6회차).
 */
export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(scheduleReducer, undefined, () =>
    initialState(DEFAULT_SCENARIO, resolveToday()),
  );
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <ScheduleContext.Provider value={value}>{children}</ScheduleContext.Provider>;
}

export function useSchedule(): ScheduleContextValue {
  const value = useContext(ScheduleContext);
  if (!value) {
    throw new Error('useSchedule은 ScheduleProvider 안에서만 사용할 수 있습니다');
  }
  return value;
}
