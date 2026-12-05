import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import Link from 'next/link';
import { Suspense } from 'react';
import { ScheduleDetail } from '@/components/schedule/ScheduleDetail';
import ui from '@/components/ui.module.css';
import { DEMO_SCHEDULE } from '@/lib/routes';

export const metadata: Metadata = { title: '내 청소 상세', robots: NO_INDEX };

// cacheComponents: params는 Suspense 경계 안에서 풀어 나머지 화면 틀은 미리 렌더링한다
export default function ScheduleDetailPage({ params }: PageProps<'/demo/schedule/[id]'>) {
  return (
    <Suspense fallback={<DetailFallback />}>
      {params.then(({ id }) => (
        <ScheduleDetail id={id} />
      ))}
    </Suspense>
  );
}

function DetailFallback() {
  return (
    <main className={ui.main} aria-busy="true">
      <Link href={DEMO_SCHEDULE} className={ui.back}>
        ← 내 일정
      </Link>
      <p className={ui.date}>일정을 불러오는 중이에요.</p>
    </main>
  );
}
