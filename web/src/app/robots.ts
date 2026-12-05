import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * 12-G-2: 회원·제작자·운영자 화면과 인증·검증 경로는 수집하지 않는다(로그인하지 않은 수집기는 어차피 로그인 화면으로 간다).
 * /demo·/login은 막지 않고 각 화면의 noindex로 뺀다 — 막으면 수집기가 noindex를 읽지 못해 이미 알려진 주소가 남는다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/schedule', '/account', '/studio', '/admin', '/auth/', '/dev-fixtures', '/packs/*/apply'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
