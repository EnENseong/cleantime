'use client';

import Link from 'next/link';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { packEditorAction, type EditorState } from '@/app/studio/actions';
import { CATEGORY_LABELS } from '@/lib/catalog/labels';
import { PACK_CATEGORIES } from '@/lib/catalog/types';
import {
  errorFieldLabels,
  firstFormError,
  isDirty,
  LIMITS,
  normalizeForm,
  validateForSave,
  validateForSubmit,
  type FormErrors,
  type FormField,
  type PackFormValues,
} from '@/lib/studio/pack-form';
import type { CreatorPack } from '@/lib/studio/packs';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import { CycleField, Need, PriceField, StepList, SupplyList, TextField } from './EditorFields';
import { ImageField } from './ImageField';
import { PackContent } from './PackContent';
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

/**
 * 저장하지 않은 내용이 있을 때 떠나기 전에 묻는다: 새로 고침·창 닫기는 브라우저 확인,
 * 화면 안 링크(뒤로·머리 메뉴)는 저장 막대 안의 확인으로 바꾼다. 새 창·다른 사이트 링크는 그대로.
 */
function useLeaveGuard(dirty: boolean) {
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.closest('[data-leave-ok]')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search);
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);
  return { leaveTo: dirty ? leaveTo : null, cancel: () => setLeaveTo(null) };
}

/** 지금 입력으로 공개될 모습(미리보기)을 그리기 위한 팩 값 */
function previewPack(packId: string, v: PackFormValues, imageUrl: string | null): CreatorPack {
  const n = normalizeForm(v);
  const price = /^\d+$/.test(n.price) ? Number(n.price) : null;
  return {
    id: packId, title: n.title || '(이름 없음)', status: 'draft', updatedAt: '', submittedAt: null, revision: 0, rejectReason: null,
    theme: null, publicPackId: null, priceIsPaid: (price ?? 0) > 0, summary: n.summary, category: n.category || null,
    conditionLabel: n.conditionLabel, pricePoints: price, cycleDays: /^\d+$/.test(n.cycle) ? Number(n.cycle) : null,
    sourceNote: n.sourceNote, imagePath: null, imageUrl, supplies: n.supplies, steps: n.steps, ownerTag: '',
  };
}

/**
 * C02 청소 팩 작성·수정(12-J). ① 이름·소개·대표 이미지 → ② 청소 대상·조건·가격·주기 → ③ 준비물 → ④ 청소 순서·출처
 * → 공개될 모습 미리보기 → 저장 막대(임시 저장 · 심사 요청). 칸마다 필수/선택과 예시, 오류는 칸 아래 + 막대에 ‘채울 곳’.
 * 입력은 이 화면의 상태로 들고 있고, 서버 결과가 오류여도 지우지 않는다. 라디오가 있어 form action 대신 onSubmit.
 */
export function PackEditor({ packId, initial, imageUrl, isNew }: Props) {
  const [values, setValues] = useState(initial);
  const [savedValues, setSavedValues] = useState(initial);
  const [savedOnce, setSavedOnce] = useState(!isNew);
  const [locked, setLocked] = useState(false);
  const [image, setImage] = useState(imageUrl);
  const [intent, setIntent] = useState<string | null>(null);
  const [local, setLocal] = useState<EditorState>({});
  const [edited, setEdited] = useState<{ seq?: number; fields: FormField[] }>({ fields: [] });
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef(initial);
  const ready = useHydrated();

  const [state, action, pending] = useActionState(async (prev: EditorState, data: FormData): Promise<EditorState> => {
    try {
      const next = await packEditorAction(prev, data);
      if (next.savedAt) {
        setSavedOnce(true);
        setSavedValues(sentRef.current);
        // 새 팩도 첫 저장부터 같은 ID로 다시 연다 (새로고침·재접속)
        window.history.replaceState(null, '', `/studio/packs/edit?id=${packId}`);
      }
      if (next.locked) setLocked(true);
      return next;
    } catch (error) {
      unstable_rethrow(error); // 심사 요청 성공 → C03 이동
      return { formError: OFFLINE, seq: Date.now() };
    }
  }, {});

  const dirty = !locked && isDirty(savedValues, values);
  const leave = useLeaveGuard(dirty && !pending);

  // 화면 검사(요청 전)와 서버 결과 중 최근 것을 보여 준다
  const shown = (local.seq ?? 0) > (state.seq ?? 0) ? local : state;

  useEffect(() => {
    const field = firstFormError(shown.errors);
    if (field) focusField(formRef.current, field);
    else if (shown.formError) formRef.current?.querySelector<HTMLElement>('[data-form-error]')?.focus();
  }, [shown]);

  const errors: FormErrors = Object.fromEntries(
    Object.entries(shown.errors ?? {}).filter(([k]) => !(edited.seq === shown.seq && edited.fields.includes(k as FormField))),
  );
  const update = <K extends keyof PackFormValues>(key: K, field: FormField) => (value: PackFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setEdited((prev) => (prev.seq === shown.seq ? { ...prev, fields: [...prev.fields, field] } : { seq: shown.seq, fields: [field] }));
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready || pending || locked) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    if (!data.get('intent')) data.set('intent', 'save'); // 입력란 Enter = 임시 저장
    // 서버와 같은 규칙으로 먼저 본다 — 빠진 칸은 요청 없이 바로 칸 아래·막대에 알린다
    const found = data.get('intent') === 'submit' ? validateForSubmit(values) : validateForSave(values);
    if (Object.keys(found).length > 0) {
      setLocal({ errors: found, seq: Date.now() });
      return;
    }
    setLocal({ seq: Date.now() });
    sentRef.current = values;
    setIntent(String(data.get('intent')));
    startTransition(() => action(data));
  };

  return (
    <form ref={formRef} onSubmit={submit} className={styles.form} noValidate>
      <input type="hidden" name="packId" value={packId} />
      <input type="hidden" name="payload" value={JSON.stringify(values)} />
      <p className={styles.legend}>
        <Need /> 칸은 심사를 요청할 때 채워야 해요. 임시 저장은 이름만 있으면 되고, 나중에 이어서 쓸 수 있어요.
      </p>
      {shown.formError && (
        <p className={styles.formError} role="alert" tabIndex={-1} data-form-error>
          {shown.formError} {locked && <Link href={`/studio/packs/${packId}`}>요청 내역 보기</Link>}
        </p>
      )}
      <fieldset disabled={locked} className={styles.sections}>
        <section className={styles.section} aria-labelledby={`${packId}-s1`}>
          <h2 id={`${packId}-s1`}>① 이름과 소개</h2>
          <TextField field="title" label="팩 이름" value={values.title} onChange={update('title', 'title')} error={errors.title}
            maxLength={LIMITS.title} placeholder="예: 미닫이 창틀 홈 먼지 15분 청소" hint="어디를 어떻게 청소하는지 한눈에 알 수 있게 적어요." />
          <TextField field="summary" label="소개" value={values.summary} onChange={update('summary', 'summary')} error={errors.summary}
            multiline maxLength={LIMITS.summary} placeholder="예: 창틀 홈에 쌓인 먼지를 붓과 물티슈만으로 15분 안에 끝내요. 원룸 미닫이 창 기준이에요."
            hint="어떤 집에 왜 필요한지 한두 문장. 유료 팩은 구매 전에도 이 소개가 보여요." />
          <ImageField packId={packId} initialUrl={imageUrl} saved={savedOnce} onLocked={() => setLocked(true)} onChange={setImage} />
        </section>
        <ConditionSection values={values} errors={errors} update={update} />
        <section className={styles.section} aria-labelledby={`${packId}-s3`}>
          <h2 id={`${packId}-s3`}>③ 준비물</h2>
          <SupplyList items={values.supplies} onChange={update('supplies', 'supplies')} error={errors.supplies} />
        </section>
        <section className={styles.section} aria-labelledby={`${packId}-s4`}>
          <h2 id={`${packId}-s4`}>④ 청소 순서와 출처</h2>
          <StepList items={values.steps} onChange={update('steps', 'steps')} error={errors.steps} />
          <p className={styles.hint}>주의할 점(섞으면 안 되는 세제, 전원 끄기 등)은 해당 단계에 함께 적어 주세요. 운영자가 안전을 먼저 봐요.</p>
          <TextField field="sourceNote" label="출처" value={values.sourceNote} onChange={update('sourceNote', 'sourceNote')} error={errors.sourceNote}
            maxLength={LIMITS.sourceNote} placeholder="예: LG전자 고객지원 ‘드럼 세탁기 고무패킹 관리’, 직접 해 본 순서"
            hint="방법을 확인한 곳. 직접 해 본 방법이면 그렇다고 적어요. 쓸 권리가 없는 자료는 올리지 않아요." />
        </section>
      </fieldset>
      <details className={styles.previewPanel}>
        <summary>공개될 모습 미리보기</summary>
        <p className={styles.hint}>지금 입력한 그대로예요(빈 줄은 빠져요). 운영자가 심사할 때와 회원이 볼 때 이 내용이 쓰여요.</p>
        <h3 className={styles.previewTitle}>{normalizeForm(values).title || '(이름 없음)'}</h3>
        <PackContent pack={previewPack(packId, values, image)} />
      </details>
      <SaveBar state={state} isNew={!savedOnce} locked={locked} dirty={dirty} pending={pending || !ready} intent={pending ? intent : null}
        errors={errors} leave={leave} />
    </form>
  );
}

type Update = <K extends keyof PackFormValues>(key: K, field: FormField) => (value: PackFormValues[K]) => void;

/** ② 청소 대상·적용 조건·가격·권장 주기 */
function ConditionSection({ values, errors, update }: { values: PackFormValues; errors: FormErrors; update: Update }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>② 청소 대상과 조건</h2>
      <div className={styles.grid2}>
        <div className={styles.field}>
          <label htmlFor={`${id}-cat`}>
            청소 대상 <Need />
          </label>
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
          error={errors.conditionLabel} maxLength={LIMITS.conditionLabel} placeholder="예: 드럼 세탁기 · 고무패킹" hint="어떤 기기·부위에 맞는지. 전시관 목록에 그대로 보여요." />
      </div>
      <PriceField value={values.price} onChange={update('price', 'price')} error={errors.price} />
      <CycleField value={values.cycle} onChange={update('cycle', 'cycle')} error={errors.cycle} />
    </section>
  );
}

interface BarProps {
  state: EditorState;
  isNew: boolean;
  locked: boolean;
  dirty: boolean;
  pending: boolean;
  intent: string | null;
  errors: FormErrors | undefined;
  leave: { leaveTo: string | null; cancel: () => void };
}

/** 저장 막대: 저장 상태·채울 곳 + ‘임시 저장’ · ‘심사 요청’. 떠나려 하면 같은 자리에서 묻는다. 처리 중에는 둘 다 잠근다 */
function SaveBar({ state, isNew, locked, dirty, pending, intent, errors, leave }: BarProps) {
  const router = useRouter();
  const missing = errorFieldLabels(errors);
  const leaveRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (leave.leaveTo) leaveRef.current?.focus();
  }, [leave.leaveTo]);

  if (leave.leaveTo) {
    return (
      <div className={styles.bar} data-leave="true" data-leave-ok>
        <p ref={leaveRef} tabIndex={-1} className={styles.barStatus} role="alert">
          <b>저장하지 않은 내용이 있어요.</b> 나가면 마지막 저장 뒤에 쓴 내용이 사라져요.
        </p>
        <button type="button" className={`${styles.tool} ${styles.secondary}`} onClick={() => router.push(leave.leaveTo!)}>
          저장하지 않고 나가기
        </button>
        <button type="button" className={`${ui.button} ${ui.key}`} onClick={leave.cancel}>
          계속 쓰기
        </button>
      </div>
    );
  }

  const status = locked
    ? '심사를 요청한 팩이라 잠겼어요.'
    : missing.length > 0
      ? `채울 곳 ${missing.length}곳 · ${missing.join(', ')}`
      : dirty
        ? state.savedAt
          ? `마지막 저장 ${state.savedAt} · 그 뒤에 바뀐 내용이 있어요`
          : isNew
            ? '아직 저장하지 않았어요.'
            : '바뀐 내용이 있어요. 임시 저장해 두세요.'
        : state.savedAt
          ? `임시 저장했어요 · ${state.savedAt}`
          : isNew
            ? '이름을 적고 임시 저장하면 이어서 쓸 수 있어요.'
            : '저장된 내용을 불러왔어요.';
  return (
    <div className={styles.bar}>
      <p className={styles.barStatus} role="status" data-missing={missing.length > 0}>
        {status}
      </p>
      <button type="submit" name="intent" value="save" className={`${ui.key} ${styles.tool} ${styles.secondary}`} disabled={pending || locked} aria-busy={intent === 'save'}>
        {intent === 'save' ? '저장하는 중…' : '임시 저장'}
      </button>
      <button type="submit" name="intent" value="submit" className={`${ui.button} ${ui.key}`} disabled={pending || locked} aria-busy={intent === 'submit'}>
        {intent === 'submit' ? '요청하는 중…' : '심사 요청'}
      </button>
    </div>
  );
}
