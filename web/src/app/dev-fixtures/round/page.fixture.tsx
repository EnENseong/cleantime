import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { StepPanel, SupplyPanel } from '@/components/catalog/PackGuide';
import { MemberCompletionView } from '@/components/member/MemberCompletionView';
import { MemberRoundView } from '@/components/member/MemberRoundView';
import ui from '@/components/ui.module.css';
import { fixtureCheckStep, fixtureComplete, fixtureReadChecks } from '@/fixtures/round/actions';
import { roundWorld } from '@/fixtures/round/world';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { previewSelection } from '@/lib/catalog/selection';
import { addDays, todayInSeoul } from '@/lib/date';

type Query = Promise<{ other?: string }>;

/**
 * 11-2E-3A 로컬 대체 처리기 화면: 실제 U05 컴포넌트를 시드 팩으로 그리고 체크·완료는 메모리에만 저장한다(원격 쓰기 0).
 * 시나리오(지연·실패·응답 유실)는 /dev-fixtures/round/log 로 지정한다.
 */
export default function RoundFixture({ searchParams }: { searchParams: Query }) {
  return (
    <main className={ui.main}>
      <Suspense>
        <Round query={searchParams} />
      </Suspense>
    </main>
  );
}

async function Round({ query }: { query: Query }) {
  await connection();
  // ?other=1: 오늘 이미 완료한 다른 일정의 결과(완료 표시가 옮겨 가지 않는지 확인)
  const other = (await query).other !== undefined;
  const { roundNo, checks, completedRounds } = roundWorld();
  const today = todayInSeoul();
  const result = await getPack('bathroom-corners', resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
  if (!result.ok || !result.data || result.data.access !== 'full') return <p>시드 팩을 읽지 못했어요.</p>;
  const pack = result.data;
  const preview = previewSelection(pack, ['sink-pedestal', 'faucet', 'toilet-back']);

  if (other || completedRounds.length > 0) {
    return (
      <MemberCompletionView
        card={{ id: other ? 'other' : 'fixture', title: pack.title, cycleDays: 14, nextDueDate: addDays(today, 14), lastDoneDate: today }}
        plannedNext={addDays(today, 14)}
        roundNo={other ? 1 : (completedRounds.at(-1) ?? 0)}
        band={`고른 곳 ${preview.areas.length}곳 · ${preview.areas.map((a) => a.name).join(', ')}`}
        log={{ dueDate: today, doneDate: today }}
        timing={{ kind: 'onTime', days: 0 }}
        logs={[{ dueDate: today, doneDate: today }]}
        today={today}
        homeHref="/dev-fixtures/checkout"
        guide={<StepPanel groups={preview.stepGroups} source={pack.source ?? ''} />}
      />
    );
  }
  return (
    <>
      <Link href="/dev-fixtures/checkout" className={ui.back}>
        ← 다른 화면
      </Link>
      <h1 className={ui.h1}>{pack.title}</h1>
      <MemberRoundView
        key={roundNo}
        scheduleId="fixture"
        roundNo={roundNo}
        groups={preview.stepGroups}
        initialChecked={checks}
        source={pack.source ?? ''}
        supplies={<SupplyPanel supplies={preview.supplies} title="① 필요한 준비물" />}
        history={null}
        checkAction={fixtureCheckStep}
        readAction={fixtureReadChecks}
        completeAction={fixtureComplete}
      />
    </>
  );
}
