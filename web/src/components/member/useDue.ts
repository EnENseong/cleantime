'use client';

import { unstable_isUnrecognizedActionError } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { createDueSync, type DueSyncState } from '@/lib/member/due-sync';

/** 이 탭의 날짜 변경 상태(로그인이 끝나면 액션이 실행되지 않고 이 오류가 난다) */
export const dueSync = createDueSync(unstable_isUnrecognizedActionError);

export function useDue(): DueSyncState {
  return useSyncExternalStore(dueSync.subscribe, dueSync.getState, dueSync.getServerState);
}
