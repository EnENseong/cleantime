import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { PackEditView } from '@/components/studio/PackEditView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '팩 작성', robots: NO_INDEX };

/** C02 팩 작성·수정. ?id=가 있으면 그 초안을 이어서 연다 */
export default function PackEditPage({ searchParams }: PageProps<'/studio/packs/edit'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then(({ id }) => (
        <PackEditView id={typeof id === 'string' ? id : undefined} />
      ))}
    </Suspense>
  );
}
