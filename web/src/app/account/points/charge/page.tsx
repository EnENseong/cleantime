import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChargeView } from '@/components/points/ChargeView';
import ui from '@/components/ui.module.css';
import { NO_INDEX } from '@/lib/site';

export const metadata: Metadata = { title: '포인트 충전', robots: NO_INDEX };

/** A06 모의 충전(회원 전용) */
export default function ChargePage({ searchParams }: PageProps<'/account/points/charge'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then((sp) => (
        <ChargeView nextParam={sp.next} needParam={sp.need} />
      ))}
    </Suspense>
  );
}
