import { PACK_CATEGORIES, type PackCategory } from '../catalog/types';

/**
 * 8회차 C02 팩 작성 폼 (순수 함수). 임시 저장은 이름만, 전시 신청은 필수 항목 전체를 본다.
 * 같은 규칙을 DB(creator_pack_missing, 테이블 제약)가 다시 확인한다.
 */

export const LIMITS = {
  title: 80,
  summary: 500,
  conditionLabel: 120,
  sourceNote: 300,
  supplyName: 60,
  supplyText: 200,
  step: 300,
  rows: 30,
  priceMax: 100000,
  cycleMin: 1,
  cycleMax: 365,
} as const;

export interface SupplyInput {
  name: string;
  purpose: string;
  criteria: string;
}

export interface PackFormValues {
  title: string;
  summary: string;
  category: PackCategory | '';
  conditionLabel: string;
  /** 입력 그대로(문자열). 빈 값이면 아직 정하지 않음 */
  price: string;
  cycle: string;
  supplies: SupplyInput[];
  steps: string[];
  sourceNote: string;
}

/** 화면 위→아래 순서 (오류가 나면 이 순서로 첫 칸에 포커스) */
export const FORM_FIELDS = ['title', 'summary', 'category', 'conditionLabel', 'price', 'cycle', 'supplies', 'steps', 'sourceNote'] as const;
export type FormField = (typeof FORM_FIELDS)[number];
export type FormErrors = Partial<Record<FormField, string>>;

export const emptyForm = (): PackFormValues => ({
  title: '',
  summary: '',
  category: '',
  conditionLabel: '',
  price: '',
  cycle: '',
  supplies: [{ name: '', purpose: '', criteria: '' }],
  steps: [''],
  sourceNote: '',
});

const isCategory = (v: unknown): v is PackCategory => (PACK_CATEGORIES as readonly string[]).includes(v as string);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max * 2) : '');

/** 서버 액션이 받은 JSON을 폼 값으로 (모르는 키·형식은 버린다) */
export function parseFormValues(raw: unknown): PackFormValues | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const supplies = Array.isArray(o.supplies) ? o.supplies.slice(0, LIMITS.rows * 2) : [];
  const steps = Array.isArray(o.steps) ? o.steps.slice(0, LIMITS.rows * 2) : [];
  return {
    title: str(o.title, LIMITS.title),
    summary: str(o.summary, LIMITS.summary),
    category: isCategory(o.category) ? o.category : '',
    conditionLabel: str(o.conditionLabel, LIMITS.conditionLabel),
    price: str(o.price, 10),
    cycle: str(o.cycle, 10),
    supplies: supplies.map((s) => {
      const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      return { name: str(r.name, LIMITS.supplyName), purpose: str(r.purpose, LIMITS.supplyText), criteria: str(r.criteria, LIMITS.supplyText) };
    }),
    steps: steps.map((s) => str(s, LIMITS.step)),
    sourceNote: str(o.sourceNote, LIMITS.sourceNote),
  };
}

/** 앞뒤 공백을 지우고 완전히 빈 준비물 줄·빈 단계는 뺀다 (저장·신청 공통) */
export function normalizeForm(v: PackFormValues): PackFormValues {
  const supplies = v.supplies
    .map((s) => ({ name: s.name.trim(), purpose: s.purpose.trim(), criteria: s.criteria.trim() }))
    .filter((s) => s.name || s.purpose || s.criteria);
  return {
    ...v,
    title: v.title.trim(),
    summary: v.summary.trim(),
    conditionLabel: v.conditionLabel.trim(),
    price: v.price.trim(),
    cycle: v.cycle.trim(),
    supplies,
    steps: v.steps.map((s) => s.trim()).filter(Boolean),
    sourceNote: v.sourceNote.trim(),
  };
}

const INT = /^\d{1,6}$/;

export function priceError(price: string): string | undefined {
  if (!INT.test(price) || Number(price) > LIMITS.priceMax || Number(price) % 5 !== 0) {
    return '포인트는 5P 단위 숫자로 적어 주세요(최대 100,000P).';
  }
  return undefined;
}

export function cycleError(cycle: string): string | undefined {
  if (!INT.test(cycle) || Number(cycle) < LIMITS.cycleMin || Number(cycle) > LIMITS.cycleMax) {
    return `권장 주기는 ${LIMITS.cycleMin}–${LIMITS.cycleMax}일 사이의 숫자로 적어 주세요.`;
  }
  return undefined;
}

function lengthErrors(v: PackFormValues): FormErrors {
  const over = (text: string, max: number) => text.length > max;
  const errors: FormErrors = {};
  if (over(v.title, LIMITS.title)) errors.title = `이름은 ${LIMITS.title}자까지 적을 수 있어요.`;
  if (over(v.summary, LIMITS.summary)) errors.summary = `소개는 ${LIMITS.summary}자까지 적을 수 있어요.`;
  if (over(v.conditionLabel, LIMITS.conditionLabel)) errors.conditionLabel = `적용 조건은 ${LIMITS.conditionLabel}자까지예요.`;
  if (over(v.sourceNote, LIMITS.sourceNote)) errors.sourceNote = `출처는 ${LIMITS.sourceNote}자까지예요.`;
  if (v.supplies.length > LIMITS.rows || v.supplies.some((s) => over(s.name, LIMITS.supplyName) || over(s.purpose, LIMITS.supplyText) || over(s.criteria, LIMITS.supplyText))) {
    errors.supplies = `준비물은 ${LIMITS.rows}개까지, 이름 ${LIMITS.supplyName}자·용도와 기준 ${LIMITS.supplyText}자까지예요.`;
  }
  if (v.steps.length > LIMITS.rows || v.steps.some((s) => over(s, LIMITS.step))) {
    errors.steps = `청소 순서는 ${LIMITS.rows}단계까지, 한 단계 ${LIMITS.step}자까지예요.`;
  }
  return errors;
}

/** 임시 저장: 이름만 필수. 적어 둔 가격·주기는 형식이 맞아야 한다(DB 제약과 같음) */
export function validateForSave(raw: PackFormValues): FormErrors {
  const v = normalizeForm(raw);
  const errors = lengthErrors(v);
  if (!v.title) errors.title = '팩 이름을 적어 주세요. 이름만 있으면 임시 저장할 수 있어요.';
  if (v.price && !errors.price) errors.price = priceError(v.price);
  if (v.cycle && !errors.cycle) errors.cycle = cycleError(v.cycle);
  return clean(errors);
}

/** 심사 요청: 이름·소개·청소 대상·적용 조건·가격·주기·준비물(이름+용도)·청소 순서·출처 */
export function validateForSubmit(raw: PackFormValues): FormErrors {
  const v = normalizeForm(raw);
  const errors = validateForSave(raw);
  if (!v.summary) errors.summary ??= '어떤 팩인지 소개를 적어 주세요.';
  if (!v.category) errors.category = '청소 대상을 골라 주세요.';
  if (!v.conditionLabel) errors.conditionLabel ??= '적용 조건을 적어 주세요. 예: 드럼 세탁기';
  if (!v.price) errors.price = '무료인지, 포인트가 필요한지 골라 주세요.';
  if (!v.cycle) errors.cycle = '권장 주기를 적어 주세요. 예: 30일';
  if (v.supplies.length === 0) errors.supplies ??= '준비물을 한 가지 이상 적어 주세요.';
  else if (v.supplies.some((s) => !s.name || !s.purpose)) errors.supplies ??= '준비물마다 이름과 용도를 적어 주세요.';
  if (v.steps.length === 0) errors.steps ??= '청소 순서를 한 단계 이상 적어 주세요.';
  if (!v.sourceNote) errors.sourceNote ??= '방법을 확인한 출처를 적어 주세요. 예: 제조사 관리 안내, 직접 해 본 순서';
  return clean(errors);
}

const clean = (errors: FormErrors): FormErrors =>
  Object.fromEntries(Object.entries(errors).filter(([, msg]) => Boolean(msg))) as FormErrors;

export function firstFormError(errors: FormErrors | undefined): FormField | null {
  return FORM_FIELDS.find((f) => Boolean(errors?.[f])) ?? null;
}

/** DB 함수(save_creator_pack·submit_creator_pack)에 보낼 본문 */
export function toDraftPayload(raw: PackFormValues) {
  const v = normalizeForm(raw);
  return {
    title: v.title,
    summary: v.summary,
    category: v.category || null,
    condition_label: v.conditionLabel,
    price_points: v.price ? Number(v.price) : null,
    cycle_days: v.cycle ? Number(v.cycle) : null,
    source_note: v.sourceNote,
    supplies: v.supplies,
    steps: v.steps,
  };
}

/** DB의 빠진 항목 이름(creator_pack_missing) → 화면 칸 */
const MISSING_FIELD: Record<string, FormField> = {
  summary: 'summary',
  category: 'category',
  condition_label: 'conditionLabel',
  price_points: 'price',
  cycle_days: 'cycle',
  supplies: 'supplies',
  steps: 'steps',
  source_note: 'sourceNote',
};

export function errorsFromMissing(missing: readonly string[]): FormErrors {
  return Object.fromEntries(
    missing.filter((m) => MISSING_FIELD[m]).map((m) => [MISSING_FIELD[m], '신청하려면 이 항목을 채워 주세요.']),
  ) as FormErrors;
}

/** 줄을 위·아래로 옮긴 새 배열 (범위 밖이면 그대로) — 준비물·단계 순서 바꾸기 */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from < 0 || from >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/* ── 12-J 작성 화면 도움 (순수) ── */

/** 대표 이미지 조건: 화면이 고르기 전에 안내하고, 고른 즉시 같은 규칙으로 먼저 거른다(서버도 다시 확인) */
export const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const IMAGE_HINT = '가로 4:3 비율(예: 1200×900)이 가장 잘 보여요 · JPG·PNG·WEBP · 2MB까지';

export function imageProblem(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES[file.type]) return 'JPG·PNG·WEBP 이미지만 올릴 수 있어요.';
  if (file.size > IMAGE_MAX_BYTES) return `이미지가 ${(file.size / 1024 / 1024).toFixed(1)}MB예요. 2MB 이하로 줄여 주세요.`;
  return null;
}

/** 가격 방식: 0 = 무료, 그 밖의 숫자 = 포인트 필요, 빈 값 = 아직 고르지 않음 */
export type PriceMode = 'free' | 'paid' | '';
export const priceModeOf = (price: string): PriceMode => (price.trim() === '' ? '' : price.trim() === '0' ? 'free' : 'paid');

/** 칸 이름 (저장 막대의 ‘채울 곳’ 안내, 위→아래 순서) */
export const FIELD_LABELS: Record<FormField, string> = {
  title: '팩 이름',
  summary: '소개',
  category: '청소 대상',
  conditionLabel: '적용 조건',
  price: '가격',
  cycle: '권장 주기',
  supplies: '준비물',
  steps: '청소 순서',
  sourceNote: '출처',
};

export function errorFieldLabels(errors: FormErrors | undefined): string[] {
  return FORM_FIELDS.filter((f) => Boolean(errors?.[f])).map((f) => FIELD_LABELS[f]);
}

/** 마지막으로 저장한 값과 지금 값이 다른지 (앞뒤 공백·빈 줄 차이는 같은 것으로 본다) */
export function isDirty(saved: PackFormValues, current: PackFormValues): boolean {
  return JSON.stringify(normalizeForm(saved)) !== JSON.stringify(normalizeForm(current));
}

/** 주기 바로가기 (회원 U04와 같은 값) */
export const CYCLE_SHORTCUTS = [7, 14, 30] as const;
