import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { CreatorSwitchView } from '@/components/creator/CreatorSwitchView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내 청소법 공유하기', robots: NO_INDEX };

/** A04 내 청소법 공유하기(12-J, 약관 동의로 제작자 전환). 비회원은 proxy가 로그인 후 이 화면으로 돌려보낸다 */
export default function CreatorApplyPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <CreatorSwitchView />
    </Suspense>
  );
}
