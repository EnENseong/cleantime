import Link from 'next/link';
import { Suspense } from 'react';
import { getSessionRole } from '@/lib/auth/role';
import { ActiveNav } from './ActiveNav';
import styles from './AppHeader.module.css';

/** 세션은 요청 시점 값이라 경계 안에서 확인한다 (cacheComponents) */
async function SessionNav() {
  const session = await getSessionRole();
  return <ActiveNav signedIn={Boolean(session)} creator={session?.role === 'creator'} admin={session?.role === 'admin'} />;
}

export function AppHeader() {
  return (
    <header className={styles.bar} data-app-header>
      {/* `/`는 proxy가 회원은 내 일정으로 보내고, 비회원에게는 첫 방문 랜딩을 보여 준다(11-2A) */}
      <Link href="/" className={styles.brand}>
        청소때
      </Link>
      {/* 12-D: 세션을 확인하기 전에는 메뉴 자리만 비워 둔다(회원에게 잠깐 ‘로그인’이 보이던 문제) */}
      <Suspense fallback={<span className={styles.navPending} aria-hidden="true" />}>
        <SessionNav />
      </Suspense>
    </header>
  );
}
