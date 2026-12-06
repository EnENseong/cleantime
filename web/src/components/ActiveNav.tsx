'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEMO_SCHEDULE } from '@/lib/routes';
import styles from './AppHeader.module.css';

interface Props {
  pathname: string | null;
  signedIn: boolean;
  /** 8회차: 제작자에게만 ‘제작 공간’(12-K: ‘내 청소법’) */
  creator?: boolean;
  /** 9회차: 운영자에게만 ‘심사’ (12-J: 팩 심사만. 지난 제작자 신청은 심사 목록 아래 읽기 전용 링크) */
  admin?: boolean;
}

/** 세션별 메뉴: 비회원 ‘전시관 · 로그인’, 회원 ‘내 일정 · 전시관 · 내 계정’. 예시 일정 시연 안에서는 ‘내 일정 (시연)’ 추가 */
export function NavLinks({ pathname, signedIn, creator = false, admin = false }: Props) {
  const current = (prefix: string) => (pathname === prefix || pathname?.startsWith(`${prefix}/`) ? 'page' : undefined);
  const inDemo = pathname?.startsWith(DEMO_SCHEDULE) ?? false;
  return (
    <nav className={styles.nav} aria-label="주 메뉴">
      {signedIn && (
        <Link href="/schedule" aria-current={current('/schedule')}>
          내 일정
        </Link>
      )}
      <Link href="/packs" aria-current={current('/packs')}>
        전시관
      </Link>
      {creator && (
        <Link href="/studio" aria-current={current('/studio')}>
          내 청소법
        </Link>
      )}
      {admin && (
        <Link href="/admin/reviews" aria-current={current('/admin')} prefetch={false}>
          심사
        </Link>
      )}
      {inDemo && (
        <Link href={DEMO_SCHEDULE} aria-current="page">
          내 일정 (시연)
        </Link>
      )}
      {signedIn ? (
        <Link href="/account" aria-current={current('/account')}>
          내 계정
        </Link>
      ) : (
        <Link href="/login" aria-current={current('/login')}>
          로그인
        </Link>
      )}
    </nav>
  );
}

export function ActiveNav({ signedIn, creator, admin }: { signedIn: boolean; creator: boolean; admin: boolean }) {
  return <NavLinks pathname={usePathname()} signedIn={signedIn} creator={creator} admin={admin} />;
}
