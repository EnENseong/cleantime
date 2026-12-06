'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { abandonResetAction, changePasswordAction, sendResetCodeAction, verifyResetCodeAction } from '@/app/login/reset/actions';
import { PASSWORD_MIN, type NewPasswordErrors } from '@/lib/auth/form';
import { NETWORK_MESSAGE, OTP_TTL_MINUTES } from '@/lib/auth/otp';
import { loginHref } from '@/lib/auth/redirect';
import ui from '../ui.module.css';
import styles from './auth.module.css';
import { OtpStep } from './OtpStep';
import { PasswordInput } from './PasswordInput';
import { useOnce } from './useOnce';
import { useHydrated } from '../useHydrated';

type Step = 'email' | 'code' | 'password';
const STEP_LABEL: Record<Step, string> = { email: '이메일', code: '인증번호', password: '새 비밀번호' };
const STEPS: Step[] = ['email', 'code', 'password'];

/** 가입 여부를 드러내지 않는 발송 안내(가입된 주소든 아니든 같은 말) */
const SENT_NOTE = '입력한 주소로 가입된 계정이 있으면 인증번호를 보냈어요.';

interface Props {
  next: string | null;
  /** 이미 인증을 마친 복구 쿠키가 있으면 그 이메일 */
  verifiedEmail: string | null;
}

export function ResetView({ next, verifiedEmail }: Props) {
  const [step, setStep] = useState<Step>(verifiedEmail ? 'password' : 'email');
  const [email, setEmail] = useState(verifiedEmail ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // 단계가 바뀌면 제목으로 포커스(화면 읽기 프로그램이 새 단계를 읽는다). 첫 화면은 그대로
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // 인증번호 단계는 입력란이 스스로 포커스를 받는다(휴대폰 숫자 키보드)
    if (step !== 'code') titleRef.current?.focus();
  }, [step]);

  function sent(address: string) {
    setEmail(address);
    setStep('code');
  }

  function restart(message: string | null) {
    void abandonResetAction();
    setNotice(message);
    setStep('email');
  }

  return (
    <main className={ui.main}>
      <div className={styles.wrap}>
        <section className={styles.card} aria-labelledby="reset-title">
          <p className={styles.band}>청소때 계정</p>
          <div className={styles.body}>
            <h1 className={ui.h1} id="reset-title" ref={titleRef} tabIndex={-1}>
              {step === 'password' ? '새 비밀번호 정하기' : '비밀번호 재설정'}
            </h1>
            <ol className={styles.steps}>
              {STEPS.map((s, i) => (
                <li key={s} aria-current={s === step ? 'step' : undefined}>
                  {i + 1}. {STEP_LABEL[s]}
                </li>
              ))}
            </ol>
            {notice && <p className={styles.info} role="alert">{notice}</p>}
            {step === 'email' && <EmailStep initial={email} onSent={sent} />}
            {step === 'code' && (
              <OtpStep
                email={email}
                hint={`메일의 숫자 6자리는 ${OTP_TTL_MINUTES}분 동안 쓸 수 있어요. 인증번호가 도착하지 않았다면 스팸메일함도 확인해 주세요.`}
                submitLabel="인증번호 확인"
                verify={(code) => verifyResetCodeAction(email, code)}
                resend={() => sendResetCodeAction(email)}
                onVerified={() => {
                  setNotice(null);
                  setStep('password');
                }}
                onEditEmail={() => restart(null)}
                sentNote={SENT_NOTE}
                resentNote={`${SENT_NOTE} 이전 번호는 쓸 수 없어요.`}
              />
            )}
            {step === 'password' && <PasswordStep email={email} next={next} onExpired={(m) => restart(m)} />}
            <p className={styles.back}>
              <Link href={loginHref(next)} onClick={() => void abandonResetAction()}>
                로그인으로 돌아가기
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

function EmailStep({ initial, onSent }: { initial: string; onSent: (email: string) => void }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const send = useOnce();
  const hydrated = useHydrated();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('email') ?? '');
    setFieldError(null);
    setFormError(null);
    const result = await send.run(() => sendResetCodeAction(value));
    if (result === 'busy' || result === undefined) return;
    if (result === 'network') return setFormError(NETWORK_MESSAGE);
    if (result.fieldError) {
      setFieldError(result.fieldError);
      inputRef.current?.focus();
      return;
    }
    if (!result.ok) return setFormError(result.message ?? '메일을 보내지 못했어요.');
    onSent(result.email ?? value);
  }

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.hint}>가입한 이메일을 입력하면 비밀번호를 바꿀 수 있는 인증번호 6자리를 보내요.</p>
      <div className={styles.field}>
        <label htmlFor={`${id}-email`}>이메일</label>
        <input
          ref={inputRef}
          id={`${id}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={initial}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? `${id}-email-error` : undefined}
        />
        {fieldError && <p className={styles.error} id={`${id}-email-error`}>{fieldError}</p>}
      </div>
      {formError && <p className={styles.formError} role="alert">{formError}</p>}
      <button type="submit" className={`${ui.button} ${styles.submit}`} disabled={send.pending || !hydrated} aria-disabled={send.pending || !hydrated} aria-busy={send.pending}>
        {send.pending ? '보내는 중…' : '인증번호 받기'}
      </button>
    </form>
  );
}

function PasswordStep({ email, next, onExpired }: { email: string; next: string | null; onExpired: (message: string) => void }) {
  const id = useId();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useOnce();
  const hydrated = useHydrated();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setErrors({});
    setFormError(null);
    const result = await save.run(() => changePasswordAction(String(data.get('password') ?? ''), String(data.get('confirm') ?? ''), next));
    if (result === 'busy' || result === undefined) return;
    if (result === 'network' || result.code === 'network') return setFormError(NETWORK_MESSAGE);
    if (result.code === 'expired') return onExpired(result.message ?? '인증 시간이 지났어요. 인증번호를 다시 받아 주세요.');
    if (result.errors) {
      setErrors(result.errors);
      (result.errors.password ? passwordRef : confirmRef).current?.focus();
    }
    if (result.message) setFormError(result.message);
  }

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.hint}>
        <b>{email}</b> 계정의 새 비밀번호를 정해 주세요. 바꾸면 모든 기기에서 로그아웃되고, 새 비밀번호로 다시 로그인해요.
      </p>
      {/* 비밀번호 관리자가 어느 계정의 새 비밀번호인지 알 수 있게 */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className={styles.field}>
        <label htmlFor={`${id}-password`}>새 비밀번호</label>
        <PasswordInput
          inputRef={passwordRef}
          id={`${id}-password`}
          name="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={[`${id}-hint`, errors.password ? `${id}-password-error` : ''].filter(Boolean).join(' ')}
        />
        <span className={styles.hint} id={`${id}-hint`}>{PASSWORD_MIN}자 이상</span>
        {errors.password && <p className={styles.error} id={`${id}-password-error`}>{errors.password}</p>}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-confirm`}>새 비밀번호 확인</label>
        <PasswordInput
          inputRef={confirmRef}
          id={`${id}-confirm`}
          name="confirm"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirm)}
          aria-describedby={errors.confirm ? `${id}-confirm-error` : undefined}
        />
        {errors.confirm && <p className={styles.error} id={`${id}-confirm-error`}>{errors.confirm}</p>}
      </div>
      {formError && <p className={styles.formError} role="alert">{formError}</p>}
      <button type="submit" className={`${ui.button} ${styles.submit}`} disabled={save.pending || !hydrated} aria-disabled={save.pending || !hydrated} aria-busy={save.pending}>
        {save.pending ? '바꾸는 중…' : '비밀번호 바꾸기'}
      </button>
    </form>
  );
}
