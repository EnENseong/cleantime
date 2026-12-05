import { describe, expect, it } from 'vitest';
import { OG_DEFAULT, OG_LANDING, SITE_URL, shareMetadata, siteOrigin } from './site';

describe('외부 노출 기준 주소(12-G-2)', () => {
  it('운영·로컬은 운영 도메인을 기준으로 한다', () => {
    expect(siteOrigin({})).toBe(SITE_URL);
    expect(siteOrigin({ VERCEL_ENV: 'production', VERCEL_URL: 'cleantime-abc.vercel.app' })).toBe(SITE_URL);
  });

  it('Vercel 미리보기는 그 배포 주소를 쓴다(병합 전에도 이미지가 열리게)', () => {
    expect(siteOrigin({ VERCEL_ENV: 'preview', VERCEL_URL: 'cleantime-git-x.vercel.app' })).toBe('https://cleantime-git-x.vercel.app');
    expect(siteOrigin({ VERCEL_ENV: 'preview' })).toBe(SITE_URL);
  });
});

describe('공유 메타데이터 묶음', () => {
  it('canonical·og:url은 쿼리 없는 경로, 카드 이미지는 1200×630', () => {
    const meta = shareMetadata({ title: 'T', description: 'D', path: '/packs' });
    expect(meta.alternates?.canonical).toBe('/packs');
    expect(meta.openGraph).toMatchObject({ url: '/packs', siteName: '청소때', locale: 'ko_KR', images: [OG_DEFAULT] });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: 'T' });
    expect([OG_DEFAULT, OG_LANDING].every((i) => i.width === 1200 && i.height === 630)).toBe(true);
  });

  it('첫 화면은 랜딩 이미지를 지정할 수 있다', () => {
    const meta = shareMetadata({ title: 'T', description: 'D', path: '/', image: OG_LANDING });
    expect(meta.openGraph?.images).toEqual([OG_LANDING]);
  });
});
