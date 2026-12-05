import { describe, expect, it } from 'vitest';
import { addDays, diffDays, formatShort, isISODate, todayInSeoul, weekdayKo } from './date';

describe('날짜 유틸', () => {
  it('올바른 달력 날짜만 ISO 날짜로 인정해야 한다', () => {
    expect(isISODate('2026-11-26')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-1-5')).toBe(false);
  });

  it('월과 연도를 넘겨 일수를 더해야 한다', () => {
    expect(addDays('2026-11-26', 30)).toBe('2026-12-26');
    expect(addDays('2026-11-26', 90)).toBe('2027-02-24');
    expect(addDays('2026-10-27', -30)).toBe('2026-09-27');
  });

  it('정수가 아닌 일수나 잘못된 날짜는 거부해야 한다', () => {
    expect(() => addDays('2026-11-26', 1.5)).toThrow();
    expect(() => addDays('2026/11/26', 1)).toThrow();
  });

  it('두 날짜의 차이를 부호 있는 일수로 계산해야 한다', () => {
    expect(diffDays('2026-11-26', '2026-12-03')).toBe(7);
    expect(diffDays('2026-11-26', '2026-11-23')).toBe(-3);
  });

  it('요일과 짧은 날짜 형식을 한국어로 표시해야 한다', () => {
    expect(weekdayKo('2026-11-26')).toBe('목');
    expect(formatShort('2026-12-03', '2026-11-26')).toBe('12.3 (목)');
    expect(formatShort('2027-02-24', '2026-11-26')).toBe('2027.2.24 (수)');
  });

  it('UTC 자정 전후에도 한국 날짜를 돌려줘야 한다', () => {
    // 2026-11-25 15:30 UTC = 2026-11-26 00:30 KST
    expect(todayInSeoul(new Date('2026-11-25T15:30:00Z'))).toBe('2026-11-26');
    expect(todayInSeoul(new Date('2026-11-25T14:59:00Z'))).toBe('2026-11-25');
  });
});
