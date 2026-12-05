// 날짜는 시간대 없는 'YYYY-MM-DD' 문자열로 다룬다 (R02: 한국 날짜 기준, 일수 모델)
export type ISODate = string;

const ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function isISODate(value: string): boolean {
  if (!ISO_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toUTC(value: ISODate): Date {
  if (!isISODate(value)) {
    throw new Error(`올바른 날짜 형식(YYYY-MM-DD)이 아닙니다: ${value}`);
  }
  return new Date(`${value}T00:00:00Z`);
}

export function addDays(value: ISODate, days: number): ISODate {
  if (!Number.isInteger(days)) {
    throw new Error(`더할 일수는 정수여야 합니다: ${days}`);
  }
  return new Date(toUTC(value).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** to - from (일). to가 더 늦으면 양수 */
export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / DAY_MS);
}

export function weekdayKo(value: ISODate): string {
  return WEEKDAYS[toUTC(value).getUTCDay()];
}

/** 'M.D (요일)'. 기준일과 연도가 다르면 'YYYY.M.D (요일)' */
export function formatShort(value: ISODate, today: ISODate): string {
  const date = toUTC(value);
  const md = `${date.getUTCMonth() + 1}.${date.getUTCDate()}`;
  const prefix = value.slice(0, 4) === today.slice(0, 4) ? '' : `${date.getUTCFullYear()}.`;
  return `${prefix}${md} (${weekdayKo(value)})`;
}

/** 실제 서비스용: 주어진 시각의 한국(Asia/Seoul) 날짜 */
export function todayInSeoul(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
