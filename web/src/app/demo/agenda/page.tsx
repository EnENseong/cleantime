import type { Metadata } from 'next';
import { NO_INDEX } from '@/lib/site';
import Link from 'next/link';
import { Suspense } from 'react';
import { AgendaExample } from '@/components/demo/AgendaExample';
import { AgendaEmpty, AgendaError } from '@/components/member/AgendaMessages';
import agenda from '@/components/member/agenda.module.css';
import ui from '@/components/ui.module.css';
import { agendaDateLine } from '@/lib/member/agenda';
import { EXAMPLE_CASES, exampleToday, parseExampleCase, type ExampleCase } from '@/lib/member/agenda-examples';

export const metadata: Metadata = { title: '내 일정 배치 예시 (검토용)', robots: NO_INDEX };

/**
 * 11-2B 검토용: 실제 회원 화면과 같은 배치(AgendaView)를 고정 날짜 예시 데이터로 보여 준다.
 * 실제 회원 데이터와 섞지 않으려고 별도 공개 경로에 두고, 행은 공개 팩 상세로 연다.
 */
export default function AgendaExamplePage({ searchParams }: PageProps<'/demo/agenda'>) {
  return (
    <main className={ui.main}>
      <Suspense fallback={<p className={agenda.dateLine}>예시를 불러오는 중이에요.</p>}>
        {searchParams.then((sp) => (
          <Example current={parseExampleCase(sp.case)} />
        ))}
      </Suspense>
    </main>
  );
}

function Example({ current }: { current: ExampleCase }) {
  const { cards } = EXAMPLE_CASES[current];
  return (
    <>
      <nav aria-label="예시 상황" className={ui.dashedBox}>
        <b>검토용 예시 · 고정 날짜 2026년 {agendaDateLine(exampleToday(current))}</b> — 실제 회원 일정이 아니에요.{' '}
        {(Object.keys(EXAMPLE_CASES) as ExampleCase[]).map((k) => (
          <Link key={k} href={`/demo/agenda?case=${k}`} aria-current={k === current ? 'page' : undefined} style={{ marginRight: 12, fontWeight: k === current ? 700 : 400 }}>
            {EXAMPLE_CASES[k].label}
          </Link>
        ))}
      </nav>
      <p className={agenda.dateLine}>{agendaDateLine(exampleToday(current))} · 예시 기준일</p>
      <h1 className={ui.h1}>내 청소 일정</h1>
      {cards === null ? (
        <AgendaError retryHref={`/demo/agenda?case=${current}`} />
      ) : cards.length === 0 ? (
        <AgendaEmpty />
      ) : (
        <AgendaExample key={current} current={current} />
      )}
    </>
  );
}
