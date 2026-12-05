import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 11-2C-2A: 로컬 대체 처리기(결제·저장 검증용) 경로는 CHECKOUT_FIXTURES=1 빌드에만 생긴다(평소 빌드·배포에는 없음)
  pageExtensions: ['tsx', 'ts', ...(process.env.CHECKOUT_FIXTURES === '1' ? ['fixture.tsx', 'fixture.ts'] : [])],
  cacheComponents: true,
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
