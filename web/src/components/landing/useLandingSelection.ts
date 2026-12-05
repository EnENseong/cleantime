import { useState, useSyncExternalStore } from 'react';
import { landingHref, parseLandingAreas, toggleLandingArea } from '@/lib/catalog/landing';
import type { PackArea } from '@/lib/catalog/types';

/**
 * 고른 부위의 유일한 기준. 주소 ?areas=에서 읽고, 고를 때마다 주소에 다시 남긴다.
 * 첫 화면에 들어올 때마다(새로 고침·뒤로 가기·숨었다가 다시 보일 때) 주소를 새로 읽는다.
 */
function createStore(areas: readonly PackArea[]) {
  let value: readonly string[] | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((f) => f());
  const read = () => {
    // 다른 화면으로 넘어가는 중의 주소는 읽지 않는다
    if (window.location.pathname !== '/') return;
    const next = parseLandingAreas(areas, new URLSearchParams(window.location.search).get('areas') ?? undefined);
    if (value?.join() === next.join()) return;
    value = next;
    emit();
  };
  const write = () => value && window.history.replaceState(window.history.state, '', landingHref(value));
  // 첫 화면에서 ‘청소때’를 누르면 주소만 `/`로 바뀐다. 화면에 남은 선택을 주소에도 다시 남긴다(지원하는 브라우저만)
  const keep = (event: Event) => {
    const moved = (event as Event & { navigationType: string | null }).navigationType;
    if (moved !== 'traverse' && window.location.pathname === '/' && value?.length && !window.location.search) write();
  };
  const { navigation } = globalThis as { navigation?: EventTarget };
  return {
    get: () => {
      if (value === null) read();
      return value;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      read();
      window.addEventListener('popstate', read);
      navigation?.addEventListener('currententrychange', keep);
      return () => {
        listeners.delete(listener);
        window.removeEventListener('popstate', read);
        navigation?.removeEventListener('currententrychange', keep);
      };
    },
    toggle: (areaId: string) => {
      if (value === null) return;
      value = toggleLandingArea(areas, value, areaId);
      write();
      emit();
    },
  };
}

/** selected가 null이면 아직 주소를 읽기 전(서버가 보낸 화면) — 고르기와 상세 이동을 잠근다 */
export function useLandingSelection(areas: readonly PackArea[]) {
  const [store] = useState(() => createStore(areas));
  const selected = useSyncExternalStore(store.subscribe, store.get, () => null);
  return { selected, toggle: store.toggle };
}
