import Link from 'next/link';
import { filterHref } from '@/lib/catalog/labels';
import type { PackCategory } from '@/lib/catalog/types';
import { CATALOG_HOME } from '@/lib/routes';
import { PRIVACY_PATH } from '@/lib/privacy';
import styles from './landing.module.css';

/** 화장실이 아닌 곳: 전시관의 기존 분류 주소로 간다(세탁기 = 드럼·통돌이 모두) */
const PLACES: { category: PackCategory; label: string; hint: string }[] = [
  { category: 'washer', label: '세탁기', hint: '드럼·통돌이 세탁조' },
  { category: 'bedding', label: '침구', hint: '이불·베개' },
  { category: 'drain', label: '주방 배수구', hint: '싱크대 배수구' },
];

/** ⑤ 다른 장소 */
export function PlacesScene({ titleId }: { titleId: string }) {
  const links = [...PLACES.map((p) => ({ ...p, href: filterHref({ category: p.category, theme: null }) })), { label: '전체 팩', hint: '무료·유료 한눈에', href: CATALOG_HOME }];
  return (
    <section className={styles.places} data-part="places" aria-labelledby={titleId}>
      <div className={styles.wrap}>
        <h2 id={titleId} tabIndex={-1}>
          화장실 말고 다른 곳은요?
        </h2>
        <nav aria-labelledby={titleId}>
          <ul>
            {links.map((p) => (
              <li key={p.href}>
                <Link href={p.href}>
                  <b>{p.label}</b>
                  <small>{p.hint}</small>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className={styles.fine}>욕실은 닦는 위치를 설명하는 그림이에요.</p>
        <p className={styles.fine}>
          <Link href={PRIVACY_PATH} className={styles.policyLink}>
            개인정보처리방침
          </Link>
        </p>
      </div>
    </section>
  );
}
