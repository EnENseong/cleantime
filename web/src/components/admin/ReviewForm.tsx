'use client';

import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { reviewAction, type ReviewState } from '@/app/admin/reviews/actions';
import { firstReviewError, REASON_MAX, REVIEW_CHECKS, validateReview, type CheckKey, type Decision, type ReviewErrors } from '@/lib/admin/review-form';
import { THEME_LABELS } from '@/lib/catalog/labels';
import { PACK_THEMES, type PackTheme } from '@/lib/catalog/types';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './admin.module.css';

interface Props {
  packId: string;
  /** 이 화면이 연 요청 차수 — 요청에 함께 보내 오래된 탭의 결정을 DB가 가려낸다 */
  revision: number;
  title: string;
  /** 승인하면 공개될 가격 표시(무료·500P) */
  priceText: string;
}

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 입력은 그대로예요. 다시 누르면 이미 처리됐는지 먼저 확인해요.';
const NO_CHECKS: Record<CheckKey, boolean> = { safety: false, source: false, completeness: false, theme_fit: false };

/**
 * M02 결정(12-J): 승인 칸(네 가지 확인 + 전시 테마)과 반려 칸(사유)을 나눈다.
 * 승인은 ‘승인하고 공개’ → 공개 확인(제목으로 포커스) → ‘지금 공개’ 두 번째 버튼에서만 요청한다 —
 * 잘못된 클릭이나 입력란 Enter·연속 Enter로 바로 공개되지 않는다. 처리 중에는 모든 버튼을 잠근다.
 * 입력은 화면 상태라 오류·연결 끊김에도 남는다(form action 대신 onSubmit — React 19 폼 초기화 방지).
 */
export function ReviewForm({ packId, revision, title, priceText }: Props) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [checks, setChecks] = useState(NO_CHECKS);
  const [theme, setTheme] = useState<PackTheme | ''>('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [local, setLocal] = useState<ReviewState>({});
  const [sent, setSent] = useState<Decision | null>(null);
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: ReviewState, data: FormData): Promise<ReviewState> => {
    try {
      return await reviewAction(prev, data);
    } catch {
      return { message: OFFLINE, seq: Date.now() };
    }
  }, {});
  const shown = (local.seq ?? 0) > (state.seq ?? 0) ? local : state;
  const err: ReviewErrors = shown.errors ?? {};
  const busy = pending || !ready;

  useEffect(() => {
    const field = firstReviewError(shown.errors);
    if (field) rootRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
    else if (shown.message) document.getElementById(`${id}-msg`)?.focus();
  }, [shown, id]);

  useEffect(() => {
    if (confirming) document.getElementById(`${id}-confirm`)?.focus();
  }, [confirming, id]);

  const send = (decision: Decision) => {
    const data = new FormData();
    data.set('packId', packId);
    data.set('revision', String(revision));
    data.set('decision', decision);
    for (const c of REVIEW_CHECKS) if (checks[c.key]) data.set(`check_${c.key}`, 'on');
    if (theme) data.set('theme', theme);
    data.set('reason', reason);
    setSent(decision);
    startTransition(() => action(data));
  };

  /** 승인 칸 제출(버튼·Enter) = 확인 열기. 요청은 보내지 않는다 */
  const openConfirm = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || confirming) return;
    const errors = validateReview({ decision: 'approved', checks, theme: theme || null, reason });
    if (Object.keys(errors).length > 0) return setLocal({ errors, seq: Date.now() });
    setLocal({ seq: Date.now() });
    setConfirming(true);
  };

  const reject = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setConfirming(false);
    const errors = validateReview({ decision: 'rejected', checks, theme: null, reason });
    if (Object.keys(errors).length > 0) return setLocal({ errors, seq: Date.now() });
    send('rejected');
  };

  return (
    <div ref={rootRef} className={styles.decide} aria-labelledby={`${id}-h`} role="region">
      <h2 id={`${id}-h`} className={styles.decideTitle}>
        {revision}차 요청 결정
      </h2>
      {shown.message && (
        <p id={`${id}-msg`} tabIndex={-1} className={studio.formError} role="alert">
          {shown.message} {/* 새 제출본을 서버에서 다시 읽도록 문서를 새로 연다 */}
          {shown.reopen && <a href={`/admin/reviews/${packId}`}>새로 열기</a>}
        </p>
      )}
      <div className={styles.decideGrid}>
        <form onSubmit={openConfirm} className={styles.panel} data-kind="approve" noValidate aria-labelledby={`${id}-ah`}>
          <h3 id={`${id}-ah`}>승인하고 공개</h3>
          <fieldset disabled={confirming || busy} className={styles.group} aria-describedby={err.checks ? `${id}-checks` : undefined}>
            <legend>확인한 것 (모두)</legend>
            {REVIEW_CHECKS.map((c, i) => (
              <label key={c.key} className={styles.check}>
                <input type="checkbox" checked={checks[c.key]} data-field={i === 0 ? 'checks' : undefined} aria-invalid={Boolean(err.checks)}
                  onChange={(e) => setChecks((p) => ({ ...p, [c.key]: e.target.checked }))} />
                {c.label}
              </label>
            ))}
            {err.checks && <p id={`${id}-checks`} className={studio.error}>{err.checks}</p>}
          </fieldset>
          <fieldset disabled={confirming || busy} className={styles.group} aria-describedby={err.theme ? `${id}-theme` : undefined}>
            <legend>전시 테마</legend>
            <div className={styles.themes}>
              {PACK_THEMES.map((t, i) => (
                <label key={t} className={styles.check}>
                  <input type="radio" name={`${id}-theme`} value={t} checked={theme === t} data-field={i === 0 ? 'theme' : undefined} onChange={() => setTheme(t)} />
                  {THEME_LABELS[t]}
                </label>
              ))}
            </div>
            {err.theme && <p id={`${id}-theme`} className={studio.error}>{err.theme}</p>}
          </fieldset>
          {confirming ? (
            <div className={styles.confirm} role="alertdialog" aria-labelledby={`${id}-confirm`} aria-describedby={`${id}-confirm-d`}>
              <p id={`${id}-confirm`} tabIndex={-1} className={styles.confirmTitle}>
                ‘{title}’ 팩을 지금 전시관에 공개할까요?
              </p>
              <p id={`${id}-confirm-d`}>
                {priceText} · {theme ? THEME_LABELS[theme] : ''} 테마로 바로 공개돼요. 공개 뒤에는 되돌릴 수 없어요.
              </p>
              <div className={styles.confirmButtons}>
                <button type="button" className={`${studio.tool} ${studio.secondary}`} onClick={() => setConfirming(false)} disabled={pending}>
                  돌아가기
                </button>
                <button type="button" className={`${ui.button} ${ui.key}`} onClick={() => send('approved')} disabled={busy} aria-busy={pending && sent === 'approved'}>
                  {pending && sent === 'approved' ? '공개하는 중…' : '지금 공개'}
                </button>
              </div>
            </div>
          ) : (
            <button type="submit" className={`${ui.button} ${ui.key}`} disabled={busy}>
              승인하고 공개…
            </button>
          )}
        </form>
        <form onSubmit={reject} className={styles.panel} data-kind="reject" noValidate aria-labelledby={`${id}-rh`}>
          <h3 id={`${id}-rh`}>반려</h3>
          <div className={studio.field}>
            <label htmlFor={`${id}-reason`}>반려 사유</label>
            <textarea id={`${id}-reason`} className={studio.input} value={reason} maxLength={REASON_MAX} data-field="reason" disabled={busy}
              aria-invalid={Boolean(err.reason)} aria-describedby={`${id}-reason-hint${err.reason ? ` ${id}-reason-err` : ''}`}
              placeholder="예: 3단계에서 락스와 다른 세제를 함께 쓰고 있어요. 따로 쓰도록 고쳐 주세요."
              onChange={(e) => setReason(e.target.value)} />
            <p id={`${id}-reason-hint`} className={studio.hint}>제작자가 그대로 읽고 고쳐요. 무엇을 어떻게 고치면 되는지 적어 주세요.</p>
            {err.reason && <p id={`${id}-reason-err`} className={studio.error}>{err.reason}</p>}
          </div>
          <button type="submit" className={`${ui.key} ${studio.tool} ${styles.rejectButton}`} disabled={busy} aria-busy={pending && sent === 'rejected'}>
            {pending && sent === 'rejected' ? '반려하는 중…' : '반려 보내기'}
          </button>
        </form>
      </div>
    </div>
  );
}
