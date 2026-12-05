'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { todayInSeoul, type ISODate } from '@/lib/date';
import { nextToday } from '@/lib/member/due-plan';

/**
 * 11-2C-2A: 열어 둔 U04의 한국 날짜 기준. 서버가 그린 날에서 시작해, 1분마다·탭으로 돌아올 때·칩을 누를 때 다시 확인한다.
 * 기기 날짜가 앞서면 그 날로 넘어가고(자정·이틀 경과), 뒤처지면 기준은 그대로 두고 skew로 알린다.
 * 렌더 중에는 기기 시계를 읽지 않는다(하이드레이션 불일치 방지).
 */
export function useSeoulToday(rendered: ISODate) {
  const [now, setNow] = useState({ today: rendered, skew: false });
  const current = useRef(now);
  const check = useCallback((): ISODate => {
    const next = nextToday(current.current.today, todayInSeoul());
    if (next.today !== current.current.today || next.skew !== current.current.skew) {
      current.current = next;
      setNow(next);
    }
    return next.today;
  }, []);
  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState !== 'hidden') check();
    };
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [check]);
  return { today: now.today, skew: now.skew, rendered, check };
}
