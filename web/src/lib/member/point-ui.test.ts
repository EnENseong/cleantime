import { describe, expect, it } from 'vitest';
import { chargesLeft, entryReason, matchesFilter, parseLedgerFilter, roomToCap, seoulDayStartISO, signedPoints } from './ledger';
import { fitsCap, suggestUnit } from './point-rules';
import { bundleFillParam, chargeHref, chargeReturn, readBundleFill, readSingleFill, singleFillQuery, withQuery } from './return-fill';

describe('포인트 내역 규칙', () => {
  it('필터: 적립은 충전 제외 증가, 사용은 감소, 충전은 모의 충전', () => {
    expect(matchesFilter({ delta: 500, kind: 'signup_bonus' }, 'earn')).toBe(true);
    expect(matchesFilter({ delta: 1000, kind: 'charge' }, 'earn')).toBe(false);
    expect(matchesFilter({ delta: 1000, kind: 'charge' }, 'charge')).toBe(true);
    expect(matchesFilter({ delta: -500, kind: 'purchase' }, 'use')).toBe(true);
    expect(matchesFilter({ delta: -500, kind: 'purchase' }, 'all')).toBe(true);
    expect(parseLedgerFilter('use')).toBe('use');
    expect(parseLedgerFilter('nope')).toBe('all');
    expect(parseLedgerFilter(['charge'])).toBe('charge');
  });

  it('증감은 색 말고 기호로도 구분한다', () => {
    expect(signedPoints(3000)).toBe('+3,000P');
    expect(signedPoints(-500)).toBe('−500P');
  });

  it('팩이 있는 거래만 팩 이름을 붙인다', () => {
    expect(entryReason({ kind: 'purchase', memo: '드럼 관리', packId: 'p1' })).toEqual({ label: '구매', pack: '드럼 관리' });
    expect(entryReason({ kind: 'charge', memo: '모의 충전', packId: null })).toEqual({ label: '모의 충전', pack: null });
  });

  it('오늘 충전 횟수는 한국 날짜 0시부터 센다', () => {
    const now = new Date('2026-12-06T01:00:00Z'); // 한국 10시
    expect(seoulDayStartISO(now)).toBe('2026-12-05T15:00:00.000Z');
    const entries = [
      { kind: 'charge', createdAt: '2026-12-05T14:59:00Z' }, // 어제(한국 23:59)
      { kind: 'charge', createdAt: '2026-12-05T15:00:00Z' },
      { kind: 'charge', createdAt: '2026-12-06T00:30:00Z' },
      { kind: 'purchase', createdAt: '2026-12-06T00:40:00Z' },
    ];
    expect(chargesLeft(entries, now)).toBe(3);
    expect(roomToCap(49500)).toBe(500);
  });
});

describe('충전 금액', () => {
  it('상한을 넘는 금액은 고를 수 없다', () => {
    expect(fitsCap(5000, 45000)).toBe(true);
    expect(fitsCap(5000, 45001)).toBe(false);
  });

  it('부족분을 채우는 가장 작은 금액을 추천한다', () => {
    expect(suggestUnit(300)).toBe(1000);
    expect(suggestUnit(300, 1200)).toBe(3000);
    expect(suggestUnit(300, 9000)).toBe(5000);
    expect(suggestUnit(47500, 2000)).toBe(1000);
    expect(suggestUnit(49500)).toBeNull();
  });
});

describe('충전 뒤 구매 화면 복귀', () => {
  it('단일 팩 입력을 주소로 싣고 다시 읽는다(모양이 틀린 값은 버림)', () => {
    const q = singleFillQuery({ firstDue: '2026-12-10', cycle: '30', lastDone: '', dueMode: 'manual' });
    expect(q).toEqual({ due: '2026-12-10', cycle: '30', how: 'manual' });
    expect(readSingleFill(q)).toEqual({ firstDue: '2026-12-10', cycle: '30', lastDone: '', dueMode: 'manual' });
    expect(readSingleFill({ due: '2026-13-40' })).toBeNull();
    expect(readSingleFill({ due: '2026-12-10', cycle: 'x', how: 'evil' })).toEqual({ firstDue: '2026-12-10', cycle: '', lastDone: '', dueMode: 'manual' });
  });

  it('묶음 입력은 루틴별로 싣고 다시 읽는다', () => {
    const fill = bundleFillParam(
      { 'washer-drum': { firstDue: '2026-12-12', cycle: '28' }, 'drain-deep': { firstDue: '', cycle: '21' } },
      ['washer-drum', 'drain-deep'],
    );
    expect(fill).toBe('washer-drum~2026-12-12~28');
    expect(readBundleFill(fill)).toEqual({ 'washer-drum': { firstDue: '2026-12-12', cycle: '28' } });
    expect(readBundleFill('bad id~2026-12-12~1,x~nope')).toEqual({});
  });

  it('충전 주소는 앱 내부 구매 화면으로만 돌아간다', () => {
    const next = withQuery('/packs/p1/apply?areas=a,b', { due: '2026-12-10' });
    expect(next).toBe('/packs/p1/apply?areas=a,b&due=2026-12-10');
    const href = chargeHref(next, 200);
    expect(href.startsWith('/account/points/charge?next=')).toBe(true);
    expect(href.endsWith('&need=200')).toBe(true);
    expect(chargeReturn(new URL(href, 'http://x').searchParams.get('next'))).toBe('/packs/p1/apply?areas=a,b&due=2026-12-10');
    expect(chargeReturn('https://evil.example/packs/p1/apply')).toBeNull();
    expect(chargeReturn('/schedule')).toBeNull();
    expect(chargeHref('//evil.example', 0)).toBe('/account/points/charge');
  });
});
