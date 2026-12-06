import { describe, expect, it } from 'vitest';
import { validateNewPassword } from './form';
import { isCompleteOtp, isNetworkFailure, normalizeOtp, OTP_LENGTH, OTP_TTL_MINUTES, otpFailureMessage, resendWait, retryAfterSeconds, sendFailureMessage } from './otp';
import { parseRecoveryCookie, passwordChangedHref, RECOVERY_COOKIE_OPTIONS, resetHref } from './recovery';
import { decideRoute } from './routing';

describe('인증번호 입력 (12-L)', () => {
  it('Supabase 설정과 같은 6자리·10분이어야 한다', () => {
    expect(OTP_LENGTH).toBe(6);
    expect(OTP_TTL_MINUTES).toBe(10);
  });

  it('붙여넣은 번호의 공백·하이픈·전각 숫자를 정리하고 6자리까지만 남겨야 한다', () => {
    expect(normalizeOtp('123 456')).toBe('123456');
    expect(normalizeOtp(' 123-456 ')).toBe('123456');
    expect(normalizeOtp('１２３４５６')).toBe('123456');
    expect(normalizeOtp('인증번호: 987654입니다')).toBe('987654');
    expect(normalizeOtp('12345678')).toBe('123456');
    expect(normalizeOtp(42)).toBe('');
  });

  it('여섯 자리 숫자만 완성으로 봐야 한다', () => {
    expect(isCompleteOtp('123456')).toBe(true);
    expect(isCompleteOtp('12345')).toBe(false);
    expect(isCompleteOtp('12345a')).toBe(false);
  });

  it('보낸 지 10분이 지나면 만료, 아니면 틀림/만료 안내를 해야 한다', () => {
    const sent = 1_000_000;
    expect(otpFailureMessage('otp_expired', sent, sent + 11 * 60_000)).toContain('만료됐어요');
    expect(otpFailureMessage('otp_expired', sent, sent + 60_000)).toContain('맞지 않거나');
    expect(otpFailureMessage('over_request_rate_limit', sent, sent)).toContain('잠시 후');
    expect(otpFailureMessage('network', null, sent)).toContain('연결');
  });

  it('요청 제한 응답에서 기다릴 초를 읽어야 한다', () => {
    expect(retryAfterSeconds('For security purposes, you can only request this after 42 seconds.')).toBe(42);
    expect(retryAfterSeconds('Email rate limit exceeded')).toBeNull();
    expect(sendFailureMessage('over_email_send_rate_limit', 42)).toContain('42초');
    expect(resendWait(10_500, 10_000)).toBe(1);
    expect(resendWait(10_000, 20_000)).toBe(0);
  });

  it('네트워크 실패를 구분해야 한다', () => {
    expect(isNetworkFailure({ name: 'AuthRetryableFetchError', status: 0 })).toBe(true);
    expect(isNetworkFailure({ name: 'AuthApiError', status: 400 })).toBe(false);
    expect(isNetworkFailure(null)).toBe(false);
  });

  it('발송 실패 문구가 가입 여부를 드러내지 않아야 한다', () => {
    for (const code of ['user_not_found', undefined, 'over_email_send_rate_limit']) {
      expect(sendFailureMessage(code, null)).not.toMatch(/가입되지|없는 계정|존재/);
    }
  });
});

describe('비밀번호 재설정 (12-L)', () => {
  it('새 비밀번호와 확인이 같고 6자 이상이어야 한다', () => {
    expect(validateNewPassword('abcdef', 'abcdef')).toEqual({ ok: true, password: 'abcdef' });
    expect(validateNewPassword('abc', 'abc')).toMatchObject({ ok: false, errors: { password: expect.stringContaining('6자') } });
    expect(validateNewPassword('abcdef', 'abcdeg')).toMatchObject({ ok: false, errors: { confirm: expect.stringContaining('달라요') } });
    expect(validateNewPassword('abcdef', '')).toMatchObject({ ok: false, errors: { confirm: expect.any(String) } });
  });

  it('복구 쿠키는 재설정 경로에만, 스크립트로 읽을 수 없게, 10분만', () => {
    expect(RECOVERY_COOKIE_OPTIONS).toMatchObject({ path: '/login/reset', httpOnly: true, sameSite: 'strict', maxAge: 600 });
  });

  it('깨진 복구 쿠키는 인증되지 않은 것으로 봐야 한다', () => {
    expect(parseRecoveryCookie(undefined)).toBeNull();
    expect(parseRecoveryCookie('nope')).toBeNull();
    expect(parseRecoveryCookie(JSON.stringify({ a: '', r: 'x', e: 'a@b.c' }))).toBeNull();
    expect(parseRecoveryCookie(JSON.stringify({ a: 't', r: 'r', e: 'a@b.c' }))).toEqual({ a: 't', r: 'r', e: 'a@b.c' });
  });

  it('복귀 주소(팩·고른 곳)를 재설정 → 로그인까지 들고 가야 한다', () => {
    const next = '/packs/bathroom-corners?areas=sink-pedestal,faucet';
    expect(resetHref(next)).toBe('/login/reset?next=%2Fpacks%2Fbathroom-corners%3Fareas%3Dsink-pedestal,faucet');
    expect(resetHref('https://evil.example')).toBe('/login/reset');
    expect(passwordChangedHref(next)).toBe('/login?next=%2Fpacks%2Fbathroom-corners%3Fareas%3Dsink-pedestal,faucet&notice=password_changed');
    expect(passwordChangedHref(null)).toBe('/login?notice=password_changed');
  });

  it('재설정 화면은 로그인 상태여도 내보내지 않고, 보호 경로도 아니어야 한다', () => {
    expect(decideRoute('/login/reset', '', true)).toEqual({ type: 'next' });
    expect(decideRoute('/login/reset', '', false)).toEqual({ type: 'next' });
  });
});

describe('인증번호 화면 스팸메일함 안내 (12-N)', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const NOTE = '인증번호가 도착하지 않았다면 스팸메일함도 확인해 주세요.';

  it('가입·비밀번호 재설정 인증번호 단계가 같은 안내를 보여야 한다', () => {
    for (const file of ['SignupVerify.tsx', 'ResetView.tsx']) {
      const source = readFileSync(join(__dirname, '../../components/auth', file), 'utf8');
      expect(source, file).toContain(NOTE);
    }
  });
});
