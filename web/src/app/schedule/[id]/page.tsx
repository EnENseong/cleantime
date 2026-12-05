import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { MemberScheduleDetail } from '@/components/member/MemberScheduleDetail';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내 청소 상세', robots: NO_INDEX };

export default function MemberScheduleDetailPage({ params }: PageProps<'/schedule/[id]'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {params.then(({ id }) => (
        <MemberScheduleDetail id={id} from={`/schedule/${encodeURIComponent(id)}`} />
      ))}
    </Suspense>
  );
}
