import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE_STRING } from "next/dist/shared/lib/router/utils/is-bot";

const nextConfig: NextConfig = {
  // 11-2C-2A: 로컬 대체 처리기(결제·저장 검증용) 경로는 CHECKOUT_FIXTURES=1 빌드에만 생긴다(평소 빌드·배포에는 없음)
  pageExtensions: ['tsx', 'ts', ...(process.env.CHECKOUT_FIXTURES === '1' ? ['fixture.tsx', 'fixture.ts'] : [])],
  cacheComponents: true,
  // 12-H: 첫 화면 스크롤 진단(/?diag=1)을 넣을 빌드. 개발·검토 빌드(NEXT_PUBLIC_REVIEW_TOOLS=1)·Vercel 미리보기만 '1'.
  // 값이 늘 정해져 있어 운영 빌드에서는 진단 코드가 번들에서 빠진다
  env: {
    LANDING_SCROLL_DIAG:
      process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_REVIEW_TOOLS === '1' || process.env.VERCEL_ENV === 'preview' ? '1' : '0',
  },
  // 12-G-2: 스트리밍 metadata(팩 상세의 generateMetadata)를 <head>에 먼저 담아 줄 수집기.
  // Next 기본 목록(facebookexternalhit·Twitterbot·Slackbot·Yeti 등)은 그대로 두고 카카오톡 수집기만 더한다.
  // 이 목록에 맞는 요청만 metadata를 기다리므로 일반 방문자의 응답 속도는 그대로다
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE_STRING}|kakaotalk-scrap`, 'i'),
  partialPrefetching: true,
  // 개발 모드(next dev)에서만 서버의 fetch(Supabase 요청 포함)를 전체 주소로 터미널에 찍는다.
  // 프로덕션(next start)·배포에는 적용되지 않는다.
  logging: {
    fetches: { fullUrl: true },
  },
  // 5회차: `/`의 고정 리디렉션 대신 src/proxy.ts가 세션에 따라 내 일정·전시관으로 보낸다
  // 8회차: 팩 대표 이미지(최대 2MB)를 서버 액션으로 받는다. multipart 머리말 여유를 더해 3MB
  experimental: {
    serverActions: { bodySizeLimit: '3mb' },
  },
};

export default nextConfig;
