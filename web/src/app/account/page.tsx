import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { AccountView } from '@/components/member/AccountView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내 계정', robots: NO_INDEX };

// A02: 로그인한 사람만 (proxy가 먼저 막고, 화면에서도 다시 확인)
export default function AccountPage({ searchParams }: PageProps<'/account'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then(({ applied }) => (
        <AccountView applied={applied === '1'} />
      ))}
    </Suspense>
  );
}
