'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { packEditorAction, type EditorState } from '@/app/studio/actions';
import { CATEGORY_LABELS } from '@/lib/catalog/labels';
import { PACK_CATEGORIES } from '@/lib/catalog/types';
import { firstFormError, LIMITS, type FormErrors, type FormField, type PackFormValues } from '@/lib/studio/pack-form';
import ui from '../ui.module.css';
import { StepList, SupplyList, TextField } from './EditorFields';
import { ImageField } from './ImageField';
import styles from './studio.module.css';

interface Props {
  packId: string;
  initial: PackFormValues;
  imageUrl: string | null;
  /** 아직 한 번도 저장하지 않은 새 팩 */
  isNew: boolean;
}

const OFFLINE = '연결이 끊겨 결과를 받지 못했어요. 작성한 내용은 그대로예요. 다시 눌러 주세요.';

/** 오류 칸으로 포커스: 입력이 있으면 그 입력, 줄이 모두 지워졌으면 ‘추가’ 버튼 */
function focusField(form: HTMLFormElement | null, field: FormField) {
  const el = form?.querySelector<HTMLElement>(`[data-field="${field}"]`) ?? form?.querySelector<HTMLElement>(`[data-box="${field}"] button`);
  el?.focus();
}

/** 서버 액션 감싸기: 저장되면 주소를 ?id=로 고정, 잠기면 폼을 잠근다. 연결이 끊기면 입력을 남긴 채 안내 */
function useEditorAction(packId: string, onSaved: () => void, onLocked: () => void) {
  return useActionState(async (prev: EditorState, data: FormData): Promise<EditorState> => {
    try {
      const next = await packEditorAction(prev, data);
      if (next.savedAt) {
        onSaved();
        // 새 팩도 첫 저장부터 같은 ID로 다시 연다 (새로고침·재접속)
        window.history.replaceState(null, '', `/studio/packs/edit?id=${packId}`);
      }
      if (next.locked) onLocked();
      return next;
    } catch (error) {
      unstable_rethrow(error); // 신청 성공 → C03 이동
      return { formError: OFFLINE, seq: Date.now() };
    }
  }, {});
}

/**
 * C02 팩 작성·수정. 위에서 아래로 이름·소개·이미지 → 분류·조건·가격·주기 → 준비물 → 방법·출처 → 저장 바.
 * 입력은 이 화면의 상태로 들고 있고, 서버 결과가 오류여도 지우지 않는다.
 */
export function PackEditor({ packId, initial, imageUrl, isNew }: Props) {
  const [values, setValues] = useState(initial);
  const [savedOnce, setSavedOnce] = useState(!isNew);
  const [locked, setLocked] = useState(false);
  const [edited, setEdited] = useState<{ seq?: number; fields: FormField[] }>({ fields: [] });
  const formRef = useRef<HTMLFormElement>(null);

  const [state, action] = useEditorAction(packId, () => setSavedOnce(true), () => setLocked(true));

  useEffect(() => {
    const field = firstFormError(state.errors);
    if (field) focusField(formRef.current, field);
  }, [state]);

  const errors: FormErrors = Object.fromEntries(
    Object.entries(state.errors ?? {}).filter(([k]) => !(edited.seq === state.seq && edited.fields.includes(k as FormField))),
  );
  const update = <K extends keyof PackFormValues>(key: K, field: FormField) => (value: PackFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setEdited((prev) => (prev.seq === state.seq ? { ...prev, fields: [...prev.fields, field] } : { seq: state.seq, fields: [field] }));
  };

  return (
    <form ref={formRef} action={action} className={styles.form} noValidate>
      <input type="hidden" name="packId" value={packId} />
      <input type="hidden" name="payload" value={JSON.stringify(values)} />
      {state.formError && (
        <p className={styles.formError} role="alert">
          {state.formError} {locked && <Link href={`/studio/packs/${packId}`}>신청 내역 보기</Link>}
        </p>
      )}
      <fieldset disabled={locked} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: 'grid', gap: 'var(--s5)' }}>
        <section className={styles.section} aria-labelledby={`${packId}-s1`}>
          <h2 id={`${packId}-s1`}>① 이름과 소개</h2>
          <TextField field="title" label="팩 이름" value={values.title} onChange={update('title', 'title')} error={errors.title}
            maxLength={LIMITS.title} hint="이름만 있어도 임시 저장할 수 있어요." />
          <TextField field="summary" label="소개" value={values.summary} onChange={update('summary', 'summary')} error={errors.summary}
            multiline maxLength={LIMITS.summary} hint="어떤 집에 왜 필요한 팩인지 한두 문장으로 적어 주세요." />
          <ImageField packId={packId} initialUrl={imageUrl} saved={savedOnce} onLocked={() => setLocked(true)} />
        </section>
        <ConditionSection values={values} errors={errors} update={update} />
        <section className={styles.section} aria-labelledby={`${packId}-s3`}>
          <h2 id={`${packId}-s3`}>③ 준비물과 고르는 기준</h2>
          <SupplyList items={values.supplies} onChange={update('supplies', 'supplies')} error={errors.supplies} />
        </section>
        <section className={styles.section} aria-labelledby={`${packId}-s4`}>
          <h2 id={`${packId}-s4`}>④ 방법과 출처</h2>
          <StepList items={values.steps} onChange={update('steps', 'steps')} error={errors.steps} />
          <TextField field="sourceNote" label="출처" value={values.sourceNote} onChange={update('sourceNote', 'sourceNote')} error={errors.sourceNote}
            maxLength={LIMITS.sourceNote} hint="방법을 확인한 곳. 예: 제조사 관리 안내, 제품 표시 사항" />
        </section>
      </fieldset>
      <SaveBar state={state} isNew={!savedOnce} locked={locked} />
    </form>
  );
}

type Update = <K extends keyof PackFormValues>(key: K, field: FormField) => (value: PackFormValues[K]) => void;

/** ② 분류·적용 조건·가격·주기 */
function ConditionSection({ values, errors, update }: { values: PackFormValues; errors: FormErrors; update: Update }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>② 분류와 적용 조건</h2>
      <div className={styles.grid2}>
        <div className={styles.field}>
          <label htmlFor={`${id}-cat`}>분류</label>
          <select id={`${id}-cat`} className={styles.input} value={values.category} data-field="category" aria-invalid={Boolean(errors.category)}
            aria-describedby={errors.category ? `${id}-cat-err` : undefined} onChange={(e) => update('category', 'category')(e.target.value as PackFormValues['category'])}>
            <option value="">골라 주세요</option>
            {PACK_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </select>
          {errors.category && <p id={`${id}-cat-err`} className={styles.error}>{errors.category}</p>}
        </div>
        <TextField field="conditionLabel" label="적용 조건" value={values.conditionLabel} onChange={update('conditionLabel', 'conditionLabel')}
          error={errors.conditionLabel} maxLength={LIMITS.conditionLabel} hint="예: 드럼 세탁기, 원룸 욕실" />
        <TextField field="price" label="가격" value={values.price} onChange={update('price', 'price')} error={errors.price} numeric suffix="P"
          hint="0은 무료, 유료는 5P 단위(모의 포인트). 유료 팩은 구매 전에 소개와 준비물 앞의 두 가지·개수만 공개돼요." />
        <TextField field="cycle" label="반복 주기" value={values.cycle} onChange={update('cycle', 'cycle')} error={errors.cycle} numeric suffix="일마다"
          hint={`${LIMITS.cycleMin}–${LIMITS.cycleMax}일. 회원이 일정을 담을 때 기본값이 돼요.`} />
      </div>
    </section>
  );
}

/** 저장 바: 마지막 저장 상태 + ‘임시 저장’ · ‘전시 신청’. 처리 중에는 둘 다 잠근다 */
function SaveBar({ state, isNew, locked }: { state: EditorState; isNew: boolean; locked: boolean }) {
  const { pending, data } = useFormStatus();
  const intent = pending ? data?.get('intent') : null;
  const status = locked
    ? '신청한 팩이라 잠겼어요.'
    : state.savedAt
      ? `임시 저장했어요 · ${state.savedAt}`
      : isNew
        ? '아직 저장하지 않았어요.'
        : '저장된 초안을 불러왔어요.';
  return (
    <div className={styles.bar}>
      <p className={styles.barStatus} role="status">
        {status}
      </p>
      <button type="submit" name="intent" value="save" className={`${ui.key} ${styles.tool} ${styles.secondary}`} disabled={pending || locked} aria-busy={intent === 'save'}>
        {intent === 'save' ? '저장하는 중…' : '임시 저장'}
      </button>
      <button type="submit" name="intent" value="submit" className={`${ui.button} ${ui.key}`} disabled={pending || locked} aria-busy={intent === 'submit'}>
        {intent === 'submit' ? '신청하는 중…' : '전시 신청'}
      </button>
    </div>
  );
}
