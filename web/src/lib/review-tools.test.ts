import { describe, expect, it } from 'vitest';
import { showReviewTools } from './review-tools';

describe('showReviewTools', () => {
  it('개발 서버에서는 검토 도구를 보여야 한다', () => {
    expect(showReviewTools('development', undefined)).toBe(true);
  });

  it('운영 빌드에서는 기본으로 숨겨야 한다', () => {
    expect(showReviewTools('production', undefined)).toBe(false);
    expect(showReviewTools('production', '')).toBe(false);
    expect(showReviewTools('production', 'true')).toBe(false);
  });

  it('운영 빌드라도 NEXT_PUBLIC_REVIEW_TOOLS=1이면 보여야 한다', () => {
    expect(showReviewTools('production', '1')).toBe(true);
  });

  it('테스트 환경은 개발로 보지 않는다', () => {
    expect(showReviewTools('test', undefined)).toBe(false);
  });
});
