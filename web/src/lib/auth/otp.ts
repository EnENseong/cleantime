/**
 * 12-L: 이메일 인증번호(가입 확인·비밀번호 재설정) 규칙. 화면·서버 공용 순수 함수.
 * 값은 Supabase Auth 설정과 같아야 한다(Email OTP length 6 · expiration 600초 · 사용자별 최소 간격 60초).
 * 인증번호 자체는 Supabase가 만들고 검증한다(앱은 저장하지 않는다).
 */
export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
export const RESEND_SECONDS = 60;

/** 어디에 쓰는 인증번호인지. 가입은 확인 토큰만, 재설정은 복구 토큰만 검증한다 */
export type OtpPurpose = 'signup' | 'recovery';

/** 붙여넣은 ‘123 456’·‘123-456’·전각 숫자도 받아 숫자 6자리까지만 남긴다 */
export function normalizeOtp(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const half = raw.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
  return half.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

export function isCompleteOtp(code: string): boolean {
  return new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code);
}

export const OTP_INCOMPLETE = `인증번호 ${OTP_LENGTH}자리를 모두 입력해 주세요.`;

/**
 * Supabase는 틀린 번호와 만료된 번호를 같은 코드(otp_expired)로 돌려준다.
 * 화면이 보낸 시각을 알고 있으면 유효시간이 지났는지로 문구를 나눈다.
 */
export function otpFailureMessage(code: string | undefined, sentAt: number | null, now: number): string {
  if (code === 'over_request_rate_limit') return '확인 요청이 많아요. 잠시 후 다시 시도해 주세요.';
  if (code === 'network') return NETWORK_MESSAGE;
  if (sentAt !== null && now - sentAt > OTP_TTL_MINUTES * 60_000) {
    return `인증번호가 만료됐어요(${OTP_TTL_MINUTES}분). ‘인증번호 다시 받기’를 눌러 주세요.`;
  }
  return '인증번호가 맞지 않거나 만료됐어요. 메일의 숫자를 다시 확인해 주세요.';
}

export const NETWORK_MESSAGE = '연결이 불안정해요. 인터넷 연결을 확인하고 다시 시도해 주세요.';

/** Supabase 오류가 네트워크 실패(응답 없음)인지 */
export function isNetworkFailure(error: { name?: string; status?: number } | null | undefined): boolean {
  return Boolean(error && (error.name === 'AuthRetryableFetchError' || error.status === 0));
}

/** ‘For security purposes, you can only request this after 42 seconds.’ → 42 */
export function retryAfterSeconds(message: string | undefined): number | null {
  const match = message?.match(/after (\d+) seconds?/i);
  if (!match) return null;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 3600 ? seconds : null;
}

/** 다시 받기까지 남은 초 (보낸 시각 기준) */
export function resendWait(availableAt: number, now: number): number {
  return Math.max(0, Math.ceil((availableAt - now) / 1000));
}

/** 메일 발송 실패 문구. 가입 여부가 드러나지 않도록 계정 유무와 관계없는 말만 쓴다 */
export function sendFailureMessage(code: string | undefined, wait: number | null): string {
  if (code === 'network') return NETWORK_MESSAGE;
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return wait ? `메일을 너무 자주 요청했어요. ${wait}초 뒤에 다시 받을 수 있어요.` : '메일을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요.';
  }
  if (code === 'email_address_invalid') return '사용할 수 없는 이메일 주소예요. 주소를 확인해 주세요.';
  return '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
}
