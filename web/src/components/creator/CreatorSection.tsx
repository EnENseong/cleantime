import Link from 'next/link';
import type { Role } from '@/lib/auth/role';
import motion from '../interaction.module.css';
import ui from '../ui.module.css';
import styles from './creator.module.css';

/**
 * A02 역할에 맞는 다음 행동(12-J). 일반 회원 → 내 청소법 공유하기(약관 동의로 바로 제작자), 운영자 → 팩 심사.
 * 12-K: 제작자는 세 행동 — 새 청소법 작성하기(주 버튼) · 내가 만든 청소법(작성한 개수) · 판매·적립 내역.
 * packCount = null이면 개수를 못 읽은 것(링크는 그대로 보여 준다).
 */
export function CreatorSection({ role, packCount = null }: { role: Role; packCount?: number | null }) {
  if (role === 'creator') return <CreatorLinks packCount={packCount} />;
  const copy = COPY[role];
  return (
    <section className={styles.section} aria-labelledby="creator-h">
      <h2 id="creator-h">{copy.title}</h2>
      <p>{copy.body}</p>
      <div className={styles.buttons}>
        <Link href={copy.href} className={ui.button}>
          {copy.action}
        </Link>
      </div>
    </section>
  );
}

function CreatorLinks({ packCount }: { packCount: number | null }) {
  return (
    <section className={styles.section} aria-labelledby="creator-h">
      <h2 id="creator-h">내 청소법</h2>
      <Link href="/studio/packs/edit" className={`${ui.button} ${ui.key} ${styles.wide}`}>
        + 새 청소법 작성하기
      </Link>
      <ul className={styles.links}>
        <li>
          <Link href="/studio" className={motion.row}>
            <span>내가 만든 청소법</span>
            {packCount !== null && <b className={styles.count}>{packCount}개</b>}
            <span className={motion.arrow} aria-hidden="true">
              →
            </span>
          </Link>
        </li>
        <li>
          <Link href="/studio/sales" className={motion.row}>
            <span>판매·적립 내역</span>
            <span className={motion.arrow} aria-hidden="true">
              →
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}

const COPY: Record<Exclude<Role, 'creator'>, { title: string; body: string; href: string; action: string }> = {
  user: {
    title: '내 청소법 공유하기',
    body: '내가 쓰는 청소 방법을 팩으로 만들어 나눠 보세요. 약관에 동의하면 바로 시작하고, 팩은 운영자 심사 뒤 전시관에 공개돼요.',
    href: '/account/creator',
    action: '내 청소법 공유하기',
  },
  admin: {
    title: '팩 심사',
    body: '제작자가 공개를 요청한 팩을 읽고 승인하거나 반려해요.',
    href: '/admin/reviews',
    action: '심사 목록으로',
  },
};
