'use client';

import { resendSignupCodeAction, verifySignupAction } from '@/app/login/actions';
import { OTP_TTL_MINUTES } from '@/lib/auth/otp';
import styles from './auth.module.css';
import { OtpStep } from './OtpStep';

interface Props {
  email: string;
  next: string | null;
  /** 로그인하려다 인증이 안 끝난 것을 알게 된 경우 */
  unconfirmed?: boolean;
  /** 처음 발송이 실패했다면 그 문구와 기다릴 초 */
  sendError?: string;
  resendIn?: number;
  onEditEmail: () => void;
}

/** 12-L 가입 인증: 같은 화면에서 6자리 인증번호 → 로그인 → 복귀 주소(next, 팩·고른 곳 포함) */
export function SignupVerify({ email, next, unconfirmed, sendError, resendIn, onEditEmail }: Props) {
  return (
    <div className={styles.verify}>
      <h2>{unconfirmed ? '가입 인증을 마쳐 주세요' : '이메일로 받은 인증번호를 입력해 주세요'}</h2>
      <OtpStep
        email={email}
        hint={
          <>
            {unconfirmed ? '이 이메일의 가입 인증이 아직 끝나지 않아 새 인증번호를 보냈어요. ' : ''}
            메일의 숫자 6자리는 {OTP_TTL_MINUTES}분 동안 쓸 수 있어요. 인증번호가 도착하지 않았다면 스팸메일함도 확인해 주세요.
            {!unconfirmed && ' 이미 가입한 이메일이면 메일이 가지 않아요. 로그인하거나 비밀번호를 찾아 주세요.'}
          </>
        }
        submitLabel="인증하고 시작하기"
        verify={(code) => verifySignupAction(email, code, next)}
        resend={() => resendSignupCodeAction(email)}
        onEditEmail={onEditEmail}
        sentNote="인증번호를 보냈어요."
        resentNote="새 인증번호를 보냈어요. 이전 번호는 쓸 수 없어요."
        sendError={sendError}
        resendIn={resendIn}
      />
    </div>
  );
}
