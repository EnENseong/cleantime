'use client';

import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { reviewAction, type ReviewState } from '@/app/admin/reviews/actions';
import { firstReviewError, REASON_MAX, REVIEW_CHECKS, type CheckKey } from '@/lib/admin/review-form';
import { THEME_LABELS } from '@/lib/catalog/labels';
import { PACK_THEMES, type PackTheme } from '@/lib/catalog/types';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';

interface Props {
  packId: string;
  /** 이 화면이 연 신청 차수 — 요청에 함께 보내 오래된 탭의 결정을 DB가 가려낸다 */
  revision: number;
  paid: boolean;
}

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 입력은 그대로예요. 다시 누르면 이미 처리됐는지 먼저 확인해요.';

/**
 * M02 결정: ① 네 가지 검토 항목 ② 전시 테마 ③ 반려 사유 → ‘승인하고 전시’ / ‘반려’.
 * 입력은 화면 상태로 들고 있어 오류·연결 끊김에도 남는다. 처리 중에는 두 버튼을 잠근다.
 * form action으로 넘기면 React가 제출 뒤 폼을 초기화해 체크·라디오 화면이 상태와 어긋나므로, onSubmit에서 직접 부른다.
 */
export function ReviewForm({ packId, revision, paid }: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [checks, setChecks] = useState<Record<CheckKey, boolean>>({ safety: false, source: false, completeness: false, theme_fit: false });
  const [theme, setTheme] = useState<PackTheme | ''>('');
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState<string | null>(null);
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: ReviewState, data: FormData): Promise<ReviewState> => {
    try {
      return await reviewAction(prev, data);
    } catch {
      return { message: OFFLINE, seq: Date.now() };
    }
  }, {});

  useEffect(() => {
    const field = firstReviewError(state.errors);
    if (field) formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
    else if (state.message) document.getElementById(`${id}-msg`)?.focus();
  }, [state, id]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || pending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    setDecision(String(data.get('decision')));
    startTransition(() => action(data));
  };

  const err = state.errors ?? {};
  return (
    <form ref={formRef} onSubmit={submit} className={studio.form} style={{ marginTop: 'var(--s5)' }} noValidate aria-labelledby={`${id}-h`}>
      <input type="hidden" name="packId" value={packId} />
      <input type="hidden" name="revision" value={revision} />
      <h2 id={`${id}-h`} style={{ margin: 0 }}>{revision}차 신청 심사</h2>
      {state.message && (
        <p id={`${id}-msg`} tabIndex={-1} className={studio.formError} role="alert">
          {state.message}{' '}
          {/* 새 제출본을 서버에서 다시 읽도록 문서를 새로 연다 */}
          {state.reopen && <a href={`/admin/reviews/${packId}`}>새로 열기</a>}
        </p>
      )}
      {paid && (
        <p className={ui.dashedBox}>유료 팩이에요. 승인하면 제출한 가격 그대로 공개되고, 구매 전에는 위 ‘미리보기로 공개되는 내용’만 보여요. 미리보기 문구가 방법 원문을 그대로 옮기지 않았는지도 함께 봐 주세요.</p>
      )}
      <fieldset className={studio.section} aria-describedby={err.checks ? `${id}-checks` : undefined}>
        <legend className={studio.label}>① 검토 항목 (승인하려면 모두)</legend>
        {REVIEW_CHECKS.map((c, i) => (
          <label key={c.key} style={{ display: 'flex', gap: 'var(--s2)', alignItems: 'center', minHeight: 44 }}>
            <input type="checkbox" name={`check_${c.key}`} checked={checks[c.key]} data-field={i === 0 ? 'checks' : undefined}
              aria-invalid={Boolean(err.checks)} onChange={(e) => setChecks((p) => ({ ...p, [c.key]: e.target.checked }))} />
            {c.label}
          </label>
        ))}
        {err.checks && <p id={`${id}-checks`} className={studio.error}>{err.checks}</p>}
      </fieldset>
      <fieldset className={studio.section} aria-describedby={err.theme ? `${id}-theme` : undefined}>
        <legend className={studio.label}>② 전시 테마 (승인할 때)</legend>
        {PACK_THEMES.map((t, i) => (
          <label key={t} style={{ display: 'flex', gap: 'var(--s2)', alignItems: 'center', minHeight: 44 }}>
            <input type="radio" name="theme" value={t} checked={theme === t} data-field={i === 0 ? 'theme' : undefined}
              onChange={() => setTheme(t)} />
            {THEME_LABELS[t]}
          </label>
        ))}
        {err.theme && <p id={`${id}-theme`} className={studio.error}>{err.theme}</p>}
      </fieldset>
      <div className={`${studio.section} ${studio.field}`}>
        <label htmlFor={`${id}-reason`}>③ 반려 사유 (반려할 때)</label>
        <textarea id={`${id}-reason`} name="reason" className={studio.input} value={reason} maxLength={REASON_MAX} data-field="reason"
          aria-invalid={Boolean(err.reason)} aria-describedby={`${id}-reason-hint${err.reason ? ` ${id}-reason-err` : ''}`}
          onChange={(e) => setReason(e.target.value)} />
        <p id={`${id}-reason-hint`} className={studio.hint}>제작자가 C03에서 그대로 읽어요. 무엇을 고치면 되는지 적어 주세요.</p>
        {err.reason && <p id={`${id}-reason-err`} className={studio.error}>{err.reason}</p>}
      </div>
      <Buttons pending={pending || !ready} which={pending ? decision : null} />
    </form>
  );
}

function Buttons({ pending, which }: { pending: boolean; which: string | null }) {
  return (
    <div className={studio.bar}>
      <p className={studio.barStatus}>승인하면 바로 전시관에 공개돼요. 반려하면 제작자에게 사유가 보여요.</p>
      <button type="submit" name="decision" value="rejected" className={`${ui.key} ${studio.tool} ${studio.secondary}`} disabled={pending} aria-busy={which === 'rejected'}>
        {which === 'rejected' ? '반려하는 중…' : '반려'}
      </button>
      <button type="submit" name="decision" value="approved" className={`${ui.button} ${ui.key}`} disabled={pending} aria-busy={which === 'approved'}>
        {which === 'approved' ? '승인하는 중…' : '승인하고 전시'}
      </button>
    </div>
  );
}
