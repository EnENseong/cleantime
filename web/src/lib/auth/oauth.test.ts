import { describe, expect, it } from 'vitest';
import { pendingSelection } from '../catalog/selection';
import { seedFreePackRow } from '../catalog/seed-source';
import { toPackDetail } from '../catalog/rows';
import { AUTH_NOTICE_TEXT, authCallbackUrl, callbackOutcome, failureNotice, loginWithNotice, parseAuthNotice } from './oauth';
import { decideRoute } from './routing';

const bathroom = toPackDetail(seedFreePackRow('bathroom-corners')!);
const returnTo = pendingSelection(bathroom, ['faucet', 'sink-pedestal']).returnTo;
const ORIGIN = 'http://localhost:3100';

describe('Google·이메일 공통 콜백 주소', () => {
  it('같은 복귀 주소(팩 + 두 부위)를 흐름 표시와 함께 싣는다', () => {
    const google = new URL(authCallbackUrl(ORIGIN, returnTo, 'google'));
    expect(google.origin + google.pathname).toBe('http://localhost:3100/auth/callback');
    expect(google.searchParams.get('next')).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet');
    expect(google.searchParams.get('flow')).toBe('google');
    const email = new URL(authCallbackUrl(ORIGIN, returnTo, 'email'));
    expect(email.searchParams.get('next')).toBe(google.searchParams.get('next'));
    expect(email.searchParams.get('flow')).toBe('email');
  });

  it('복귀 대상이 없거나 외부 주소면 next를 싣지 않는다 (→ 내 일정)', () => {
    expect(new URL(authCallbackUrl(ORIGIN, null, 'google')).searchParams.has('next')).toBe(false);
    expect(new URL(authCallbackUrl(ORIGIN, 'https://evil.example', 'google')).searchParams.has('next')).toBe(false);
  });
});

describe('콜백 결과 판정', () => {
  const cb = (q: Record<string, string>) => callbackOutcome(new URLSearchParams(q));

  it('code가 오면 세션 교환 후 같은 복귀 주소로', () => {
    expect(cb({ code: 'abc', next: returnTo, flow: 'google' })).toEqual({ type: 'exchange', code: 'abc', next: '/packs/bathroom-corners?areas=sink-pedestal,faucet' });
    expect(cb({ code: 'abc', flow: 'google' })).toEqual({ type: 'exchange', code: 'abc', next: '/schedule' });
  });

  it('Google 동의 취소는 선택을 유지한 로그인 화면 + 취소 안내', () => {
    const out = cb({ error: 'access_denied', error_description: 'user cancelled', next: returnTo, flow: 'google' });
    expect(out.type).toBe('login');
    if (out.type === 'login') {
      const url = new URL(out.to, 'http://x');
      expect(url.pathname).toBe('/login');
      expect(url.searchParams.get('next')).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet');
      expect(url.searchParams.get('error')).toBe('google_cancelled');
    }
  });

  it('Google 기타 실패·이메일 확인 링크 실패는 각자의 안내', () => {
    expect(failureNotice(new URLSearchParams({ error: 'server_error', flow: 'google' }))).toBe('google_failed');
    expect(failureNotice(new URLSearchParams({ flow: 'google' }))).toBe('google_failed');
    expect(failureNotice(new URLSearchParams({ error: 'access_denied', error_code: 'otp_expired' }))).toBe('confirm');
    expect(failureNotice(new URLSearchParams({}))).toBe('confirm');
  });

  it('안내 종류는 정해진 값만 받는다', () => {
    expect(parseAuthNotice('google_cancelled')).toBe('google_cancelled');
    expect(parseAuthNotice('<script>')).toBeNull();
    expect(AUTH_NOTICE_TEXT.google_cancelled).toContain('이메일로 로그인하거나 Google로 다시');
    expect(loginWithNotice('/schedule', 'confirm')).toBe('/login?next=%2Fschedule&error=confirm');
  });
});

describe('Site URL로 돌아온 코드', () => {
  it('`/?code=`는 콜백으로 넘겨 세션을 만든다', () => {
    expect(decideRoute('/', '?code=abc', false)).toEqual({ type: 'redirect', to: '/auth/callback?code=abc' });
    expect(decideRoute('/', '?code=abc', true)).toEqual({ type: 'redirect', to: '/auth/callback?code=abc' });
    expect(decideRoute('/', '', false)).toEqual({ type: 'next' });
  });
});
