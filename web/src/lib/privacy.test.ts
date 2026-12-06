import { describe, expect, it } from 'vitest';
import { decideRoute, isProtectedPath } from './auth/routing';
import { safeNextPath } from './auth/redirect';
import { PRIVACY_CONTACT_EMAIL, PRIVACY_DELETE_DAYS, PRIVACY_PATH } from './privacy';

describe('개인정보처리방침 경로', () => {
  it('비회원도 로그인 없이 열 수 있어야 한다', () => {
    expect(isProtectedPath(PRIVACY_PATH)).toBe(false);
    expect(decideRoute(PRIVACY_PATH, '', false)).toEqual({ type: 'next' });
  });

  it('회원도 그대로 열 수 있어야 한다', () => {
    expect(decideRoute(PRIVACY_PATH, '', true)).toEqual({ type: 'next' });
  });

  it('로그인 복귀 주소로는 쓰지 않는다(허용 목록 밖)', () => {
    expect(safeNextPath(PRIVACY_PATH)).toBeNull();
  });

  it('문의 이메일과 삭제 기한이 확정값이어야 한다', () => {
    expect(PRIVACY_CONTACT_EMAIL).toBe('cheongsottae@gmail.com'); // 12-L 서비스 문의처
    expect(PRIVACY_DELETE_DAYS).toBe(30);
  });
});
