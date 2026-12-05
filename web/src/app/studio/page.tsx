import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { StudioHome } from '@/components/studio/StudioHome';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내 팩', robots: NO_INDEX };

/** C01 내 팩 (제작자). 세션·역할은 요청 시점 값이라 경계 안에서 확인한다 */
export default function StudioPage() {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      <StudioHome />
    </Suspense>
  );
}
