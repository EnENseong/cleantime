import { describe, expect, it } from 'vitest';
import { pickHost, pickScrollMode, shouldRelock } from './scroll-mode';

describe('모바일 스크롤 안정화 판정 (12-H)', () => {
  it('터치 기기는 실제 스크롤 위치, 마우스 기기는 보간·정착을 써야 한다', () => {
    expect(pickScrollMode(true)).toBe('direct');
    expect(pickScrollMode(false)).toBe('follow');
    expect(pickScrollMode(true, 'follow')).toBe('follow');
    expect(pickScrollMode(false, 'direct')).toBe('direct');
    expect(pickScrollMode(true, 'zzz')).toBe('direct');
  });

  it('주소창·앱 막대 정도의 높이 변화에는 장면 높이 단위를 바꾸지 않아야 한다', () => {
    const locked = { width: 390, height: 664 };
    expect(shouldRelock(null, locked)).toBe(true);
    expect(shouldRelock(locked, { width: 390, height: 720 })).toBe(false);
    expect(shouldRelock(locked, { width: 390, height: 608 })).toBe(false);
  });

  it('회전(폭 변화)이나 큰 높이 변화에는 다시 재야 한다', () => {
    const locked = { width: 390, height: 664 };
    expect(shouldRelock(locked, { width: 844, height: 340 })).toBe(true);
    expect(shouldRelock(locked, { width: 390, height: 400 })).toBe(true);
  });

  it('첫 장면이 보이면 화면 고정 캔버스, 마지막 장면만 보이면 그 구역의 캔버스를 써야 한다', () => {
    expect(pickHost('again', { opening: true, again: false })).toBe('room');
    expect(pickHost('room', { opening: false, again: true })).toBe('again');
    expect(pickHost('room', { opening: true, again: true })).toBe('room');
  });

  it('두 장면 모두 안 보이는 사이 구간에서는 캔버스를 옮기지 않아야 한다', () => {
    expect(pickHost('again', { opening: false, again: false })).toBe('again');
    expect(pickHost('room', { opening: false, again: false })).toBe('room');
  });
});
