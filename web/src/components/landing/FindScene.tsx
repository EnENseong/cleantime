import { useId } from 'react';
import type { Jump } from './LandingExperience';
import styles from './landing.module.css';
import { Poster } from './Poster';

/** ① 발견: 정면은 깨끗한데, 스크롤하면 세면대를 돌아 기둥 뒤 먼지가 보인다 */
export function FindScene({ toPick, toPlaces }: { toPick: Jump; toPlaces: Jump }) {
  const titleId = useId();
  return (
    <section className={styles.find} data-part="find" aria-labelledby={titleId}>
      <div className={styles.stage} data-stage>
        <div className={styles.stageText}>
          <h1 id={titleId} className={styles.title}>
            <span>세면대는 </span>
            <span>닦았는데,</span> <span className={styles.mark}>기둥 뒤는요?</span>
          </h1>
          {/* 첫 문장이 이 화면의 설명이고, 나머지는 그림을 따라 바뀌는 말이라 낭독하지 않는다 */}
          <div className={styles.leads} data-leads="0">
            <p>자주 잊는 곳을 고르면 준비물과 청소 방법을 보여 드려요. 다음 청소일도 챙겨 드려요.</p>
            <p aria-hidden="true">정면에서는 안 보이는 자리라 먼지가 남아 있었네요.</p>
            <p aria-hidden="true">욕실에는 이런 자리가 네 곳 더 있어요.</p>
          </div>
          <div className={styles.actions}>
            <a className={styles.button} {...toPick}>
              청소할 곳 고르기
            </a>
            <a className={styles.link} {...toPlaces}>
              화장실 말고 다른 곳
            </a>
          </div>
        </div>
        <div className={styles.slot} data-slot="find" role="img" aria-label="세면대를 옆으로 돌려 본 그림. 기둥과 벽 사이 틈에 먼지 뭉치가 모여 있다">
          <Poster name="front" when="pinned" eager />
          <Poster name="side" when="flat" />
          <div className={styles.tip} data-tip aria-hidden="true">
            기둥과 벽 사이, 여기
          </div>
        </div>
        <p className={styles.cue} data-cue aria-hidden="true">
          스크롤해서 기둥 뒤를 확인해 보세요 ↓
        </p>
      </div>
    </section>
  );
}
