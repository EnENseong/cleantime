import Link from 'next/link';
import { useId } from 'react';
import { AREA_VISUALS, EXAMPLE_AREA, landingHero, landingPackHref, type LandingGuide } from '@/lib/catalog/landing';
import { CATALOG_HOME } from '@/lib/routes';
import type { Jump } from './LandingExperience';
import details from './details.module.css';
import styles from './landing.module.css';
import { Poster } from './Poster';

interface Props {
  guide: LandingGuide;
  selected: readonly string[] | null;
  toPick: Jump;
}

/** ④ 청소와 반복: 닦기 → 깨끗해짐 → 14일 → 내 일정 카드(예시). 여기서 저장은 일어나지 않는다 */
export function AgainScene({ guide, selected, toPick }: Props) {
  const titleId = useId();
  const areas = selected?.length ? selected : [EXAMPLE_AREA];
  const hero = landingHero(areas);
  const names = guide.areas.filter((a) => areas.includes(a.id)).map((a) => a.name);

  return (
    <section className={styles.again} data-part="again" aria-labelledby={titleId}>
      <div className={styles.stage} data-stage>
        <div className={styles.stageText}>
          <h2 id={titleId}>닦은 날부터 다시 세어 드려요</h2>
          {/* 날짜는 스크롤마다 바뀌므로 낭독기에는 고정된 한 문장만 */}
          <p className="sr-only">예: 14일마다 닦기로 하고 12월 3일에 닦으면 다음 청소는 12월 17일이에요. 고른 곳: {names.join(', ')}</p>
          <div aria-hidden="true">
            <p className={details.date} data-date>
              12월 3일
            </p>
            <p className={details.state} data-state>
              오늘 닦아요
            </p>
            <div className={details.swap} data-swap>
              <div className={details.days}>
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} data-day>
                    {i + 4}
                  </i>
                ))}
              </div>
              <AgendaExample title={guide.title} areas={names} />
            </div>
          </div>
          <p className={details.note}>14일은 예시예요. 며칠마다 닦을지는 직접 정해요.</p>
          <div className={styles.actions}>
            <StartLink selected={selected} toPick={toPick} />
            <Link className={styles.link} href={CATALOG_HOME}>
              다른 팩 둘러보기
            </Link>
          </div>
        </div>
        <div className={styles.slot} data-slot="again">
          {/* 정지 그림도 고른 곳과 맞춘다 */}
          <Poster name="again" src={hero === EXAMPLE_AREA ? undefined : AREA_VISUALS[hero]?.src} />
          <DoneMark />
        </div>
        {/* 마지막 장면의 3D 캔버스 자리(글 뒤, z-index -1). 첫 자식은 글 상자여야 한다(stage.ts) */}
        <div className={styles.roomAgain} data-room-again aria-hidden="true" />
      </div>
    </section>
  );
}

/** 실제 내 일정(U01)의 대표 카드와 같은 모양·정보 순서 */
function AgendaExample({ title, areas }: { title: string; areas: readonly string[] }) {
  return (
    <div className={details.agenda}>
      <p className={details.flag}>
        다음 청소 <b>12월 17일</b>
        <i>내 일정 예시</i>
      </p>
      <p className={details.what}>{title}</p>
      <p className={details.areas}>
        <span>고른 곳</span> {areas.join(', ')}
      </p>
      <p className={details.meta}>예정일 12.17 (목) · 14일마다</p>
    </div>
  );
}

/** 고른 곳이 있으면 화장실 팩 상세(U03 → 일정 등록)로, 없으면 선택 장면으로 */
function StartLink({ selected, toPick }: Pick<Props, 'selected' | 'toPick'>) {
  const label = '내 청소 일정 만들기';
  if (selected === null) return <span className={styles.button} data-pending aria-hidden="true">{label}</span>;
  if (!selected.length) return <a className={styles.button} {...toPick}>{label}</a>;
  return <Link className={styles.button} href={landingPackHref(selected)} prefetch={false}>{label}</Link>;
}

/** 다 닦은 자리에 붙는 체크와 반짝임 */
function DoneMark() {
  return (
    <div className={details.done} data-done aria-hidden="true">
      <svg viewBox="-70 -70 140 140" width="140" height="140">
        <g className={details.spark}>
          <path d="M-46-34q3 13 14 15q-11 3-14 15q-3-12-14-15q11-2 14-15z" />
          <path d="M44-50q2 9 10 11q-8 2-10 11q-2-9-10-11q8-2 10-11z" />
          <path d="M50 16q2 8 9 10q-7 2-9 10q-2-8-9-10q7-2 9-10z" />
        </g>
        <circle r="25" />
        <path className={details.check} pathLength="1" d="M-11 1l8 8L12-9" />
      </svg>
    </div>
  );
}
