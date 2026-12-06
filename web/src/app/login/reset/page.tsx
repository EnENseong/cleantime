import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { ResetView } from '@/components/auth/ResetView';
import { parseRecoveryCookie, RECOVERY_COOKIE } from '@/lib/auth/recovery';
import { safeNextPath } from '@/lib/auth/redirect';
import { NO_INDEX } from '@/lib/site';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '비밀번호 재설정', robots: NO_INDEX };

/** 12-L 비밀번호 재설정. 인증을 마친 뒤 새로 고침했다면(복구 쿠키가 남아 있으면) 새 비밀번호 단계부터 */
export default function ResetPage({ searchParams }: PageProps<'/login/reset'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {Promise.all([searchParams, cookies()]).then(([sp, store]) => {
        const raw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
        const verified = parseRecoveryCookie(store.get(RECOVERY_COOKIE)?.value);
        return <ResetView next={safeNextPath(raw)} verifiedEmail={verified?.e ?? null} />;
      })}
    </Suspense>
  );
}
