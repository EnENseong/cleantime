import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ApplicationView } from '@/components/admin/ApplicationView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '제작자 신청 검토', robots: NO_INDEX };

/** M04 제작자 신청 검토 (운영자). ?already=1은 이미 처리된 신청에 결정을 눌렀을 때 */
export default function CreatorApplicationPage({ params, searchParams }: PageProps<'/admin/creators/[id]'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <ApplicationView id={id} already={sp.already === '1'} />
      ))}
    </Suspense>
  );
}
