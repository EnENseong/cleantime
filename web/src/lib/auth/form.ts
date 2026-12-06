export type AuthMode = 'login' | 'signup';

export interface AuthFormState {
  status: 'idle' | 'error' | 'confirm';
  fieldErrors: { email?: string; password?: string };
  formError?: string;
  /** 실패 후 다시 입력하지 않도록 돌려주는 이메일 (비밀번호는 돌려주지 않는다) */
  email?: string;
  /** 12-L confirm: 로그인하려다 가입 인증이 안 끝난 것을 알게 된 경우 */
  unconfirmed?: boolean;
  /** 12-L confirm: 인증번호를 보내지 못한 경우(요청 제한 등). 입력 단계는 그대로 보여 준다 */
  sendError?: string;
  /** 12-L confirm: 다시 받기까지 기다릴 초(서버가 알려 준 값, 없으면 기본 60초) */
  resendIn?: number;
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

/** 12-L: 이메일만 검사(인증번호 발송·확인). 비밀번호 규칙과 같은 이메일 규칙을 쓴다 */
export function validateEmail(raw: unknown): { ok: true; email: string } | { ok: false; error: string } {
  const check = validateCredentials(raw, 'placeholder', 'login');
  return check.ok ? { ok: true, email: check.email } : { ok: false, error: check.state.fieldErrors.email ?? '이메일을 확인해 주세요.' };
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
export function authErrorMessage(code: string | undefined, mode: AuthMode): string {
  switch (code) {
    case 'invalid_credentials':
      return '이메일 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.';
    case 'email_not_confirmed':
      return '가입 인증이 아직 끝나지 않았어요. 메일로 받은 인증번호를 입력해 주세요.';
    case 'user_already_exists':
    case 'email_exists':
      return '이미 가입된 이메일이에요. 로그인으로 전환해 주세요.';
    case 'weak_password':
      return `더 안전한 비밀번호를 써 주세요(${PASSWORD_MIN}자 이상, 흔한 비밀번호 제외).`;
    case 'over_email_send_rate_limit':
      return '인증 메일을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요.';
    // 12-L: 사용자 지정 SMTP 연결 뒤에는 생기지 않아야 하지만, 설정이 풀리면 다른 방법을 안내한다
    case 'email_address_not_authorized':
      return '지금은 이 주소로 인증 메일을 보낼 수 없어요. ‘Google로 계속하기’를 이용해 주세요.';
    case 'network':
      return '연결이 불안정해요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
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

export interface NewPasswordErrors {
  password?: string;
  confirm?: string;
}

/** 12-L 비밀번호 재설정: 새 비밀번호와 확인 칸. 서버에서도 같은 규칙으로 다시 검사한다 */
export function validateNewPassword(rawPassword: unknown, rawConfirm: unknown): { ok: true; password: string } | { ok: false; errors: NewPasswordErrors } {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  const confirm = typeof rawConfirm === 'string' ? rawConfirm : '';
  const errors: NewPasswordErrors = {};
  if (!password) errors.password = '새 비밀번호를 입력해 주세요.';
  else if (password.length < PASSWORD_MIN) errors.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
  else if (password.length > 72) errors.password = '비밀번호는 72자 이하로 써 주세요.';
  if (!errors.password) {
    if (!confirm) errors.confirm = '새 비밀번호를 한 번 더 입력해 주세요.';
    else if (confirm !== password) errors.confirm = '두 비밀번호가 달라요. 같은 비밀번호를 입력해 주세요.';
  }
  return errors.password || errors.confirm ? { ok: false, errors } : { ok: true, password };
}
