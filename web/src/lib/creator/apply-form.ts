/**
 * 11-1회차 제작자 신청·심사 입력 규칙 (순수 함수).
 * 같은 규칙을 DB 함수 apply_creator · review_creator_application · agree_creator_terms가 다시 확인한다.
 */

export const PITCH_MAX = 200;
export const REJECT_REASON_MAX = 200;

/** A04 신청 폼: 한 문장 → 약관 동의 순서로 첫 오류를 찾는다 */
export const APPLY_FIELDS = ['pitch', 'terms'] as const;
export type ApplyField = (typeof APPLY_FIELDS)[number];
export type ApplyErrors = Partial<Record<ApplyField, string>>;

export interface ApplyInput {
  pitch: string;
  agreed: boolean;
}

export const APPLY_MESSAGES = {
  pitchRequired: '만들고 싶은 청소 팩을 한 문장으로 적어 주세요.',
  pitchTooLong: `한 문장으로 ${PITCH_MAX}자까지 적을 수 있어요.`,
  termsRequired: '제작자 약관을 읽고 동의해 주세요.',
} as const;

/** 공백만 있으면 빈 문장으로 본다(앞뒤 공백은 저장할 때 DB도 지운다) */
export function validateApply(input: ApplyInput): ApplyErrors {
  const errors: ApplyErrors = {};
  const pitch = input.pitch.trim();
  if (!pitch) errors.pitch = APPLY_MESSAGES.pitchRequired;
  else if (pitch.length > PITCH_MAX) errors.pitch = APPLY_MESSAGES.pitchTooLong;
  if (!input.agreed) errors.terms = APPLY_MESSAGES.termsRequired;
  return errors;
}

export function firstApplyError(errors: ApplyErrors | undefined): ApplyField | null {
  return APPLY_FIELDS.find((f) => Boolean(errors?.[f])) ?? null;
}

/** M04 운영자 확인 두 가지 (승인하려면 모두) */
export const APPLICATION_CHECKS = [
  { key: 'cleaning', label: '청소 주제예요' },
  { key: 'target', label: '만들 팩의 대상(공간)이나 부위를 이해할 수 있어요' },
] as const;

export type ApplicationCheckKey = (typeof APPLICATION_CHECKS)[number]['key'];
export type ApplicationDecision = 'approved' | 'rejected';

export interface ApplicationReviewInput {
  decision: ApplicationDecision;
  checks: Record<ApplicationCheckKey, boolean>;
  reason: string;
}

export const DECISION_FIELDS = ['checks', 'reason'] as const;
export type DecisionField = (typeof DECISION_FIELDS)[number];
export type DecisionErrors = Partial<Record<DecisionField, string>>;

export const DECISION_MESSAGES = {
  checks: '승인하려면 두 가지를 모두 확인해 주세요.',
  reasonRequired: '반려 사유를 한 문장으로 적어 주세요. 신청자가 내 계정에서 그대로 읽고 고쳐요.',
  reasonTooLong: `반려 사유는 ${REJECT_REASON_MAX}자까지 적을 수 있어요.`,
} as const;

/** 서버 액션 FormData → 심사 입력 (모르는 결정은 null) */
export function parseDecisionForm(form: FormData): ApplicationReviewInput | null {
  const decision = form.get('decision');
  if (decision !== 'approved' && decision !== 'rejected') return null;
  const checks = Object.fromEntries(APPLICATION_CHECKS.map((c) => [c.key, form.get(`check_${c.key}`) === 'on'])) as Record<
    ApplicationCheckKey,
    boolean
  >;
  const reason = form.get('reason');
  return { decision, checks, reason: typeof reason === 'string' ? reason.slice(0, REJECT_REASON_MAX * 2) : '' };
}

/** 승인 = 두 확인, 반려 = 공백을 뺀 사유 */
export function validateDecision(input: ApplicationReviewInput): DecisionErrors {
  if (input.decision === 'rejected') {
    const reason = input.reason.trim();
    if (!reason) return { reason: DECISION_MESSAGES.reasonRequired };
    if (reason.length > REJECT_REASON_MAX) return { reason: DECISION_MESSAGES.reasonTooLong };
    return {};
  }
  return APPLICATION_CHECKS.every((c) => input.checks[c.key]) ? {} : { checks: DECISION_MESSAGES.checks };
}

export function firstDecisionError(errors: DecisionErrors | undefined): DecisionField | null {
  return DECISION_FIELDS.find((f) => Boolean(errors?.[f])) ?? null;
}

/** 약관 원문(줄마다 ‘N. 제목: 내용’) → 화면 목록. 형식이 다르면 줄 그대로 */
export interface TermsClause {
  heading: string | null;
  text: string;
}

export function termsClauses(body: string): TermsClause[] {
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^\d+\.\s*([^:]{1,20}):\s*(.+)$/);
      return m ? { heading: m[1].trim(), text: m[2].trim() } : { heading: null, text: line.replace(/^\d+\.\s*/, '') };
    });
}
