import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ReviewList } from '@/components/admin/ReviewList';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '심사 대기', robots: NO_INDEX };

/** M01 심사 대기 (운영자) */
export default function ReviewsPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <ReviewList />
    </Suspense>
  );
}
