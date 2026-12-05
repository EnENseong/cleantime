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
    let stopDiag: (() => void) | undefined;
    // 12-H 진단은 개발·검토 빌드와 Vercel 미리보기에서만(next.config env). 운영 번들에는 진단 코드가 들어가지 않는다
    const diag = process.env.LANDING_SCROLL_DIAG === '1' ? readDiag() : null;
    import('./scene/stage')
      .then(({ createStage }) => {
        if (!live) return;
        const created = createStage(el, { scrollMode: diag?.mode });
        stage.current = created;
        created.select(latest.current ?? [], landingHero(latest.current ?? []));
        if (diag?.on) void import('./scene/diag').then(({ startDiag }) => live && (stopDiag = startDiag(created)));
      })
      .catch(() => {
        // 그림 코드를 받지 못하면 정지 그림으로 보여 준다
        if (!live) return;
        el.dataset.graphics = 'none';
        el.dataset.flat = '';
      });
    return () => {
      live = false;
      stopDiag?.();
      stage.current?.destroy();
      stage.current = null;
    };
  }, [root]);
}

/**
 * 12-H 진단 켜기: `/?diag=1`(끄기 `?diag=0`), 따라가기 방식 비교 `&scroll=follow|direct|touch`(touch = PC에서 터치 기기 흉내).
 * 부위를 고르면 주소가 `?areas=`로 바뀌므로 이 탭(sessionStorage)에만 기억한다.
 */
function readDiag(): { on: boolean; mode: string | null } {
  const query = new URLSearchParams(location.search);
  try {
    if (query.has('diag')) sessionStorage.setItem('landing-diag', query.get('diag') === '1' ? query.get('scroll') ?? '' : 'off');
    const saved = sessionStorage.getItem('landing-diag');
    return { on: saved !== null && saved !== 'off', mode: saved && saved !== 'off' ? saved : null };
  } catch {
    return { on: query.get('diag') === '1', mode: query.get('scroll') };
  }
}
