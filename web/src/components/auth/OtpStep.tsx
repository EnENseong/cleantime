'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { isCompleteOtp, NETWORK_MESSAGE, OTP_INCOMPLETE, otpFailureMessage } from '@/lib/auth/otp';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './auth.module.css';
import { OtpField, ResendButton, resendAvailableAt } from './OtpField';
import { useOnce } from './useOnce';

/** 확인 결과. 성공해서 다른 화면으로 이동(redirect)하면 값이 없다 */
type VerifyOutcome = { ok: boolean; code?: string; message?: string } | undefined | void;
type ResendOutcome = { ok: boolean; message?: string; wait?: number };

interface Props {
  email: string;
  /** 받은 주소·유효시간 등 안내(입력란 설명으로도 읽힌다) */
  hint: ReactNode;
  submitLabel: string;
  verify: (code: string) => Promise<VerifyOutcome>;
  resend: () => Promise<ResendOutcome>;
  onVerified?: () => void;
  onEditEmail: () => void;
  /** 처음 보낸 뒤의 안내(발송 실패면 없음) */
  sentNote: string | null;
  /** 다시 보냈을 때의 안내 */
  resentNote: string;
  /** 처음 발송이 실패했다면 그 문구와 기다릴 초 */
  sendError?: string;
  resendIn?: number;
}

/**
 * 12-L 인증번호 단계(가입·비밀번호 재설정 공용): 입력란 하나 + 여섯 칸 그림, 여섯 자리가 차면 한 번 자동 확인
 * (같은 번호로는 다시 자동 제출하지 않음), 다시 받기는 60초 잠금, 요청은 한 번에 하나.
 */
export function OtpStep({ email, hint, submitLabel, verify, resend, onVerified, onEditEmail, sentNote, resentNote, sendError, resendIn }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(sendError ? null : sentNote);
  const [sentAt, setSentAt] = useState<number | null>(() => (sendError ? null : Date.now()));
  const [availableAt, setAvailableAt] = useState(() => resendAvailableAt(resendIn));
  const lastAuto = useRef('');
  const checking = useOnce();
  const sending = useOnce();
  const hydrated = useHydrated();

  // 입력란으로 바로(휴대폰은 숫자 키보드가 곧바로 뜬다)
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function clearCode() {
    setCode('');
    lastAuto.current = '';
    inputRef.current?.focus();
  }

  async function submit(value: string) {
    if (!isCompleteOtp(value)) {
      setError(OTP_INCOMPLETE);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    const result = await checking.run(() => verify(value));
    if (!result || result === 'busy') return;
    if (result !== 'network' && result.ok) return onVerified?.();
    setError(result === 'network' ? NETWORK_MESSAGE : (result.message ?? otpFailureMessage(result.code, sentAt, Date.now())));
    clearCode();
  }

  function change(value: string) {
    setCode(value);
    if (error) setError(null);
    if (isCompleteOtp(value) && lastAuto.current !== value) {
      lastAuto.current = value;
      void submit(value);
    }
  }

  async function again() {
    setError(null);
    setStatus(null);
    const result = await sending.run(resend);
    if (!result || result === 'busy') return;
    if (result === 'network') return setError(NETWORK_MESSAGE);
    if (!result.ok) {
      setError(result.message ?? '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
      if (result.wait) setAvailableAt(resendAvailableAt(result.wait));
      return;
    }
    setSentAt(Date.now());
    setAvailableAt(resendAvailableAt());
    setStatus(resentNote);
    clearCode();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(code);
  }

  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const locked = checking.pending || !hydrated;
  return (
    <>
      <p className={styles.sentTo}>
        <b>{email}</b>
        <button type="button" className={styles.textButton} onClick={onEditEmail} disabled={checking.pending}>
          이메일 주소 수정
        </button>
      </p>
      <p className={styles.hint} id={hintId}>
        {hint}
      </p>
      {sendError && !status && !error && <p className={styles.formError} role="alert">{sendError}</p>}
      <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor={`${id}-code`}>인증번호 6자리</label>
          <OtpField id={`${id}-code`} value={code} onChange={change} invalid={Boolean(error)} describedBy={error ? `${errorId} ${hintId}` : hintId} inputRef={inputRef} />
          {error && <p className={styles.error} id={errorId} role="alert">{error}</p>}
        </div>
        <button type="submit" className={`${ui.button} ${styles.submit}`} disabled={locked} aria-disabled={locked} aria-busy={checking.pending}>
          {checking.pending ? '확인하는 중…' : submitLabel}
        </button>
      </form>
      <div className={styles.verifyFoot}>
        <ResendButton availableAt={availableAt} pending={sending.pending} onResend={again} />
        <p className={styles.live} role="status" aria-live="polite">{status}</p>
      </div>
    </>
  );
}
