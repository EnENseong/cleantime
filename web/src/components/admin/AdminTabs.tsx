import Link from 'next/link';
import styles from '../creator/creator.module.css';

/** 운영자 ‘심사’ 메뉴 안의 두 목록: 팩 전시 신청(M01)과 제작자 신청(M03)을 나눠 보여 준다 */
export function AdminTabs({ current }: { current: 'packs' | 'creators' }) {
  return (
    <nav aria-label="심사 종류">
      <ul className={styles.tabs}>
        <li>
          <Link href="/admin/reviews" prefetch={false} aria-current={current === 'packs' ? 'page' : undefined}>
            팩 전시 신청
          </Link>
        </li>
        <li>
          <Link href="/admin/creators" prefetch={false} aria-current={current === 'creators' ? 'page' : undefined}>
            제작자 신청
          </Link>
        </li>
      </ul>
    </nav>
  );
}
