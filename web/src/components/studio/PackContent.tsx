import { CATEGORY_LABELS, cycleLabel, priceLabel } from '@/lib/catalog/labels';
import type { CreatorPack } from '@/lib/studio/packs';
import styles from './studio.module.css';

/** 제출한(또는 저장한) 내용 — 읽기 전용 (C03 제작자, M02 운영자, C02 미리보기 공용). M02는 머리에 이미지·분류를 따로 둔다 */
export function PackContent({ pack, withFacts = true }: { pack: CreatorPack; withFacts?: boolean }) {
  const empty = <span className={styles.muted}>아직 적지 않았어요</span>;
  return (
    <div className={styles.content}>
      <section aria-label="이름과 소개">
        <h2>소개</h2>
        {withFacts && pack.imageUrl && (
          // 비공개 버킷 서명 주소(만료 있음)
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pack.imageUrl} alt={`${pack.title} 대표 이미지`} className={styles.preview} width={320} height={240} />
        )}
        <p>{pack.summary || empty}</p>
      </section>
      {withFacts && (
        <section aria-label="분류와 적용 조건">
          <h2>분류와 적용 조건</h2>
          <dl className={styles.facts}>
            <dt>분류</dt>
            <dd>{pack.category ? CATEGORY_LABELS[pack.category] : empty}</dd>
            <dt>적용 조건</dt>
            <dd>{pack.conditionLabel || empty}</dd>
            <dt>가격</dt>
            <dd>{pack.pricePoints === null ? empty : priceLabel(pack.pricePoints)}</dd>
            <dt>반복 주기</dt>
            <dd>{pack.cycleDays === null ? empty : cycleLabel(pack.cycleDays)}</dd>
          </dl>
        </section>
      )}
      <section aria-label="준비물">
        <h2>준비물 {pack.supplies.length}가지</h2>
        {pack.supplies.length ? (
          <ul>
            {pack.supplies.map((s, i) => (
              <li key={i}>
                <b>{s.name || '(이름 없음)'}</b> — {s.purpose || '용도 없음'}
                {s.criteria && <span className={styles.muted}> · 고르는 기준: {s.criteria}</span>}
              </li>
            ))}
          </ul>
        ) : (
          empty
        )}
      </section>
      <section aria-label="방법과 출처">
        <h2>청소 순서 {pack.steps.length}단계</h2>
        {pack.steps.length ? <ol>{pack.steps.map((s, i) => <li key={i}>{s}</li>)}</ol> : empty}
        <p className={styles.muted}>출처: {pack.sourceNote || '아직 적지 않았어요'}</p>
      </section>
    </div>
  );
}
