'use client';

import { useState } from 'react';
import { EXAMPLE_CASES, exampleId, exampleLogs, exampleMoves, exampleToday, type ExampleCase } from '@/lib/member/agenda-examples';
import type { MoveServer } from '@/lib/member/move';
import { AgendaView } from '../member/AgendaView';
import type { LogResult } from '../member/useCompletions';

/** 바꾼 날짜는 새로고침할 때까지 이 탭에 남는다(화면을 다녀와도 같은 값) */
const moves: Partial<Record<ExampleCase, MoveServer>> = {};

/** 예시 일정을 실제 화면(AgendaView)에 넣는다. 서버도 DB도 부르지 않고, 실제 U05가 없으므로 공개 팩 상세로 연다 */
export function AgendaExample({ current }: { current: ExampleCase }) {
  const logs = () => exampleLogs(current).map((log) => ({ ...log, scheduleId: exampleId(current, log.scheduleId) }));
  const read = async (): Promise<LogResult> => ({ ok: true, data: { logs: logs(), from: null } });
  const [first] = useState(() => (current === 'logsError' ? Promise.resolve<LogResult>({ ok: false }) : read()));
  const [server] = useState(() => (moves[current] ??= exampleMoves(current)));
  const cards = (EXAMPLE_CASES[current].cards ?? []).map((c) => ({ ...c, id: exampleId(current, c.id), areaNames: [...c.areaNames], href: `/packs/${c.routineId}` }));
  return <AgendaView owner={`example:${current}`} cards={cards} today={exampleToday(current)} completions={first} readCompletions={read} moves={server} />;
}
