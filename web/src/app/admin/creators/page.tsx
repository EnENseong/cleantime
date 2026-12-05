import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ApplicationList } from '@/components/admin/ApplicationList';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '제작자 신청' };

/** M03 제작자 신청 대기 (운영자) */
export default function CreatorApplicationsPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <ApplicationList />
    </Suspense>
  );
}
