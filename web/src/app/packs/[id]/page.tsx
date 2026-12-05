import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PackDetailView } from '@/components/catalog/PackDetailView';
import ui from '@/components/ui.module.css';
import { getCachedPackShare } from '@/lib/catalog/pack-share';
import { packShareText } from '@/lib/catalog/share-meta';
import { NO_INDEX, SHARE_DESCRIPTION, shareMetadata } from '@/lib/site';

/**
 * 12-G-2: 팩 이름·공개 소개로 탭 제목과 공유 카드를 만든다(세션 없이 공개 값만, 1분 캐시).
 * 브라우저에는 본문 뒤에 스트리밍되고, 공유 수집기(htmlLimitedBots)에는 <head>에 먼저 담긴다.
 * 없는 팩은 여기서 notFound() → 수집기 요청은 HTTP 404(브라우저는 스트리밍이라 200 + noindex).
 * 조회 실패는 ‘없는 팩’으로 단정하지 않고 일반 문구 + 검색 제외로 둔다.
 */
export async function generateMetadata({ params }: PageProps<'/packs/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const pack = await getCachedPackShare(id).catch(() => undefined);
  if (pack === null) notFound();
  if (pack === undefined) return { title: '청소 팩', description: SHARE_DESCRIPTION, robots: NO_INDEX };
  const text = packShareText(pack);
  return {
    title: text.title,
    description: text.description,
    ...shareMetadata({ title: text.shareTitle, description: text.description, path: `/packs/${id}` }),
  };
}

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
