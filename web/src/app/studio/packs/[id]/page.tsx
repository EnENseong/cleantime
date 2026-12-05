import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { PackStatusView } from '@/components/studio/PackStatusView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '신청 내역', robots: NO_INDEX };

/** C03 신청 내역 (소유자만) */
export default function PackStatusPage({ params, searchParams }: PageProps<'/studio/packs/[id]'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => (
        <PackStatusView id={id} submitted={query.submitted === '1'} />
      ))}
    </Suspense>
  );
}
