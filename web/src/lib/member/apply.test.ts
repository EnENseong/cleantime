import { describe, expect, it } from 'vitest';
import { seedFreePackRow } from '../catalog/seed-source';
import { toPackDetail } from '../catalog/rows';
import { applyHref, applyTitle, applyValuesFrom, firstErrorField, monthDay, parseApply, suggestFromLastDone, weekendShortcut } from './apply';

const bathroom = toPackDetail(seedFreePackRow('bathroom-corners')!);
const drum = toPackDetail(seedFreePackRow('washer-drum')!);
const TODAY = '2026-11-27'; // 금요일

const values = (over: Partial<{ firstDue: string; cycle: string; lastDone: string }> = {}) => ({
  firstDue: '2026-12-03',
  cycle: '14',
  lastDone: '',
  ...over,
});

describe('weekendShortcut', () => {
  it('평일이면 다가오는 토요일', () => {
    expect(weekendShortcut('2026-11-27')).toBe('2026-11-28'); // 금 → 토
    expect(weekendShortcut('2026-11-30')).toBe('2026-12-05'); // 월 → 토 (월 경계)
  });
  it('토·일요일이면 오늘', () => {
    expect(weekendShortcut('2026-11-28')).toBe('2026-11-28');
    expect(weekendShortcut('2026-11-29')).toBe('2026-11-29');
  });
});

describe('suggestFromLastDone', () => {
  it('마지막 청소일 + 주기, 월·연 경계를 넘는다', () => {
    expect(suggestFromLastDone('2026-11-20', 14)).toBe('2026-12-04');
    expect(suggestFromLastDone('2026-12-25', 14)).toBe('2027-01-08');
  });
});

describe('parseApply', () => {
  it('대표 입력: 두 부위·14일·첫 예정일', () => {
    const r = parseApply(bathroom, ['faucet', 'sink-pedestal'], values(), TODAY);
    expect(r).toEqual({
      ok: true,
      input: { routineId: 'bathroom-corners', areaIds: ['sink-pedestal', 'faucet'], firstDue: '2026-12-03', cycleDays: 14 },
    });
  });

  it('화장실 0곳은 거절, 없는 부위는 버린다', () => {
    const r = parseApply(bathroom, ['nope'], values(), TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.areas).toBeDefined();
  });

  it('부위 없는 드럼 팩은 빈 선택 허용', () => {
    const r = parseApply(drum, [], values({ cycle: '30' }), TODAY);
    expect(r.ok && r.input.areaIds).toEqual([]);
  });

  it.each(['0', '-1', '366', '1.5', 'abc', ''])('주기 %s 는 오류', (cycle) => {
    const r = parseApply(bathroom, ['faucet'], values({ cycle }), TODAY);
    expect(!r.ok && r.errors.cycle).toBeTruthy();
  });

  it('첫 예정일 형식·범위 오류', () => {
    for (const firstDue of ['2026-02-30', '', '2028-01-01']) {
      const r = parseApply(bathroom, ['faucet'], values({ firstDue }), TODAY);
      expect(!r.ok && r.errors.firstDue).toBeTruthy();
    }
  });

  it('마지막 청소일은 오늘 이전만', () => {
    expect(parseApply(bathroom, ['faucet'], values({ lastDone: '2026-11-28' }), TODAY).ok).toBe(false);
    expect(parseApply(bathroom, ['faucet'], values({ lastDone: '2026-11-27' }), TODAY).ok).toBe(true);
  });
});

describe('표시', () => {
  it('monthDay·applyTitle', () => {
    expect(monthDay('2026-12-03')).toBe('12월 3일');
    expect(applyTitle(bathroom, 2)).toBe('화장실 구석 청소 · 2곳');
    expect(applyTitle(drum, 0)).toBe('드럼 세탁조·고무패킹 관리');
  });
});

describe('applyHref', () => {
  it('선택을 유지한 U04 주소', () => {
    expect(applyHref('bathroom-corners', ['sink-pedestal', 'faucet'])).toBe('/packs/bathroom-corners/apply?areas=sink-pedestal,faucet');
    expect(applyHref('washer-drum', [])).toBe('/packs/washer-drum/apply');
  });
});

describe('firstErrorField', () => {
  it('화면 순서상 첫 오류 칸을 고른다', () => {
    expect(firstErrorField({ lastDone: 'x', cycle: 'y' })).toBe('cycle');
    expect(firstErrorField({ lastDone: 'x', firstDue: 'y' })).toBe('firstDue');
  });

  it('칸 오류가 없으면 null (부위 오류만 있거나 오류 없음)', () => {
    expect(firstErrorField({ areas: 'x' })).toBeNull();
    expect(firstErrorField({})).toBeNull();
    expect(firstErrorField(undefined)).toBeNull();
  });
});

describe('applyValuesFrom', () => {
  it('폼의 입력과 복원용 방식 값을 문자열로 (없으면 빈 문자열)', () => {
    const fd = new FormData();
    fd.set('firstDue', '2026-12-12');
    fd.set('cycle', '21');
    fd.set('dueMode', 'manual');
    expect(applyValuesFrom(fd)).toEqual({ firstDue: '2026-12-12', cycle: '21', lastDone: '', dueMode: 'manual', dueCustom: '', dueTouched: '' });
  });
});
