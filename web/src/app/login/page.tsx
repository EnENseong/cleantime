import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { LoginView } from '@/components/auth/LoginView';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '로그인', robots: NO_INDEX };

// A01: 복귀 주소(next)·모드는 요청 시점 값이라 Suspense 안에서 푼다
export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then((sp) => (
        <LoginView next={sp.next} mode={sp.mode} error={sp.error} notice={sp.notice} />
      ))}
    </Suspense>
  );
}
