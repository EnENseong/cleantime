'use client';

import { useEffect } from 'react';

/** 처리 결과 제목처럼 화면이 바뀐 직후 읽어야 할 요소로 포커스를 옮긴다 */
export function FocusOnMount({ targetId }: { targetId: string }) {
  useEffect(() => {
    document.getElementById(targetId)?.focus();
  }, [targetId]);
  return null;
}
