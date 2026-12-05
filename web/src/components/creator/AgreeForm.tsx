'use client';

import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { AgreeState } from '@/app/studio/terms-actions';
import { TERMS_REQUIRED } from '@/lib/creator/terms';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './creator.module.css';

interface Props {
  /** 서버 액션: A04 제작자로 시작하기 또는 기존 제작자의 새 약관 동의 */
  action: (prev: AgreeState, data: FormData) => Promise<AgreeState>;
  termsVersion: string;
  /** 약관 전문(서버에서 그린 것) */
  terms: ReactNode;
  checkLabel: string;
  submitLabel: string;
  pendingLabel: string;
  /** 버튼 아래 작은 안내 */
  note?: ReactNode;
}

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 다시 누르면 이미 처리됐는지 먼저 확인해요.';

/**
 * 약관 전문 + 비어 있는 동의 체크 + 버튼. 동의하지 않고 누르면 체크로 포커스하고 이유를 바로 아래에 보여 준다.
 * 체크박스가 있는 폼이라 form action 대신 onSubmit에서 액션을 부른다(제출 뒤 React가 폼을 초기화하지 않게).
 */
export function AgreeForm({ action: serverAction, termsVersion, terms, checkLabel, submitLabel, pendingLabel, note }: Props) {
  const id = useId();
  const boxRef = useRef<HTMLInputElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [local, setLocal] = useState<AgreeState>({});
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: AgreeState, data: FormData): Promise<AgreeState> => {
    try {
      return await serverAction(prev, data);
    } catch (error) {
      unstable_rethrow(error); // 성공 → 제작 공간 이동(리디렉션)
      return { formError: OFFLINE, seq: Date.now() };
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
      setLocal({ error: TERMS_REQUIRED, seq: Date.now() });
      return;
    }
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form onSubmit={submit} className={styles.agreeForm} noValidate>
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
          onChange={(e) => {
            setAgreed(e.target.checked);
            if (e.target.checked) setLocal({ seq: Date.now() });
          }}
        />
        {checkLabel}
      </label>
      {shown.error && (
        <p id={`${id}-err`} className={studio.error}>
          {shown.error}
        </p>
      )}
      <div className={styles.buttons}>
        <button type="submit" className={`${ui.button} ${ui.key}`} disabled={pending || !ready} aria-busy={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
      {note && <p className={styles.meta}>{note}</p>}
    </form>
  );
}
