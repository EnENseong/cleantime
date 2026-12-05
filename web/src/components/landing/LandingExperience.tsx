'use client';

import { useId, useRef, type MouseEvent } from 'react';
import type { LandingGuide } from '@/lib/catalog/landing';
import { AgainScene } from './AgainScene';
import { FindScene } from './FindScene';
import styles from './landing.module.css';
import { PickScene } from './PickScene';
import { PlacesScene } from './PlacesScene';
import { ToolsScene } from './ToolsScene';
import { useLandingSelection } from './useLandingSelection';
import { useLandingStage } from './useLandingStage';

/** 첫 화면 안의 이동 대상. 숨은 이전 화면과 겹치지 않게 useId로 만든다 */
export interface Jump {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * 바로가기: 구역으로 옮기고 제목에 포커스를 둔다. 주소에 #을 남기지 않는다
 * — 해시 기록이 생기면 선택을 담은 주소(?areas=)와 뒤로 가기가 어긋난다.
 */
function jumpTo(titleId: string): Jump {
  return {
    href: `#${titleId}`,
    onClick: (event) => {
      const title = document.getElementById(titleId);
      if (!title || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      title.closest('[data-part]')?.scrollIntoView({ block: 'start' });
      title.focus({ preventScroll: true });
    },
  };
}

/** ① 발견 → ② 선택 → ③ 준비물과 방법 → ④ 청소와 반복 → ⑤ 다른 장소. 하나의 3D 욕실이 ①–④를 잇는다 */
export function LandingExperience({ guide }: { guide: LandingGuide }) {
  const root = useRef<HTMLElement>(null);
  const { selected, toggle } = useLandingSelection(guide.areas);
  const pickId = useId();
  const placesId = useId();
  useLandingStage(root, selected);

  return (
    <main ref={root} className={styles.root}>
      <div className={styles.room} data-room aria-hidden="true" />
      <FindScene toPick={jumpTo(pickId)} toPlaces={jumpTo(placesId)} />
      <PickScene guide={guide} selected={selected} onToggle={toggle} titleId={pickId} />
      <ToolsScene guide={guide} selected={selected} />
      <AgainScene guide={guide} selected={selected} toPick={jumpTo(pickId)} />
      <PlacesScene titleId={placesId} />
    </main>
  );
}
