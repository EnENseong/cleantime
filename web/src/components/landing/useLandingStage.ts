import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { landingHero } from '@/lib/catalog/landing';
import type { Stage } from './scene/stage';

/**
 * 욕실 장면 연결. 글과 링크가 나온 뒤 그림 코드를 따로 불러온다.
 * 다른 화면으로 가면(React Activity로 숨을 때 포함) 이벤트·프레임·GPU 자원을 모두 정리하고, 돌아오면 다시 만든다.
 */
export function useLandingStage(root: RefObject<HTMLElement | null>, selected: readonly string[] | null) {
  const stage = useRef<Stage | null>(null);
  const latest = useRef(selected);

  // 첫 화면에서만 공용 헤더를 위에 고정한다(고정 장면의 윗선)
  useLayoutEffect(() => {
    document.documentElement.dataset.pinHeader = '';
    return () => {
      delete document.documentElement.dataset.pinHeader;
    };
  }, []);

  useEffect(() => {
    latest.current = selected;
    stage.current?.select(selected ?? [], landingHero(selected ?? []));
  }, [selected]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let live = true;
    import('./scene/stage')
      .then(({ createStage }) => {
        if (!live) return;
        stage.current = createStage(el);
        stage.current.select(latest.current ?? [], landingHero(latest.current ?? []));
      })
      .catch(() => {
        // 그림 코드를 받지 못하면 정지 그림으로 보여 준다
        if (!live) return;
        el.dataset.graphics = 'none';
        el.dataset.flat = '';
      });
    return () => {
      live = false;
      stage.current?.destroy();
      stage.current = null;
    };
  }, [root]);
}
