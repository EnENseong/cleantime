import type { Metadata } from 'next';

/**
 * 12-G-2 외부 노출(공유·검색) 공통 값. 탭 제목·카카오 공유·검색 결과가 같은 문구를 쓴다.
 * 메타데이터에는 누구에게나 공개된 값만 넣는다(회원 일정·유료 본문·사용자가 고른 부위는 넣지 않는다).
 */
export const SITE_URL = 'https://cheongsottae.vercel.app';
export const SITE_NAME = '청소때';
export const SHARE_TITLE = '청소때 | 잊기 쉬운 청소를 제때';
export const SHARE_DESCRIPTION = '청소할 곳을 고르면 준비물·방법·다음 청소일까지 챙겨 드려요.';
/** 탭·검색 제목 틀: ‘전시관 | 청소때’ */
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`;

export interface ShareImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

// 카카오는 썸네일을 이미지 주소로 캐시한다: 그림을 바꾸면 파일 이름도 바꾼다(예: og-default-2.png)
export const OG_DEFAULT: ShareImage = {
  url: '/og/og-default.png',
  width: 1200,
  height: 630,
  alt: '노란 바탕의 먼지 캐릭터와 ‘잊기 쉬운 청소를 제때’ 문구',
};
export const OG_LANDING: ShareImage = {
  url: '/og/og-landing.png',
  width: 1200,
  height: 630,
  alt: '세면대 기둥 뒤에 먼지가 모인 욕실 그림과 ‘세면대는 닦았는데, 기둥 뒤는요?’ 문구',
};

type Env = Record<string, string | undefined>;

/**
 * 공유 이미지·canonical의 기준 주소. 운영과 로컬 검증은 운영 도메인,
 * Vercel 미리보기는 그 배포 주소(병합 전에도 이미지가 열리게).
 */
export function siteOrigin(env: Env = process.env): string {
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return SITE_URL;
}

interface ShareInput {
  /** 공유 카드 제목(사이트 이름 포함한 완성 문구) */
  title: string;
  description: string;
  /** 쿼리 없는 경로. canonical·og:url이 된다 */
  path: string;
  image?: ShareImage;
}

/** 공유 카드(Open Graph·Twitter). og:url·canonical은 넣지 않는다 — 루트 레이아웃의 기본값으로도 쓴다 */
export function shareCard(title: string, description: string, image: ShareImage = OG_DEFAULT): Pick<Metadata, 'openGraph' | 'twitter'> {
  return {
    openGraph: { type: 'website', locale: 'ko_KR', siteName: SITE_NAME, title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: image.url, alt: image.alt }] },
  };
}

/**
 * 한 페이지의 canonical·og:url·공유 카드. 메타데이터는 최상위 키 단위로 덮어쓰므로
 * openGraph를 바꾸는 페이지는 이 함수로 전체를 만든다(일부만 쓰면 사이트 이름·이미지가 빠진다).
 */
export function shareMetadata({ title, description, path, image }: ShareInput): Metadata {
  const card = shareCard(title, description, image);
  return { alternates: { canonical: path }, ...card, openGraph: { ...card.openGraph, url: path } };
}

/** 검색에 내보이지 않을 화면(회원·제작자·운영자·로그인·시연). 링크는 따라가도 된다 */
export const NO_INDEX: Metadata['robots'] = { index: false, follow: true };
