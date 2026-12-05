import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';
import { listPacks } from '@/lib/catalog/catalog';
import { SITE_URL } from '@/lib/site';

/** 12-G-2: 공개 화면과 승인된 팩만(공개 키로 읽은 목록). 한 시간마다 새로 만든다 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  cacheLife('hours');
  const result = await listPacks();
  const packs = result.ok ? result.data : [];
  return [
    { url: SITE_URL, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/packs`, changeFrequency: 'daily', priority: 0.8 },
    ...packs.map((p) => ({ url: `${SITE_URL}/packs/${p.id}`, changeFrequency: 'weekly' as const, priority: 0.6 })),
    { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
