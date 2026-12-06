'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * 12-L: 서버 요청 하나를 한 번에 하나만(더블클릭·Enter 반복·자동 제출 겹침 방지).
 * 서버까지 가지 못한 경우(네트워크 오류)는 'network'로 돌려 화면이 안내하게 한다.
 * 액션이 redirect하면 이동하는 동안 pending을 그대로 둔다.
 */
export function useOnce() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(task: () => Promise<T>): Promise<T | 'network' | 'busy'> => {
    if (busy.current) return 'busy';
    busy.current = true;
    setPending(true);
    try {
      const result = await task();
      // redirect한 액션은 값 없이 끝난다 → 이동이 끝날 때까지 잠근 채로 둔다
      if (result === undefined) return result;
      busy.current = false;
      setPending(false);
      return result;
    } catch (error) {
      // redirect()는 Next가 처리하는 신호라 그대로 던진다
      if (error && typeof error === 'object' && 'digest' in error && String((error as { digest: unknown }).digest).startsWith('NEXT_REDIRECT')) throw error;
      busy.current = false;
      setPending(false);
      return 'network';
    }
  }, []);
  return { pending, run };
}
