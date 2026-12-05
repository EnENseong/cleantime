import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ReviewView } from '@/components/admin/ReviewView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '신청 검토', robots: NO_INDEX };

/** M02 신청 검토 (운영자) */
export default function ReviewPage({ params }: PageProps<'/admin/reviews/[id]'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {params.then(({ id }) => (
        <ReviewView id={id} />
      ))}
    </Suspense>
  );
}
