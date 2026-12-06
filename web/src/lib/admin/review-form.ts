import { PACK_THEMES, type PackTheme } from '../catalog/types';

/**
 * 9회차 M02 심사 입력 (순수 함수). 같은 규칙을 DB 함수 review_creator_pack이 다시 확인한다.
 * 승인 = 네 가지 검토 항목 모두 + 허용된 테마 한 개, 반려 = 공백을 뺀 사유.
 */

export const REVIEW_CHECKS = [
  { key: 'safety', label: '기기 손상·안전 위험이 없는지 확인했어요' },
  { key: 'source', label: '안내 출처를 확인했어요' },
  { key: 'completeness', label: '설명이 충실한지(준비물·순서) 확인했어요' },
  { key: 'theme_fit', label: '고른 전시 테마에 맞는지 확인했어요' },
] as const;

export type CheckKey = (typeof REVIEW_CHECKS)[number]['key'];
export type Decision = 'approved' | 'rejected';

export interface ReviewInput {
  decision: Decision;
  checks: Record<CheckKey, boolean>;
  theme: PackTheme | null;
  reason: string;
}

export const REASON_MAX = 500;
export const REVIEW_FIELDS = ['checks', 'theme', 'reason'] as const;
export type ReviewField = (typeof REVIEW_FIELDS)[number];
export type ReviewErrors = Partial<Record<ReviewField, string>>;

const isTheme = (v: unknown): v is PackTheme => (PACK_THEMES as readonly string[]).includes(v as string);

/** 서버 액션의 FormData → 심사 입력 (모르는 값은 버린다) */
export function parseReviewForm(form: FormData): ReviewInput | null {
  const decision = form.get('decision');
  if (decision !== 'approved' && decision !== 'rejected') return null;
  const checks = Object.fromEntries(REVIEW_CHECKS.map((c) => [c.key, form.get(`check_${c.key}`) === 'on'])) as Record<CheckKey, boolean>;
  const theme = form.get('theme');
  const reason = form.get('reason');
  return { decision, checks, theme: isTheme(theme) ? theme : null, reason: typeof reason === 'string' ? reason.slice(0, REASON_MAX * 2) : '' };
}

/** 승인 = 네 항목 + 테마, 반려 = 공백을 뺀 사유. 10-C부터 유료 팩도 같은 규칙(가격은 제출본 그대로 발행) */
export function validateReview(input: ReviewInput): ReviewErrors {
  if (input.decision === 'rejected') {
    const reason = input.reason.trim();
    if (!reason) return { reason: '반려 사유를 적어 주세요. 제작자가 ‘내가 만든 청소법’에서 그대로 읽고 고쳐요.' };
    if (reason.length > REASON_MAX) return { reason: `반려 사유는 ${REASON_MAX}자까지 적을 수 있어요.` };
    return {};
  }
  const errors: ReviewErrors = {};
  if (!REVIEW_CHECKS.every((c) => input.checks[c.key])) errors.checks = '승인하려면 네 가지 검토 항목을 모두 확인해 주세요.';
  if (!input.theme) errors.theme = '전시 테마를 하나 골라 주세요.';
  return errors;
}

export function firstReviewError(errors: ReviewErrors | undefined): ReviewField | null {
  return REVIEW_FIELDS.find((f) => Boolean(errors?.[f])) ?? null;
}

/** DB가 거절한 이유(raise 메시지) → 화면 칸 */
export function errorsFromDb(message: string): ReviewErrors | null {
  if (message.includes('reason_required')) return { reason: '반려 사유를 적어 주세요.' };
  if (message.includes('theme_required')) return { theme: '전시 테마를 하나 골라 주세요.' };
  if (message.includes('checks_required')) return { checks: '승인하려면 네 가지 검토 항목을 모두 확인해 주세요.' };
  if (message.includes('incomplete')) return { checks: '신청 내용에 빠진 필수 항목이 있어 승인할 수 없어요. 반려해 주세요.' };
  return null;
}
