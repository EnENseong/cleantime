import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ReviewList } from '@/components/admin/ReviewList';
import ui from '@/components/ui.module.css';
import { parseReviewTab } from '@/lib/admin/reviews';

export const metadata: Metadata = { title: '팩 심사', robots: NO_INDEX };

/** M01 팩 심사 (운영자). ?status=approved|rejected, 기본은 대기 */
export default function ReviewsPage({ searchParams }: PageProps<'/admin/reviews'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then((sp) => (
        <ReviewList tab={parseReviewTab(sp.status)} />
      ))}
    </Suspense>
  );
}
