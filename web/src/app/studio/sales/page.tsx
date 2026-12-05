import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { SalesView } from '@/components/studio/SalesView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '판매 내역', robots: NO_INDEX };

/** C04 판매 내역 (제작자). 세션·역할은 요청 시점 값이라 경계 안에서 확인한다 */
export default function SalesPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <SalesView />
    </Suspense>
  );
}
