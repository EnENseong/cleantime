import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ApplicationView } from '@/components/admin/ApplicationView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '지난 제작자 신청', robots: NO_INDEX };

/** M04 지난 제작자 신청 한 건 (운영자, 읽기 전용 — 12-J 신청·승인 폐지) */
export default function CreatorApplicationPage({ params }: PageProps<'/admin/creators/[id]'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {params.then(({ id }) => (
        <ApplicationView id={id} />
      ))}
    </Suspense>
  );
}
