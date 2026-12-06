import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { StudioHome } from '@/components/studio/StudioHome';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내가 만든 청소법', robots: NO_INDEX };

/** C01 내가 만든 청소법 (제작자, 12-J 제작 공간). ?welcome=1은 방금 제작자로 전환했을 때 한 번. 세션·역할은 요청 시점 값이라 경계 안에서 확인한다 */
export default function StudioPage({ searchParams }: PageProps<'/studio'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then((sp) => (
        <StudioHome welcome={sp.welcome === '1'} />
      ))}
    </Suspense>
  );
}
