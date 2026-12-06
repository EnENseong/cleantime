'use server';

import { redirect } from 'next/navigation';
import { getSessionRole } from '@/lib/auth/role';
import { getTermsGate } from '@/lib/creator/applications';
import {
  errorsFromMissing,
  parseFormValues,
  toDraftPayload,
  validateForSave,
  validateForSubmit,
  type FormErrors,
} from '@/lib/studio/pack-form';
import {
  getMyPack,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  isEditable,
  isPackId,
  saveMyPack,
  setMyPackImage,
  submitMyPack,
} from '@/lib/studio/packs';

/** C02 폼 결과. 입력은 화면(클라이언트 상태)이 그대로 들고 있으므로 돌려주지 않는다 */
export interface EditorState {
  errors?: FormErrors;
  formError?: string;
  /** 임시 저장 성공 시각 (한국 시각 HH:mm) */
  savedAt?: string;
  /** 이미 신청한 팩이라 더는 바꿀 수 없음 */
  locked?: boolean;
  /** 요청마다 바뀌는 값 — 같은 결과가 와도 화면이 새 결과로 알아보게 */
  seq?: number;
}

const LOCKED = '이미 심사를 요청한 팩이라 더는 바꿀 수 없어요. 요청 내역에서 제출한 내용을 확인해 주세요.';
const NOT_CREATOR = '제작자 계정으로 로그인해야 저장할 수 있어요. 다시 로그인해 주세요.';
const TERMS = '제작자 약관에 먼저 동의해 주세요. ‘내가 만든 청소법’을 다시 열면 동의 안내가 나와요. 작성 중인 내용은 저장되지 않았어요.';
const FAILED = '저장하지 못했어요. 이전에 저장한 초안은 그대로예요. 잠시 후 다시 눌러 주세요.';

const nowKst = () => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

function readForm(formData: FormData) {
  const id = formData.get('packId');
  let raw: unknown = null;
  try {
    raw = JSON.parse(String(formData.get('payload') ?? ''));
  } catch {
    raw = null;
  }
  const values = parseFormValues(raw);
  return isPackId(id) && values ? { id, values, intent: formData.get('intent') === 'submit' ? 'submit' : 'save' } : null;
}

/** 11-1회차: 현재 약관 동의 전이면 쓰기 전에 알려 준다(DB도 terms_required로 같은 기준을 지킨다) */
async function needsTerms(userId: string): Promise<boolean> {
  const gate = await getTermsGate(userId);
  return gate.ok && gate.data.agreement === null;
}

/**
 * C02 ‘임시 저장’ / ‘심사 요청’. 역할·소유자·상태는 DB 함수가 다시 확인한다.
 * 신청이 받아들여지면(처음이든 이미 심사 중이든) C03으로 이동한다.
 */
export async function packEditorAction(_prev: EditorState, formData: FormData): Promise<EditorState> {
  const seq = Date.now();
  const form = readForm(formData);
  if (!form) return { formError: FAILED, seq };
  const session = await getSessionRole();
  if (!session || session.role !== 'creator') return { formError: NOT_CREATOR, seq };
  if (await needsTerms(session.user.id)) return { formError: TERMS, seq };

  const errors = form.intent === 'submit' ? validateForSubmit(form.values) : validateForSave(form.values);
  if (Object.keys(errors).length > 0) return { errors, seq };

  const payload = toDraftPayload(form.values);
  if (form.intent === 'save') {
    const saved = await saveMyPack(form.id, payload);
    if (!saved.ok) return { formError: FAILED, seq };
    return saved.data.status === 'locked' ? { locked: true, formError: LOCKED, seq } : { savedAt: nowKst(), seq };
  }

  const submitted = await submitMyPack(form.id, payload);
  if (!submitted.ok) return { formError: '심사를 요청하지 못했어요. 이전에 저장한 내용은 그대로예요. 잠시 후 다시 눌러 주세요.', seq };
  const out = submitted.data;
  if (out.status === 'invalid') return { errors: errorsFromMissing(out.missing), seq };
  if (out.status === 'locked') return { locked: true, formError: LOCKED, seq };
  redirect(`/studio/packs/${form.id}?submitted=1`);
}

export type ImageResult = { ok: true; url: string | null } | { ok: false; message: string; locked?: boolean };

/** 대표 이미지 올리기·떼기 (폼의 다른 입력과 따로 저장). 실패해도 이전 이미지·초안은 그대로 */
export async function packImageAction(packId: string, formData: FormData): Promise<ImageResult> {
  if (!isPackId(packId)) return { ok: false, message: '팩을 찾을 수 없어요.' };
  const session = await getSessionRole();
  if (!session || session.role !== 'creator') return { ok: false, message: NOT_CREATOR };
  if (await needsTerms(session.user.id)) return { ok: false, message: TERMS };

  const file = formData.get('image');
  const remove = formData.get('remove') === '1';
  if (!remove && !(file instanceof File && file.size > 0)) return { ok: false, message: '이미지 파일을 골라 주세요.' };
  if (file instanceof File && !remove) {
    if (!IMAGE_TYPES[file.type]) return { ok: false, message: 'JPG·PNG·WEBP 이미지만 올릴 수 있어요.' };
    if (file.size > IMAGE_MAX_BYTES) return { ok: false, message: '이미지는 2MB까지 올릴 수 있어요.' };
  }

  const result = await setMyPackImage(session.user.id, packId, remove ? null : (file as File));
  if (result.ok && result.data.status === 'saved') return { ok: true, url: result.data.url };
  // 업로드 단계의 거절(Storage 정책)도 신청 뒤라면 잠금으로 알려 준다
  const pack = await getMyPack(packId);
  if (result.ok || (pack.ok && pack.data && !isEditable(pack.data.status))) return { ok: false, message: LOCKED, locked: true };
  return { ok: false, message: '이미지를 저장하지 못했어요. 이전 이미지와 작성 중인 내용은 그대로예요. 다시 시도해 주세요.' };
}
