import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { CreatorApplyView } from '@/components/creator/CreatorApplyView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '제작자 신청', robots: NO_INDEX };

/** A04 제작자 신청 (일반 회원). 비회원은 proxy가 로그인 후 이 화면으로 돌려보낸다 */
export default function CreatorApplyPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <CreatorApplyView />
    </Suspense>
  );
}
