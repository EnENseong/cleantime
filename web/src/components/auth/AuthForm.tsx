'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef } from 'react';
import { signInAction, signUpAction } from '@/app/login/actions';
import { INITIAL_AUTH_STATE, PASSWORD_MIN, type AuthMode } from '@/lib/auth/form';
import { loginHref } from '@/lib/auth/redirect';
import ui from '../ui.module.css';
import styles from './auth.module.css';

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

  // 오류가 돌아오면 고칠 칸으로 포커스
  useEffect(() => {
    if (state.status !== 'error') return;
    (state.fieldErrors.email ? emailRef : passwordRef).current?.focus();
  }, [state]);

  if (state.status === 'confirm') return <ConfirmSent email={state.email ?? ''} next={next} />;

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
          <input
            ref={passwordRef}
            id={`${id}-password`}
            name="password"
            type="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={[isSignup ? `${id}-password-hint` : '', passwordError ? `${id}-password-error` : ''].filter(Boolean).join(' ') || undefined}
          />
          {isSignup && <span className={styles.hint} id={`${id}-password-hint`}>{PASSWORD_MIN}자 이상</span>}
          {passwordError && <p className={styles.error} id={`${id}-password-error`}>{passwordError}</p>}
        </div>
        {state.formError && <p className={styles.formError} role="alert">{state.formError}</p>}
        <button type="submit" className={`${ui.button} ${styles.submit}`} disabled={pending} aria-disabled={pending} aria-busy={pending}>
          {pending ? (isSignup ? '가입하는 중…' : '로그인하는 중…') : isSignup ? '가입하기' : '로그인'}
        </button>
      </form>
      <p className={styles.switch}>
        {isSignup ? '이미 계정이 있나요?' : '처음이신가요?'}
        <Link href={loginHref(next, isSignup ? 'login' : 'signup')}>{isSignup ? '로그인' : '가입하기'}</Link>
      </p>
    </>
  );
}

function ConfirmSent({ email, next }: { email: string; next: string | null }) {
  return (
    <div className={styles.confirm} role="status">
      <h2>확인 메일을 보냈어요</h2>
      <p>
        <b>{email}</b>로 보낸 메일의 링크를 <b>이 브라우저에서</b> 열면 로그인되고
        {next ? ' 고르던 화면으로' : ' 내 일정으로'} 돌아와요.
      </p>
      <p className={styles.hint}>메일 확인을 마친 뒤 아래에서 로그인해도 같은 곳으로 돌아가요. 메일이 오지 않으면 이미 가입된 이메일일 수 있어요.</p>
      <Link className={ui.button} href={loginHref(next)}>
        로그인으로
      </Link>
    </div>
  );
}
