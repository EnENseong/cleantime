import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { ApplyView } from '@/components/member/ApplyView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '일정 등록', robots: NO_INDEX };

/** U04 일정 등록 (회원 전용, proxy가 비회원을 로그인으로 보낸다) */
export default function ApplyPage({ params, searchParams }: PageProps<'/packs/[id]/apply'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <ApplyView id={id} areasParam={sp.areas} deviceParam={sp.device} reapplyParam={sp.reapply} query={sp} />
      ))}
    </Suspense>
  );
}
