'use client';

import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { applyCreatorAction, type ApplyState } from '@/app/account/creator/actions';
import { firstApplyError, PITCH_MAX, validateApply } from '@/lib/creator/apply-form';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './creator.module.css';

interface Props {
  termsVersion: string;
  /** 기준 차수: 첫 신청 0, 재신청이면 직전 반려 차수 */
  basedOn: number;
  /** 재신청이면 직전 문장을 채워 둔다 */
  initialPitch: string;
  /** 약관 전문(서버에서 그린 것) */
  terms: ReactNode;
  submitLabel: string;
}

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 입력은 그대로예요. 다시 누르면 이미 접수됐는지 먼저 확인하고, 신청이 두 건 생기지 않아요.';

/**
 * A04 신청 폼: ① 어떤 청소 팩을 만들고 싶나요?(한 문장) ② 약관 전문 ③ 동의(처음엔 비어 있음).
 * 오류는 칸 아래에 두고 첫 오류(문장 → 동의)로 포커스, 입력은 화면 상태로 유지한다.
 * 체크박스가 있는 폼이라 form action 대신 onSubmit에서 액션을 부른다(제출 뒤 폼 초기화 방지).
 */
export function CreatorApplyForm({ termsVersion, basedOn, initialPitch, terms, submitLabel }: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [pitch, setPitch] = useState(initialPitch);
  const [agreed, setAgreed] = useState(false);
  const [local, setLocal] = useState<ApplyState>({});
  const ready = useHydrated();
  const [state, action, pending] = useActionState(async (prev: ApplyState, data: FormData): Promise<ApplyState> => {
    try {
      return await applyCreatorAction(prev, data);
    } catch (error) {
      // 접수 성공·로그인 이동은 리디렉션이라 다시 던진다
      unstable_rethrow(error);
      return { formError: OFFLINE, seq: Date.now() };
    }
  }, {});

  // 서버 응답과 화면 검사 중 최근 것을 보여 준다
  const shown = (local.seq ?? 0) > (state.seq ?? 0) ? local : state;
  const errors = shown.errors ?? {};

  useEffect(() => {
    const field = firstApplyError(shown.errors);
    if (field) formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();
    else if (shown.formError) document.getElementById(`${id}-msg`)?.focus();
  }, [shown, id]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || pending) return;
    const found = validateApply({ pitch, agreed });
    if (Object.keys(found).length > 0) {
      setLocal({ errors: found, seq: Date.now() });
      return;
    }
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  const length = pitch.trim().length;
  return (
    <form ref={formRef} onSubmit={submit} className={studio.form} noValidate>
      <input type="hidden" name="termsVersion" value={termsVersion} />
      <input type="hidden" name="basedOn" value={basedOn} />
      {shown.formError && (
        <p id={`${id}-msg`} tabIndex={-1} className={studio.formError} role="alert">
          {shown.formError}
        </p>
      )}
      <div className={`${studio.section} ${studio.field}`}>
        <label htmlFor={`${id}-pitch`}>① 어떤 청소 팩을 만들고 싶나요?</label>
        <p id={`${id}-hint`} className={studio.hint}>
          한 문장이면 돼요. 어느 공간의 어떤 부위를 다루는지 적으면 운영자가 이해하기 쉬워요. 예: 자취방 창틀 안쪽에 쌓인 먼지를 청소하는 팩
        </p>
        <textarea
          id={`${id}-pitch`}
          name="pitch"
          className={`${studio.input} ${styles.textarea}`}
          value={pitch}
          maxLength={PITCH_MAX + 20}
          data-field="pitch"
          aria-invalid={Boolean(errors.pitch)}
          aria-describedby={`${id}-hint ${id}-count${errors.pitch ? ` ${id}-pitch-err` : ''}`}
          onChange={(e) => setPitch(e.target.value)}
        />
        <span id={`${id}-count`} className={styles.counter}>
          {length} / {PITCH_MAX}자
        </span>
        {errors.pitch && (
          <p id={`${id}-pitch-err`} className={studio.error}>
            {errors.pitch}
          </p>
        )}
      </div>
      <fieldset className={studio.section} aria-describedby={errors.terms ? `${id}-terms-err` : undefined}>
        <legend className={studio.label}>② 제작자 약관</legend>
        {terms}
        <label className={styles.agree} data-invalid={Boolean(errors.terms)}>
          <input
            type="checkbox"
            name="agree"
            checked={agreed}
            data-field="terms"
            aria-invalid={Boolean(errors.terms)}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          제작자 약관을 읽고 동의합니다
        </label>
        {errors.terms && (
          <p id={`${id}-terms-err`} className={studio.error}>
            {errors.terms}
          </p>
        )}
      </fieldset>
      <p className={studio.hint}>경력·포트폴리오·연락처는 받지 않아요. 동의 시각은 서버 시각으로 기록돼요.</p>
      <div className={styles.buttons}>
        <button type="submit" className={`${ui.button} ${ui.key}`} disabled={pending || !ready} aria-busy={pending}>
          {pending ? '신청하는 중…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
