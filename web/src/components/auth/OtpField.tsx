'use client';

import { useEffect, useState, type Ref } from 'react';
import { normalizeOtp, OTP_LENGTH, resendWait, RESEND_SECONDS } from '@/lib/auth/otp';
import styles from './otp.module.css';

interface FieldProps {
  id: string;
  value: string;
  onChange: (code: string) => void;
  invalid: boolean;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * 12-L 인증번호 입력: 실제 입력란은 하나(붙여넣기·자동완성·화면 읽기 프로그램),
 * 그 아래에 여섯 칸을 그려 몇 자리째인지 보이게 한다. 칸은 그림일 뿐이라 aria-hidden.
 */
export function OtpField({ id, value, onChange, invalid, describedBy, inputRef }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const cells = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] ?? '');
  const active = Math.min(value.length, OTP_LENGTH - 1);
  return (
    <div className={styles.otp} data-invalid={invalid || undefined}>
      <input
        ref={inputRef}
        id={id}
        name="code"
        className={styles.input}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        enterKeyHint="done"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        value={value}
        onChange={(event) => onChange(normalizeOtp(event.target.value))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      />
      <div className={styles.cells} aria-hidden="true">
        {cells.map((digit, i) => (
          <span key={i} className={styles.cell} data-filled={digit ? true : undefined} data-active={focused && i === active && value.length < OTP_LENGTH ? true : undefined}>
            {digit}
          </span>
        ))}
      </div>
    </div>
  );
}

interface ResendProps {
  /** 다시 받을 수 있는 시각(ms) */
  availableAt: number;
  pending: boolean;
  onResend: () => void;
}

/** ‘인증번호 다시 받기’: 보낸 뒤 60초(또는 서버가 알려 준 시간) 동안 잠근다 */
export function ResendButton({ availableAt, pending, onResend }: ResendProps) {
  const [now, setNow] = useState(() => Date.now());
  const wait = resendWait(availableAt, now);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [wait]);
  const locked = wait > 0 || pending;
  return (
    <button type="button" className={styles.resend} onClick={onResend} disabled={locked} aria-disabled={locked} aria-busy={pending}>
      {pending ? '보내는 중…' : wait > 0 ? `인증번호 다시 받기 (${wait}초)` : '인증번호 다시 받기'}
    </button>
  );
}

/** 처음 보낸 직후의 다시 받기 가능 시각 */
export function resendAvailableAt(seconds: number = RESEND_SECONDS): number {
  return Date.now() + seconds * 1000;
}
