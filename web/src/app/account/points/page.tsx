import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WalletView } from '@/components/points/WalletView';
import ui from '@/components/ui.module.css';
import { parseLedgerFilter } from '@/lib/member/ledger';
import { NO_INDEX } from '@/lib/site';

export const metadata: Metadata = { title: '포인트', robots: NO_INDEX };

/** A05 포인트 지갑(회원 전용, proxy가 비회원을 로그인으로 보낸다) */
export default function PointsPage({ searchParams }: PageProps<'/account/points'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then(({ f }) => (
        <WalletView filter={parseLedgerFilter(f)} />
      ))}
    </Suspense>
  );
}
