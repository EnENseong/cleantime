'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { signInAction, signUpAction } from '@/app/login/actions';
import { INITIAL_AUTH_STATE, PASSWORD_MIN, type AuthMode } from '@/lib/auth/form';
import { loginHref } from '@/lib/auth/redirect';
import { resetHref } from '@/lib/auth/recovery';
import ui from '../ui.module.css';
import styles from './auth.module.css';
import { PasswordInput } from './PasswordInput';
import { SignupVerify } from './SignupVerify';

interface Props {
  mode: AuthMode;
  /** 검증된 복귀 주소 (없으면 로그인 뒤 내 일정) */
  next: string | null;
}

/** 이메일 → 비밀번호 → 주 버튼 → 로그인·가입 전환. 복귀 주소는 실패·재시도·전환에도 유지한다 */
export function AuthForm({ mode, next }: Props) {
  const action = mode === 'signup' ? signUpAction : signInAction;
  const [state, formAction, pending] = useActionState(action, INITIAL_AUTH_STATE);
  const id = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const isSignup = mode === 'signup';
  // 12-L ‘이메일 주소 수정’: 그 인증 단계(state)를 닫고 같은 폼으로. 다시 제출하면 새 state가 와서 다시 열린다
  const [closed, setClosed] = useState<typeof state | null>(null);

  // 오류가 돌아오면 고칠 칸으로 포커스
  useEffect(() => {
    if (state.status !== 'error') return;
    (state.fieldErrors.email ? emailRef : passwordRef).current?.focus();
  }, [state]);

  useEffect(() => {
    if (closed === state) emailRef.current?.focus();
  }, [closed, state]);

  if (state.status === 'confirm' && closed !== state) {
    return (
      <SignupVerify
        email={state.email ?? ''}
        next={next}
        unconfirmed={state.unconfirmed}
        sendError={state.sendError}
        resendIn={state.resendIn}
        onEditEmail={() => setClosed(state)}
      />
    );
  }

  const emailError = state.fieldErrors.email;
  const passwordError = state.fieldErrors.password;
  return (
    <>
      <form className={styles.form} action={formAction} noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <div className={styles.field}>
          <label htmlFor={`${id}-email`}>이메일</label>
          <input
            ref={emailRef}
            id={`${id}-email`}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue={state.email}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? `${id}-email-error` : undefined}
          />
          {emailError && <p className={styles.error} id={`${id}-email-error`}>{emailError}</p>}
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-password`}>비밀번호</label>
          <PasswordInput
            inputRef={passwordRef}
            id={`${id}-password`}
            name="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={[isSignup ? `${id}-password-hint` : '', passwordError ? `${id}-password-error` : ''].filter(Boolean).join(' ') || undefined}
          />
          {isSignup && <span className={styles.hint} id={`${id}-password-hint`}>{PASSWORD_MIN}자 이상</span>}
          {passwordError && <p className={styles.error} id={`${id}-password-error`}>{passwordError}</p>}
          {!isSignup && (
            <Link className={styles.forgot} href={resetHref(next)}>
              비밀번호를 잊으셨나요?
            </Link>
          )}
        </div>
        {state.formError && <p className={styles.formError} role="alert">{state.formError}</p>}
        <button type="submit" className={`${ui.button} ${styles.submit}`} disabled={pending} aria-disabled={pending} aria-busy={pending}>
          {pending ? (isSignup ? '인증번호 보내는 중…' : '로그인하는 중…') : isSignup ? '인증번호 받기' : '로그인'}
        </button>
      </form>
      <p className={styles.switch}>
        {isSignup ? '이미 계정이 있나요?' : '처음이신가요?'}
        <Link href={loginHref(next, isSignup ? 'login' : 'signup')}>{isSignup ? '로그인' : '가입하기'}</Link>
      </p>
    </>
  );
}
