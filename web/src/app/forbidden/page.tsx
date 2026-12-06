import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import Link from 'next/link';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '접근 권한 없음', robots: NO_INDEX };

/**
 * A03 접근 권한: 로그인했지만 역할이 맞지 않을 때(일반 회원이 제작 공간 /studio, 운영자가 아닌 계정이 심사 /admin).
 * 거부한 자원의 내용은 보여 주지 않는다. 서버(DB 함수·RLS)도 같은 권한을 확인한다.
 */
export default function ForbiddenPage() {
  return (
    <main className={ui.main}>
      <h1 className={ui.h1}>이 화면을 열 권한이 없어요</h1>
      <div className={ui.dashedBox}>
        <p>‘내가 만든 청소법’은 제작자 계정만, 심사 화면은 운영자 계정만 열 수 있어요. 제작자가 되려면 내 계정의 ‘내 청소법 공유하기’에서 약관에 동의하면 바로 시작할 수 있어요.</p>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s3)', marginTop: 'var(--s3)' }}>
          <Link href="/packs" className={ui.button}>
            전시관으로
          </Link>
          <Link href="/account/creator">내 청소법 공유하기</Link>
        </p>
      </div>
    </main>
  );
}
