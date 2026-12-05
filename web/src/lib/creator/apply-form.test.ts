import { describe, expect, it } from 'vitest';
import {
  APPLY_MESSAGES,
  DECISION_MESSAGES,
  firstApplyError,
  firstDecisionError,
  parseDecisionForm,
  PITCH_MAX,
  termsClauses,
  validateApply,
  validateDecision,
} from './apply-form';

describe('제작자 신청 입력 (A04)', () => {
  it('문장과 동의가 있으면 통과한다', () => {
    expect(validateApply({ pitch: '자취방 창틀 안쪽 먼지 청소 팩', agreed: true })).toEqual({});
  });

  it('공백만 적은 문장은 빈 문장으로 본다', () => {
    expect(validateApply({ pitch: ' \n\t ', agreed: true })).toEqual({ pitch: APPLY_MESSAGES.pitchRequired });
  });

  it('동의를 빠뜨리면 약관 오류', () => {
    expect(validateApply({ pitch: '창틀', agreed: false })).toEqual({ terms: APPLY_MESSAGES.termsRequired });
  });

  it('글자 수는 앞뒤 공백을 뺀 길이로 센다', () => {
    expect(validateApply({ pitch: `  ${'가'.repeat(PITCH_MAX)}  `, agreed: true })).toEqual({});
    expect(validateApply({ pitch: '가'.repeat(PITCH_MAX + 1), agreed: true }).pitch).toBe(APPLY_MESSAGES.pitchTooLong);
  });

  it('첫 오류는 문장 → 약관 순서', () => {
    const errors = validateApply({ pitch: '', agreed: false });
    expect(firstApplyError(errors)).toBe('pitch');
    expect(firstApplyError({ terms: 'x' })).toBe('terms');
    expect(firstApplyError({})).toBeNull();
  });
});

describe('제작자 신청 심사 (M04)', () => {
  const form = (entries: Record<string, string>) => {
    const f = new FormData();
    Object.entries(entries).forEach(([k, v]) => f.set(k, v));
    return f;
  };

  it('결정·확인·사유를 읽고 모르는 결정은 버린다', () => {
    expect(parseDecisionForm(form({ decision: 'approved', check_cleaning: 'on' }))).toEqual({
      decision: 'approved',
      checks: { cleaning: true, target: false },
      reason: '',
    });
    expect(parseDecisionForm(form({ decision: 'hold' }))).toBeNull();
  });

  it('승인은 두 확인이 모두 필요하다', () => {
    expect(validateDecision({ decision: 'approved', checks: { cleaning: true, target: false }, reason: '' })).toEqual({
      checks: DECISION_MESSAGES.checks,
    });
    expect(validateDecision({ decision: 'approved', checks: { cleaning: true, target: true }, reason: '' })).toEqual({});
  });

  it('공백만 있는 사유로는 반려할 수 없다', () => {
    expect(validateDecision({ decision: 'rejected', checks: { cleaning: false, target: false }, reason: '   ' })).toEqual({
      reason: DECISION_MESSAGES.reasonRequired,
    });
    expect(
      validateDecision({ decision: 'rejected', checks: { cleaning: false, target: false }, reason: '어느 부위를 다루는지 적어 주세요.' }),
    ).toEqual({});
  });

  it('첫 오류는 확인 → 사유 순서', () => {
    expect(firstDecisionError({ reason: 'x', checks: 'y' })).toBe('checks');
    expect(firstDecisionError(undefined)).toBeNull();
  });
});

describe('약관 원문 → 조항', () => {
  it('‘N. 제목: 내용’ 줄을 나누고 형식이 다른 줄은 그대로 둔다', () => {
    expect(termsClauses('1. 판매와 정산: 80% · 20%\n\n2. 지급: 현금 없음\n그 밖의 안내')).toEqual([
      { heading: '판매와 정산', text: '80% · 20%' },
      { heading: '지급', text: '현금 없음' },
      { heading: null, text: '그 밖의 안내' },
    ]);
  });
});
