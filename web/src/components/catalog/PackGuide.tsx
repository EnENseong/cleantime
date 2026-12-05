'use client';

import { useId } from 'react';
import type { StepGroup } from '@/lib/catalog/selection';
import type { Supply } from '@/lib/catalog/types';
import styles from './catalog.module.css';
import { SourceText } from './SourceText';

/** 준비물 목록: 용도·고르는 기준·외부 구매처 (서버·클라이언트 공용, 상태 없음) */
export function SupplyPanel({ supplies, title = '① 준비물' }: { supplies: readonly Supply[]; title?: string }) {
  const titleId = useId();
  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>
        {title} <span>{supplies.length}가지</span>
      </h2>
      <ul className={styles.supplies}>
        {supplies.map((s) => (
          <li key={s.id}>
            <span className={styles.supplyName}>{s.name}</span>
            <span className={styles.supplyText}>{s.purpose}</span>
            {s.criteria && <span className={styles.supplyText}>고르는 기준: {s.criteria}</span>}
            {s.shop && (
              <a className={styles.shopLink} href={s.shop.url} target="_blank" rel="noopener noreferrer external">
                구매처 보기 ↗<span className="sr-only"> ({s.name}, {s.shop.label}, 새 창에서 외부 판매처 열기)</span>
              </a>
            )}
            {s.shop && <span className={styles.shopNote}>{s.shop.label} · 외부 판매처로 이동해요</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StepPanel({ groups, source }: { groups: readonly StepGroup[]; source: string }) {
  const titleId = useId();
  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>② 방법</h2>
      {groups.map((g) => (
        <div className={styles.stepGroup} key={g.area?.id ?? 'common'}>
          {/* 부위별 방법이 함께 있을 때만 공통 단계를 ‘먼저’로 구분한다 */}
          {(g.area || groups.length > 1) && <h3>{g.area ? g.area.name : '먼저'}</h3>}
          <ol>
            {g.steps.map((step) => (
              <li key={step.key}>{step.body}</li>
            ))}
          </ol>
        </div>
      ))}
      <p className={styles.source}>
        출처: <SourceText source={source} />
      </p>
    </section>
  );
}
