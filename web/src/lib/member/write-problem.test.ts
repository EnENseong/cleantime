import { describe, expect, it } from 'vitest';
import { writeProblem } from './write-problem';

describe('DB 쓰기 오류 구분', () => {
  it.each([
    ['단계 검증 실패', 400, 'P0001', 'failed'],
    ['권한 없음', 403, '42501', 'failed'],
    ['토큰 만료', 401, 'PGRST303', 'login'],
    ['함수의 로그인 확인', 403, '28000', 'login'],
    ['응답 없음', 0, '', 'unknown'],
    ['연결 코드가 있는 응답 없음', 0, 'EPIPE', 'unknown'],
    ['게이트웨이 시간 초과', 504, '', 'unknown'],
    ['요청 시간 초과', 408, '', 'unknown'],
  ] as const)('%s', (_name, status, code, expected) => {
    expect(writeProblem(status, code)).toBe(expected);
  });
});
