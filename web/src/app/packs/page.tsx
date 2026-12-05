import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PackList } from '@/components/catalog/PackList';
import shelf from '@/components/catalog/shelf.module.css';
import ui from '@/components/ui.module.css';
import { parseCategory, parseTheme } from '@/lib/catalog/labels';
import { shareMetadata } from '@/lib/site';

const CATALOG_DESCRIPTION = '닦을 곳(화장실 구석·세탁기·침구·주방 배수구)을 고르고 무료·유료, 주기를 비교해요.';

// 장소·테마 필터(?category=·?theme=)는 같은 목록이라 canonical은 /packs 하나
export const metadata: Metadata = {
  title: '청소 팩 전시관',
  description: CATALOG_DESCRIPTION,
  ...shareMetadata({ title: '청소 팩 전시관 | 청소때', description: CATALOG_DESCRIPTION, path: '/packs' }),
};

// U02 전시관(11-2A 구현 2: 장소 탐색). 머리는 정적 틀, 장소·목록은 요청 시점 데이터로 채운다
export default function PacksPage({ searchParams }: PageProps<'/packs'>) {
  return (
    <main className={ui.main}>
      <header className={shelf.head}>
        <p className={shelf.headEyebrow}>청소때 · 전시관</p>
        <h1 className={shelf.headTitle}>청소 팩 전시관</h1>
        <p className={shelf.headLead}>닦을 곳을 고르면 그곳의 팩만 남겨요. 무료 팩은 로그인 없이 다 볼 수 있어요.</p>
      </header>
      <Suspense fallback={<ListFallback />}>
        {searchParams.then((sp) => (
          <PackList filter={{ category: parseCategory(sp.category), theme: parseTheme(sp.theme) }} />
        ))}
      </Suspense>
    </main>
  );
}

function ListFallback() {
  return (
    <section aria-busy="true" aria-label="팩 목록 불러오는 중">
      <p className={shelf.count}>팩 목록을 불러오는 중이에요.</p>
      <div className={shelf.skeletonRow} />
      <div className={shelf.skeletonRow} />
      <div className={shelf.skeletonRow} />
    </section>
  );
}
