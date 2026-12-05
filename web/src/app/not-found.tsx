import type { Metadata } from 'next';
import { NotFoundPanel } from '@/components/notfound/NotFoundPanel';
import { CATALOG_HOME, PUBLIC_HOME } from '@/lib/routes';

export const metadata: Metadata = { title: '페이지를 찾을 수 없어요' };

/** 12-G-2 공통 404(Next 기본 영어 화면 대신). Next가 noindex를 자동으로 넣는다 */
export default function NotFound() {
  return (
    <NotFoundPanel
      title="앗, 여긴 너무 깨끗하네요"
      body="찾으시는 페이지가 없거나 주소가 바뀌었어요."
      primary={{ href: PUBLIC_HOME, label: '홈으로 돌아가기' }}
      secondary={{ href: CATALOG_HOME, label: '청소 팩 둘러보기' }}
    />
  );
}
