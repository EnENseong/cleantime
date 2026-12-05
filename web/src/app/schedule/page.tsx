import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import { Suspense } from 'react';
import { MemberSchedule } from '@/components/member/MemberSchedule';
import ui from '@/components/ui.module.css';

export const metadata: Metadata = { title: '내 일정', robots: NO_INDEX };

export default function MemberSchedulePage({ searchParams }: PageProps<'/schedule'>) {
  return (
    <Suspense fallback={<main className={ui.main} aria-busy="true" />}>
      {searchParams.then((sp) => (
        <MemberSchedule
          from="/schedule"
          added={typeof sp.added === 'string' ? sp.added : undefined}
          bought={sp.bought === '1'}
          bundle={typeof sp.bundle === 'string' ? sp.bundle : undefined}
          bundleDone={sp.done === 'bought' || sp.done === 'reapplied' ? sp.done : undefined}
        />
      ))}
    </Suspense>
  );
}
