import { isISODate, todayInSeoul, type ISODate } from './date';

const DEFAULT_DEMO_TODAY = '2026-11-26';

/**
 * 3회차는 예시 데이터가 기준일에 맞춰져 있어 날짜를 고정한다.
 * NEXT_PUBLIC_DEMO_TODAY=real 이면 실제 한국 날짜, YYYY-MM-DD면 그 날짜를 쓴다.
 * 개인 일정 저장(6회차) 이후에는 todayInSeoul()을 기본으로 바꾼다.
 */
export function resolveToday(raw: string | undefined = process.env.NEXT_PUBLIC_DEMO_TODAY): ISODate {
  if (raw === 'real') return todayInSeoul();
  if (raw && isISODate(raw)) return raw;
  return DEFAULT_DEMO_TODAY;
}
