import { connection } from 'next/server';
import { Suspense } from 'react';
import { AgendaView } from '@/components/member/AgendaView';
import agenda from '@/components/member/agenda.module.css';
import ui from '@/components/ui.module.css';
import { fixtureMove, fixtureMoveLogs, fixtureReadDue } from '@/fixtures/move/actions';
import { moveWorld } from '@/fixtures/move/world';
import { getPackNames, resolveCatalogSource } from '@/lib/catalog/catalog';
import { todayInSeoul } from '@/lib/date';
import { agendaDateLine } from '@/lib/member/agenda';

/** 11-2G 로컬 대체 처리기: 실제 U01 화면, 날짜는 검증 서버 메모리에만 저장(원격 쓰기 0). 시나리오는 /dev-fixtures/move/log */
export default function MoveFixture() {
  return (
    <main className={ui.main}>
      <Suspense>
        <Agenda />
      </Suspense>
    </main>
  );
}

async function Agenda() {
  await connection();
  const { rows } = moveWorld();
  const today = todayInSeoul();
  const names = await getPackNames(rows.map((r) => r.routineId), resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
  if (!names.ok) return <p>시드 팩을 읽지 못했어요.</p>;
  const cards = rows.map((r) => {
    const pack = names.data.get(r.routineId);
    return {
      id: r.id,
      href: `/dev-fixtures/move/${r.id}`,
      title: pack?.title ?? r.id,
      areaNames: pack?.areas.filter((a) => r.areaIds.includes(a.id)).map((a) => a.name) ?? [],
      nextDueDate: r.dueDate,
      cycleDays: r.cycleDays,
      lastDoneDate: r.lastDoneDate,
      roundNo: r.roundNo,
      dueVersion: r.version,
    };
  });
  return (
    <>
      <p className={agenda.dateLine}>{agendaDateLine(today)} · 로컬 검증용(저장되지 않음)</p>
      <h1 className={ui.h1}>내 청소 일정</h1>
      <AgendaView
        owner="fixture:move"
        cards={cards}
        today={today}
        completions={fixtureMoveLogs()}
        readCompletions={fixtureMoveLogs}
        moves={{ move: fixtureMove, read: fixtureReadDue }}
      />
    </>
  );
}
