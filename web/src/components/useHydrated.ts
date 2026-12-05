import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * 화면이 브라우저에서 준비(하이드레이션)됐는지. 서버 렌더·하이드레이션 전에는 false.
 * onSubmit으로 액션을 부르는 폼은 준비 전에 누르면 브라우저 기본 제출(GET, 입력이 주소에 붙음)이 되므로
 * 확정 버튼을 그때까지 잠근다(10회차 두 탭 확인에서 발견).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
