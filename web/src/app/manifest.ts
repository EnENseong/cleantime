import type { MetadataRoute } from 'next';
import { SHARE_DESCRIPTION, SITE_NAME } from '@/lib/site';

/**
 * 12-G-2 홈 화면 바로가기. display는 browser(기본 브라우저에서 열림)로 둔다 —
 * 독립 실행형은 iOS에서 쿠키가 분리되어 Google 로그인 왕복 뒤 세션이 돌아오지 않을 수 있다.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SHARE_DESCRIPTION,
    lang: 'ko',
    start_url: '/',
    display: 'browser',
    background_color: '#EDECE6',
    theme_color: '#141614',
    icons: [
      { src: '/icon.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
