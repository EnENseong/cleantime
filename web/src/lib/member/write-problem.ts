/** failed: 저장 안 됨이 확실 · login: 로그인 만료 · unknown: DB가 처리했는지 알 수 없음 */
export type WriteProblem = 'failed' | 'login' | 'unknown';

/**
 * DB 쓰기 오류를 구분한다. 4xx는 DB가 요청을 거절하고 되돌렸다는 답이다.
 * 응답이 없거나(status 0) 5xx면 저장된 뒤 응답만 잃었을 수 있어 실패로 단정하지 않는다.
 */
export function writeProblem(status: number, code = ''): WriteProblem {
  if (status === 401 || code === '28000') return 'login';
  return status >= 400 && status < 500 && status !== 408 ? 'failed' : 'unknown';
}
