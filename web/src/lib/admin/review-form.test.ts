import { describe, expect, it } from 'vitest';
import { errorsFromDb, firstReviewError, parseReviewForm, validateReview, type ReviewInput } from './review-form';

const all = { safety: true, source: true, completeness: true, theme_fit: true };
const approve = (patch: Partial<ReviewInput> = {}): ReviewInput => ({ decision: 'approved', checks: all, theme: 'overdue', reason: '', ...patch });

describe('M02 심사 입력 검증', () => {
  it('네 항목 + 테마면 승인 가능', () => {
    expect(validateReview(approve())).toEqual({});
  });

  it('검토 한 항목 누락·테마 누락은 각각 오류, 화면 순서상 첫 오류는 검토 항목', () => {
    const e = validateReview(approve({ checks: { ...all, source: false }, theme: null }));
    expect(Object.keys(e)).toEqual(['checks', 'theme']);
    expect(firstReviewError(e)).toBe('checks');
  });

  it('10-C: 유료 팩도 무료와 같은 승인 규칙(보류 안내 없음)', () => {
    expect(validateReview(approve())).toEqual({});
    expect(validateReview(approve({ theme: null })).theme).toMatch(/테마/);
  });

  it('반려는 공백을 뺀 사유가 필요 (검토 항목·테마는 보지 않음)', () => {
    expect(validateReview({ ...approve(), decision: 'rejected', reason: '   ' }).reason).toMatch(/사유/);
    expect(validateReview({ decision: 'rejected', checks: { ...all, safety: false }, theme: null, reason: ' 보완 필요 ' })).toEqual({});
  });
});

describe('폼 해석 · DB 오류 연결', () => {
  it('체크박스·테마·결정을 읽고 모르는 테마는 버린다', () => {
    const fd = new FormData();
    fd.set('decision', 'approved');
    fd.set('check_safety', 'on');
    fd.set('theme', 'summer');
    expect(parseReviewForm(fd)).toMatchObject({ decision: 'approved', checks: { safety: true, source: false }, theme: null });
    fd.set('decision', 'publish');
    expect(parseReviewForm(fd)).toBeNull();
  });

  it('DB raise 메시지 → 칸', () => {
    expect(errorsFromDb('theme_required')).toEqual({ theme: expect.any(String) });
    expect(errorsFromDb('something else')).toBeNull();
  });
});
