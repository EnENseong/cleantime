'use client';

import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { reviewCreatorAction, type DecisionState } from '@/app/admin/creators/actions';
import { APPLICATION_CHECKS, firstDecisionError, REJECT_REASON_MAX, type ApplicationCheckKey } from '@/lib/creator/apply-form';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from '../creator/creator.module.css';

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 입력은 그대로예요. 다시 누르면 이미 처리됐는지 먼저 확인해요.';

/**
 * M04 결정: ① 확인 두 가지(승인할 때) ② 반려 사유 한 문장(반려할 때) → ‘반려’ / ‘승인하고 제작자로 지정’.
 * 요청에는 화면이 연 신청 행 ID만 보낸다(다른 탭에서 처리됐으면 DB가 결과를 돌려준다). 처리 중 두 버튼 잠금.
 */
export function ApplicationDecisionForm({ applicationId, revision }: { applicationId: string; revision: number }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [checks, setChecks] = useState<Record<ApplicationCheckKey, boolean>>({ cleaning: false, target: false });
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState<string | null>(null);
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: DecisionState, data: FormData): Promise<DecisionState> => {
    try {
      return await reviewCreatorAction(prev, data);
    } catch (error) {
      unstable_rethrow(error);
      return { message: OFFLINE, seq: Date.now() };
    }
  }, {});

  useEffect(() => {
    const field = firstDecisionError(state.errors);
    if (field) formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
    else if (state.message) document.getElementById(`${id}-msg`)?.focus();
  }, [state, id]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || pending) return;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setDecision(String(data.get('decision')));
    startTransition(() => action(data));
  };

  const err = state.errors ?? {};
  return (
    <form ref={formRef} onSubmit={submit} className={studio.form} style={{ marginTop: 'var(--s5)' }} noValidate aria-labelledby={`${id}-h`}>
      <input type="hidden" name="applicationId" value={applicationId} />
      <h2 id={`${id}-h`} style={{ margin: 0 }}>
        {revision}차 신청 결정
      </h2>
      {state.message && (
        <p id={`${id}-msg`} tabIndex={-1} className={studio.formError} role="alert">
          {state.message}
        </p>
      )}
      <fieldset className={studio.section} aria-describedby={err.checks ? `${id}-checks` : undefined}>
        <legend className={studio.label}>① 확인 (승인하려면 둘 다)</legend>
        {APPLICATION_CHECKS.map((c, i) => (
          <label key={c.key} className={styles.agree} style={{ fontWeight: 500 }}>
            <input
              type="checkbox"
              name={`check_${c.key}`}
              checked={checks[c.key]}
              data-field={i === 0 ? 'checks' : undefined}
              aria-invalid={Boolean(err.checks)}
              onChange={(e) => setChecks((p) => ({ ...p, [c.key]: e.target.checked }))}
            />
            {c.label}
          </label>
        ))}
        {err.checks && (
          <p id={`${id}-checks`} className={studio.error}>
            {err.checks}
          </p>
        )}
      </fieldset>
      <div className={`${studio.section} ${studio.field}`}>
        <label htmlFor={`${id}-reason`}>② 반려 사유 (반려할 때, 한 문장)</label>
        <textarea
          id={`${id}-reason`}
          name="reason"
          className={`${studio.input} ${styles.textarea}`}
          value={reason}
          maxLength={REJECT_REASON_MAX}
          data-field="reason"
          aria-invalid={Boolean(err.reason)}
          aria-describedby={`${id}-reason-hint${err.reason ? ` ${id}-reason-err` : ''}`}
          onChange={(e) => setReason(e.target.value)}
        />
        <p id={`${id}-reason-hint`} className={studio.hint}>
          신청자가 내 계정에서 그대로 읽어요. 무엇을 고치면 되는지 적어 주세요. 예: 어느 공간의 어떤 부위를 다루는지 적어 주세요.
        </p>
        {err.reason && (
          <p id={`${id}-reason-err`} className={studio.error}>
            {err.reason}
          </p>
        )}
      </div>
      <div className={studio.bar}>
        <p className={studio.barStatus}>승인하면 이 회원은 같은 계정으로 제작자가 돼요. 팩 전시는 따로 심사해요.</p>
        <button type="submit" name="decision" value="rejected" className={`${ui.key} ${studio.tool} ${studio.secondary}`} disabled={pending || !ready} aria-busy={pending && decision === 'rejected'}>
          {pending && decision === 'rejected' ? '반려하는 중…' : '반려'}
        </button>
        <button type="submit" name="decision" value="approved" className={`${ui.button} ${ui.key}`} disabled={pending || !ready} aria-busy={pending && decision === 'approved'}>
          {pending && decision === 'approved' ? '승인하는 중…' : '승인하고 제작자로 지정'}
        </button>
      </div>
    </form>
  );
}
