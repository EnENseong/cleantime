import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PackDetailView } from '@/components/catalog/PackDetailView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '팩 상세' };

// U03 공개 팩 상세: params·searchParams는 Suspense 안에서 푼다 (cacheComponents)
export default function PackPage({ params, searchParams }: PageProps<'/packs/[id]'>) {
  return (
    <Suspense fallback={<DetailFallback />}>
      {Promise.all([params, searchParams]).then(([p, sp]) => (
        <PackDetailView id={p.id} areasParam={sp.areas} restoredParam={sp.restored} deviceParam={sp.device} />
      ))}
    </Suspense>
  );
}

function DetailFallback() {
  return (
    <main className={ui.main} aria-busy="true">
      <Link href="/packs" className={ui.back}>
        ← 전시관
      </Link>
      <p className={ui.date}>팩을 불러오는 중이에요.</p>
    </main>
  );
}
