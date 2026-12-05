'use client';

import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { agreeTermsAction, type AgreeState } from '@/app/studio/terms-actions';
import { APPLY_MESSAGES } from '@/lib/creator/apply-form';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './creator.module.css';

interface Props {
  termsVersion: string;
  terms: ReactNode;
  /** C01 첫 방문 안내인지, C02 편집 직전인지 */
  where: 'home' | 'edit';
}

/**
 * 기존 제작자(신청 이력 없이 제작자가 된 계정)의 약관 동의. 동의 전에도 내 팩·판매 내역은 읽을 수 있고,
 * 새 팩 작성·편집·전시 신청 전에 한 번만 받는다. 동의하면 서버가 화면을 다시 그려 이 안내가 사라진다.
 */
export function TermsGate({ termsVersion, terms, where }: Props) {
  const id = useId();
  const boxRef = useRef<HTMLInputElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [local, setLocal] = useState<AgreeState>({});
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: AgreeState, data: FormData): Promise<AgreeState> => {
    try {
      return await agreeTermsAction(prev, data);
    } catch (error) {
      unstable_rethrow(error);
      return { formError: '연결이 끊겨 결과를 받지 못했어요. 다시 누르면 이미 동의했는지 먼저 확인해요.', seq: Date.now() };
    }
  }, {});
  const shown = (local.seq ?? 0) > (state.seq ?? 0) ? local : state;

  useEffect(() => {
    if (shown.error) boxRef.current?.focus();
    else if (shown.formError) document.getElementById(`${id}-msg`)?.focus();
  }, [shown, id]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || pending) return;
    if (!agreed) {
      setLocal({ error: APPLY_MESSAGES.termsRequired, seq: Date.now() });
      return;
    }
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <section className={`${styles.section} ${styles.gate}`} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>제작자 약관에 한 번 동의해 주세요</h2>
      <p>
        {where === 'home'
          ? '지금까지 만든 팩과 판매 내역은 그대로 볼 수 있어요. 새 팩을 쓰거나 고치거나 전시를 신청하기 전에 한 번만 동의하면 돼요.'
          : '이 팩을 쓰거나 고치기 전에 제작자 약관에 한 번 동의해 주세요. 동의하면 바로 편집 화면이 열려요.'}
      </p>
      <form onSubmit={submit} className={studio.form} noValidate>
        <input type="hidden" name="termsVersion" value={termsVersion} />
        {shown.formError && (
          <p id={`${id}-msg`} tabIndex={-1} className={studio.formError} role="alert">
            {shown.formError}
          </p>
        )}
        {terms}
        <label className={styles.agree} data-invalid={Boolean(shown.error)}>
          <input
            ref={boxRef}
            type="checkbox"
            name="agree"
            checked={agreed}
            aria-invalid={Boolean(shown.error)}
            aria-describedby={shown.error ? `${id}-err` : undefined}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          제작자 약관을 읽고 동의합니다
        </label>
        {shown.error && (
          <p id={`${id}-err`} className={studio.error}>
            {shown.error}
          </p>
        )}
        <div className={styles.buttons}>
          <button type="submit" className={`${ui.button} ${ui.key}`} disabled={pending || !ready} aria-busy={pending}>
            {pending ? '저장하는 중…' : '동의하고 계속'}
          </button>
        </div>
      </form>
    </section>
  );
}
