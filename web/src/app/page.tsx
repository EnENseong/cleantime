import type { Metadata } from 'next';
import { Landing } from '@/components/landing/Landing';

export const metadata: Metadata = {
  title: { absolute: '청소때 · 세면대는 닦았는데, 기둥 뒤는요?' },
  description: '자주 잊는 곳을 고르면 준비물과 청소 방법, 다음 청소일까지 챙겨 드려요.',
};

// 비회원 첫 화면(U00). 회원의 `/`는 proxy가 내 일정(/schedule)으로 보낸다
export default function HomePage() {
  return <Landing />;
}
