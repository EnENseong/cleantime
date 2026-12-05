import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { readCompletionsAction } from '@/app/schedule/actions';
import { moveDueAction, readDueAction } from '@/app/schedule/move-actions';
import { todayInSeoul } from '@/lib/date';
import { agendaDateLine } from '@/lib/member/agenda';
import { monthDay, pointsText } from '@/lib/member/apply';
import { getMyBalance, getMyPurchase, listPurchaseLinks } from '@/lib/member/purchases';
import { loadScheduleCards, type ScheduleCard } from '@/lib/member/cards';
import { listMyCompletions } from '@/lib/member/schedules';
import { getSessionUser } from '@/lib/supabase/server';
import { RestoreNotice } from '../catalog/RestoreNotice';
import ui from '../ui.module.css';
import agenda from './agenda.module.css';
import { AgendaEmpty, AgendaError } from './AgendaMessages';
import type { AgendaCard } from './AgendaRows';
import { AgendaView } from './AgendaView';
import { DayWatch } from './DayWatch';

/**
 * 회원의 U01 내 일정 (6회차: 실제 저장 데이터, 한국 날짜 기준. 11-2B: 대표 일정 + 날짜별 예정표 배치).
 * 3회차 예시 일정은 /demo/schedule, 11-2B 배치 예시(고정 날짜)는 /demo/agenda에서만 보인다.
 */
interface Props {
  from: string;
  added?: string;
  bought?: boolean;
  /** 11회차 묶음: 방금 구매(bought)·무료 재적용(reapplied)한 묶음 팩 ID */
  bundle?: string;
  bundleDone?: 'bought' | 'reapplied';
}

export async function MemberSchedule({ from, added, bought = false, bundle, bundleDone }: Props) {
  const user = await getSessionUser();
  if (!user) redirect(loginHref(from));
  const today = todayInSeoul();
  // 완료 기록은 일정과 동시에 시작하되 기다리지 않는다(느리거나 실패해도 일정은 바로 보인다)
  const completions = listMyCompletions().catch(() => ({ ok: false }) as const);
  const result = await loadScheduleCards();

  if (!result.ok) {
    return (
      <main className={ui.main}>
        <p className={agenda.dateLine}>{agendaDateLine(today)} · 한국 날짜 기준</p>
        <h1 className={ui.h1}>내 청소 일정</h1>
        <AgendaError retryHref="/schedule" />
      </main>
    );
  }

  const cards = result.data;
  const justAdded = added ? cards.find((c) => c.id === added) : undefined;
  // 10회차: 구매로 추가했으면 사용한 포인트와 남은 잔액을 함께 한 번 알린다(저장된 구매·지갑을 다시 읽어 표시)
  const [purchase, balance] = justAdded && bought ? await Promise.all([getMyPurchase(justAdded.routineId), getMyBalance()]) : [null, null];
  const paidNote =
    purchase?.ok && purchase.data && balance?.ok ? ` · ${pointsText(purchase.data.pricePoints)} 사용, 남은 ${pointsText(balance.data)}` : '';
  const bundleNote = bundle && bundleDone ? await bundleNotice(bundle, bundleDone) : null;

  return (
    <main className={ui.main}>
      <p className={agenda.dateLine}>{agendaDateLine(today)} · 한국 날짜 기준</p>
      <h1 className={ui.h1}>내 청소 일정</h1>
      {justAdded && (
        <RestoreNotice
          message={`${paidNote ? '구매하고 ' : ''}내 일정에 추가했어요 · ${justAdded.title} · ${monthDay(justAdded.nextDueDate)}${paidNote}`}
          cleanHref="/schedule"
        />
      )}
      {bundleNote && <RestoreNotice message={bundleNote} cleanHref="/schedule" action={{ href: `/packs/${bundle}`, label: '구매한 팩 보기' }} />}
      {/* 11-2F-1: 대표 일정 + 달력 + 목록(실제 한국 날짜 기준, 예시 날짜는 /demo/agenda에만). 회원이 바뀌면 새로 만든다 */}
      {cards.length === 0 ? (
        <AgendaEmpty />
      ) : (
        <AgendaView
          key={user.id}
          owner={user.id}
          cards={cards.map(toAgendaCard)}
          today={today}
          completions={completions}
          readCompletions={readCompletionsAction}
          arrived={Boolean(justAdded || bundleNote)}
          moves={{ move: moveDueAction, read: readDueAction }}
        />
      )}
      <DayWatch rendered={today} />
    </main>
  );
}

/** 화면에 쓰는 값만 보낸다 */
function toAgendaCard({ id, title, areaNames, nextDueDate, cycleDays, lastDoneDate, createdAt, roundNo, dueVersion }: ScheduleCard): AgendaCard {
  return { id, href: `/schedule/${id}`, title, areaNames, nextDueDate, cycleDays, lastDoneDate, createdAt, roundNo, dueVersion };
}

/**
 * 11회차 묶음 결과 안내: 주소의 숫자를 믿지 않고 저장된 구매·연결·잔액을 다시 읽어 만든다.
 * 구매: ‘구매하고 일정 2개를 추가했어요 · 기존 1개 유지 · 2,500P 사용, 남은 2,000P’
 * 재적용: ‘무료로 다시 적용했어요 · 일정 1개 추가 · 0P’
 */
async function bundleNotice(packId: string, done: 'bought' | 'reapplied'): Promise<string | null> {
  const purchase = await getMyPurchase(packId);
  if (!purchase.ok || !purchase.data) return null;
  const p = purchase.data;
  const [links, balance] = await Promise.all([listPurchaseLinks(p.id), getMyBalance()]);
  if (!links.ok || !balance.ok) return null;
  if (done === 'reapplied') {
    const n = links.data.filter((l) => l.link === 'reapplied' && l.device === p.device).length;
    return `무료로 다시 적용했어요 · 일정 ${n}개 추가 · 0P, 남은 ${pointsText(balance.data)}`;
  }
  const addedN = links.data.filter((l) => l.link === 'added').length;
  const keptN = links.data.filter((l) => l.link === 'kept').length;
  return `구매하고 일정 ${addedN}개를 추가했어요${keptN > 0 ? ` · 기존 ${keptN}개 유지` : ''} · ${pointsText(p.pricePoints)} 사용, 남은 ${pointsText(balance.data)}`;
}
