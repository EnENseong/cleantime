'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { ISODate } from '@/lib/date';
import { useSeoulToday } from './useSeoulToday';

/** 열어 둔 내 일정이 한국 자정을 넘기면 서버 날짜로 한 번 다시 읽는다(‘오늘’과 밀림을 기기 시계로 정하지 않는다) */
export function DayWatch({ rendered }: { rendered: ISODate }) {
  const router = useRouter();
  const { today } = useSeoulToday(rendered);
  useEffect(() => {
    if (today > rendered) router.refresh();
  }, [today, rendered, router]);
  return null;
}
