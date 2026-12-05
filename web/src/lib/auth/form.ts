export type AuthMode = 'login' | 'signup';

export interface AuthFormState {
  status: 'idle' | 'error' | 'confirm';
  fieldErrors: { email?: string; password?: string };
  formError?: string;
  /** 실패 후 다시 입력하지 않도록 돌려주는 이메일 (비밀번호는 돌려주지 않는다) */
  email?: string;
}

export const INITIAL_AUTH_STATE: AuthFormState = { status: 'idle', fieldErrors: {} };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN = 6; // Supabase 기본 최소 길이

export type CredentialCheck =
  | { ok: true; email: string; password: string }
  | { ok: false; state: AuthFormState };

export function parseAuthMode(raw: string | string[] | undefined): AuthMode {
  return (Array.isArray(raw) ? raw[0] : raw) === 'signup' ? 'signup' : 'login';
}

/** 입력 옆에 보여 줄 오류. 서버에서도 같은 규칙으로 다시 검사한다 */
export function validateCredentials(rawEmail: unknown, rawPassword: unknown, mode: AuthMode): CredentialCheck {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  const fieldErrors: AuthFormState['fieldErrors'] = {};
  if (!email) fieldErrors.email = '이메일을 입력해 주세요.';
  else if (!EMAIL.test(email) || email.length > 254) fieldErrors.email = '이메일 형식을 확인해 주세요. 예: name@example.com';
  if (!password) fieldErrors.password = '비밀번호를 입력해 주세요.';
  else if (mode === 'signup' && password.length < PASSWORD_MIN) {
    fieldErrors.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
  }
  if (fieldErrors.email || fieldErrors.password) {
    return { ok: false, state: { status: 'error', fieldErrors, email } };
  }
  return { ok: true, email, password };
}

/** Supabase Auth 오류 코드 → 사용자에게 보여 줄 문구 (원인은 서버 로그에만) */
/**
 * 12-D·12-F: 기본 메일 발송(사용자 지정 SMTP 없음)은 일부 주소로만 확인 메일을 보낸다.
 * 이메일 가입 화면에서만 미리 알린다. Google 가입이 모든 계정에서 된다고 단정하지 않는다
 */
export const SIGNUP_EMAIL_NOTE =
  '지금은 일부 이메일 주소로만 가입 확인 메일을 보낼 수 있어요. 메일이 오지 않으면 위의 ‘Google로 계속하기’를 이용해 주세요.';

export function authErrorMessage(code: string | undefined, mode: AuthMode): string {
  switch (code) {
    case 'invalid_credentials':
      return '이메일 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.';
    case 'email_not_confirmed':
      return '가입 확인 메일의 링크를 먼저 눌러 주세요. 확인 후 로그인할 수 있어요.';
    case 'user_already_exists':
    case 'email_exists':
      return '이미 가입된 이메일이에요. 로그인으로 전환해 주세요.';
    case 'weak_password':
      return `더 안전한 비밀번호를 써 주세요(${PASSWORD_MIN}자 이상, 흔한 비밀번호 제외).`;
    case 'over_email_send_rate_limit':
      return '확인 메일을 너무 자주 보냈어요. 잠시 후 다시 시도하거나 ‘Google로 계속하기’를 이용해 주세요.';
    // 12-D: 기본 메일 발송(사용자 지정 SMTP 없음)은 프로젝트 팀원 주소로만 보낸다. 다시 시도해도 같으므로 다른 방법을 안내한다
    case 'email_address_not_authorized':
      return '지금은 이 주소로 가입 확인 메일을 보낼 수 없어요. ‘Google로 계속하기’로 가입해 주세요.';
    case 'over_request_rate_limit':
      return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    case 'email_address_invalid':
      return '사용할 수 없는 이메일 주소예요.';
    case 'signup_disabled':
      return '지금은 가입을 받지 않아요.';
    default:
      return mode === 'signup'
        ? '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'
        : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}
