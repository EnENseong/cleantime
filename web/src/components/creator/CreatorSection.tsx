import Link from 'next/link';
import type { Role } from '@/lib/auth/role';
import ui from '../ui.module.css';
import styles from './creator.module.css';

/**
 * A02 역할에 맞는 다음 행동 하나(12-J). 일반 회원 → 내 청소법 공유하기(약관 동의로 바로 제작자),
 * 제작자 → 제작 공간, 운영자 → 팩 심사. 신청 대기·반려 안내는 신청 방식 폐지로 없앴다.
 */
export function CreatorSection({ role }: { role: Role }) {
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

const COPY: Record<Role, { title: string; body: string; href: string; action: string }> = {
  user: {
    title: '내 청소법 공유하기',
    body: '내가 쓰는 청소 방법을 팩으로 만들어 나눠 보세요. 약관에 동의하면 바로 시작하고, 팩은 운영자 심사 뒤 전시관에 공개돼요.',
    href: '/account/creator',
    action: '내 청소법 공유하기',
  },
  creator: {
    title: '제작 공간',
    body: '작성 중인 팩을 이어서 쓰고, 심사 결과와 판매·적립을 확인해요. 내 일정과 구매한 팩은 그대로 쓸 수 있어요.',
    href: '/studio',
    action: '제작 공간으로 이동',
  },
  admin: {
    title: '팩 심사',
    body: '제작자가 공개를 요청한 팩을 읽고 승인하거나 반려해요.',
    href: '/admin/reviews',
    action: '심사 목록으로',
  },
};
