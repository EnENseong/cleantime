import { useId } from 'react';
import { EXAMPLE_AREA, landingHero, landingSupplies, type LandingGuide } from '@/lib/catalog/landing';
import details from './details.module.css';
import styles from './landing.module.css';
import { PackLink } from './PickScene';
import { SupplyIcon, SupplyPattern } from './SupplyIcon';

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];

function basis(guide: LandingGuide, selected: readonly string[] | null): string {
  if (selected === null) return '고른 곳을 확인하는 중이에요.';
  const names = guide.areas.filter((a) => selected.includes(a.id)).map((a) => a.name);
  if (!names.length) return `아직 고른 곳이 없어서 ${guide.areas.find((a) => a.id === EXAMPLE_AREA)?.name ?? '세면대 기둥 뒤'}를 예로 놓았어요.`;
  return `${names.join(', ')} 기준이에요.${names.length > 1 ? ' 같이 쓰는 준비물은 한 번만 셌어요.' : ''}`;
}

/** ③ 준비물과 방법: 고른 곳에 맞는 실제 준비물 선반과 먼저 할 일 한 문장 */
export function ToolsScene({ guide, selected }: { guide: LandingGuide; selected: readonly string[] | null }) {
  const titleId = useId();
  const dotId = useId();
  const areas = selected?.length ? selected : [EXAMPLE_AREA];
  const supplies = landingSupplies(guide, areas);
  const hero = guide.areas.find((a) => a.id === landingHero(areas));

  return (
    <section className={styles.tools} data-part="tools" data-pending={selected === null} aria-labelledby={titleId}>
      <SupplyPattern id={dotId} />
      <div className={styles.wrap}>
        <h2 id={titleId}>준비물은 {COUNT[supplies.length] ?? supplies.length} 가지면 돼요</h2>
        <p className={styles.sub}>{basis(guide, selected)}</p>
        <ul className={details.shelf} data-count={supplies.length}>
          {supplies.map((id) => (
            <li key={id}>
              <SupplyIcon id={id} dots={dotId} />
              {guide.supplyNames[id]}
            </li>
          ))}
        </ul>
        <div className={details.first}>
          {hero && (
            <dl>
              <dt>{hero.name}, 먼저 할 일</dt>
              <dd>{hero.firstStep}</dd>
            </dl>
          )}
          <PackLink selected={selected} dark />
        </div>
      </div>
    </section>
  );
}
