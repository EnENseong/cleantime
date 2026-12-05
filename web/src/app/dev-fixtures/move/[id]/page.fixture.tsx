import { connection } from 'next/server';
import { Suspense } from 'react';
import { MemberScheduleScreen } from '@/components/member/MemberScheduleScreen';
import { fixtureMove, fixtureMoveCheck, fixtureMoveComplete, fixtureMoveReadChecks, fixtureReadDue } from '@/fixtures/move/actions';
import { findRow } from '@/fixtures/move/world';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { todayInSeoul } from '@/lib/date';

/** 11-2G 로컬 대체 처리기: 실제 U05 화면(완료 전·완료 결과) */
export default function MoveDetailFixture({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const row = findRow((await params).id);
  if (!row) return <p>없는 일정이에요.</p>;
  const pack = await getPack(row.routineId, resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
  return (
    <MemberScheduleScreen
      schedule={{ ...row, nextDueDate: row.dueDate, dueVersion: row.version, createdAt: '' }}
      logs={row.logs}
      checkedSteps={row.checks}
      pack={pack.ok ? pack.data : null}
      today={todayInSeoul()}
      homeHref="/dev-fixtures/move"
      actions={{ checkAction: fixtureMoveCheck, readAction: fixtureMoveReadChecks, completeAction: fixtureMoveComplete }}
      moves={{ move: fixtureMove, read: fixtureReadDue }}
    />
  );
}
