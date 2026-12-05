import Link from 'next/link';
import { useId } from 'react';
import { AREA_VISUALS, landingPackHref, landingStatus, type LandingGuide } from '@/lib/catalog/landing';
import styles from './landing.module.css';
import { Poster } from './Poster';
import { SCENE_AREAS } from './scene/areas';

interface Props {
  guide: LandingGuide;
  selected: readonly string[] | null;
  onToggle: (areaId: string) => void;
  titleId: string;
}

/** ② 선택: 목록의 체크박스 하나가 기준이고, 그림 속 이름표는 같은 체크박스의 라벨이다 */
export function PickScene({ guide, selected, onToggle, titleId }: Props) {
  const base = useId();
  const pending = selected === null;
  const picked = selected ?? [];
  const boxId = (areaId: string) => `${base}-${areaId}`;
  const names = new Map(guide.areas.map((a) => [a.id, a.name]));

  return (
    <section className={styles.pick} data-part="pick" aria-labelledby={titleId}>
      <div className={`${styles.wrap} ${styles.pickWrap}`}>
        <div className={styles.pickText}>
          <h2 id={titleId} tabIndex={-1} data-pick-title>
            안 보이는 데 때가 모여요
          </h2>
          <p className={styles.sub}>우리 집 화장실에 있는 곳을 골라 보세요.</p>
          <div className={styles.slot} data-slot="pick">
            <Poster name="back" />
            {SCENE_AREAS.map((id) => (
              // 같은 체크박스를 누르는 손잡이라 낭독기에는 한 번만(목록에서) 읽힌다
              <label key={id} className={styles.pin} data-pin={id} data-on={picked.includes(id)} htmlFor={boxId(id)} aria-hidden="true">
                <span>{names.get(id)}</span>
              </label>
            ))}
          </div>
          <div>
            <fieldset disabled={pending} aria-busy={pending || undefined} aria-labelledby={titleId}>
              <ul>
                {guide.areas.map((area) => (
                  <li key={area.id}>
                    <label className={styles.row}>
                      <input
                        type="checkbox"
                        id={boxId(area.id)}
                        checked={picked.includes(area.id)}
                        onChange={() => onToggle(area.id)}
                        aria-labelledby={`${boxId(area.id)}-name`}
                        aria-describedby={`${boxId(area.id)}-spot`}
                      />
                      <b id={`${boxId(area.id)}-name`}>{area.name}</b>
                      <AreaSpot area={area} id={`${boxId(area.id)}-spot`} />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className={styles.result}>
              <p role="status">{pending ? '고른 곳을 확인하는 중이에요' : landingStatus(guide, picked)}</p>
              <PackLink selected={selected} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AreaSpot({ area, id }: { area: LandingGuide['areas'][number]; id: string }) {
  const visual = AREA_VISUALS[area.id];
  return (
    <span className={styles.spot}>
      {/* 3D 그림을 못 쓸 때만 보이는 위치 그림(설명은 옆 글자가 대신한다) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {visual && <img src={visual.src} alt="" width={64} height={48} loading="lazy" />}
      <small id={id}>{visual?.spot ?? area.description}</small>
    </span>
  );
}

/** 화장실 팩 상세로. 주소에서 선택을 읽기 전에는 누를 수 있는 링크를 만들지 않는다 */
export function PackLink({ selected, dark = false }: { selected: readonly string[] | null; dark?: boolean }) {
  const className = `${styles.button} ${dark ? styles.dark : ''}`;
  if (selected === null) return <span className={className} data-pending aria-hidden="true">준비물·방법 보기</span>;
  return (
    // 고를 때마다 주소가 바뀌므로 미리 불러오지 않는다(선택 중 서버 요청 0)
    <Link className={className} href={landingPackHref(selected)} prefetch={false}>
      {selected.length ? '준비물·방법 보기' : '화장실 팩 소개 보기'}
    </Link>
  );
}
