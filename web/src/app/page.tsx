import type { Metadata } from 'next';
import { Landing } from '@/components/landing/Landing';
import { OG_LANDING, SHARE_DESCRIPTION, SHARE_TITLE, shareMetadata } from '@/lib/site';

// 12-G-2: 공유 제목은 한 줄에 끝나는 서비스 문구, 이미지는 랜딩의 욕실 장면(A안). 고른 부위(?areas=)는 canonical에서 뺀다
export const metadata: Metadata = {
  title: { absolute: SHARE_TITLE },
  description: SHARE_DESCRIPTION,
  ...shareMetadata({ title: SHARE_TITLE, description: SHARE_DESCRIPTION, path: '/', image: OG_LANDING }),
};

// 비회원 첫 화면(U00). 회원의 `/`는 proxy가 내 일정(/schedule)으로 보낸다
export default function HomePage() {
  return <Landing />;
}
