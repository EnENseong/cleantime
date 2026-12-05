'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { diffDays, formatShort, type ISODate } from '@/lib/date';
import { agendaSummary, compareAgenda, dustCount, planAgenda, type Agenda, type FocusReason } from '@/lib/member/agenda';
import { daySummary, entriesByDay, forecastDates, fullDate, gridOf, shortTitle, type CompletionLog } from '@/lib/member/calendar';
import { withDue } from '@/lib/member/due-sync';
import type { MoveServer } from '@/lib/member/move';
import { AgendaRow, DoneRow, ForecastRow, MoreButton, type AgendaCard } from './AgendaRows';
import { CleaningCalendar } from './CleaningCalendar';
import { MoveToast } from './MoveToast';
import styles from './agenda.module.css';
import { flyToDate, keepFocus } from './move-motion';
import { useCalendarState } from './useCalendarState';
import { useCompletions, type LogResult, type LogStatus } from './useCompletions';
import { dueSync, useDue } from './useDue';

interface Props {
  /** 보기·선택을 이어 줄 주인(회원 ID 또는 예시 이름). 바뀌면 key로 화면도 새로 만든다 */
  owner: string;
  cards: readonly AgendaCard[];
  today: ISODate;
  /** 일정과 함께 시작했지만 기다리지 않는 완료 기록 */
  completions: Promise<LogResult>;
  readCompletions: (before: ISODate | null) => Promise<LogResult>;
  /** 방금 추가·구매하고 왔으면 그 결과가 가려지지 않게 날짜 선택을 푼다 */
  arrived?: boolean;
  /** 날짜 변경(11-2G). 없으면 버튼도 없다 */
  moves?: MoveServer;
}

const FLAG: Record<FocusReason, string> = {
  today: '오늘 할 청소',
  overdue: '가장 오래 밀린 청소',
  upcoming: '다음 청소',
};

interface Snapshot {
  tops: Map<HTMLElement, number>;
  rects: Map<string, DOMRect>;
  dates: Map<string, ISODate>;
  shown: string;
  focusId: string | undefined;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * U01 배치(11-2F-1B): 왼쪽은 지금 할 일(대표 · 고른 날 · 오늘·밀림), 오른쪽은 달력과 앞으로의 목록.
 * 주간과 월간을 바꿔도 달력 높이만 변한다. 좁은 화면은 대표 → 달력 → 고른 날 → 오늘·밀림 → 목록 한 줄.
 * 날짜를 골라도 목록은 그대로 두고, 앱이 페이지를 스스로 스크롤하지 않는다.
 */
export function AgendaView({ owner, cards: saved, today, completions, readCompletions, arrived = false, moves }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const dueState = useDue();
  const cards = useMemo(() => saved.map((c) => withDue(c, dueState)), [saved, dueState]);
  const [state, dispatch] = useCalendarState(owner, today);
  const { logs, status, retry } = useCompletions(completions, readCompletions, gridOf(state.month).from, today);
  const plan = useMemo(() => planAgenda(cards, today), [cards, today]);
  // 예상은 켰을 때 보이는 달의 날짜만 화면에서 계산한다(저장·요청 없음)
  const days = useMemo(
    () => entriesByDay([...cards].sort(compareAgenda), logs, today, state.forecast ? gridOf(state.month) : null),
    [cards, logs, today, state.forecast, state.month],
  );
  const picked = state.selected;
  const summary = picked ? daySummary(picked, days.get(picked) ?? []) : '';
  const { result, hidden } = useOutOfView(summary);

  // 추가·구매 직후 한 번만(숨겼다 다시 보여도 되풀이하지 않음)
  const cleared = useRef(!arrived);
  useEffect(() => {
    if (cleared.current) return;
    cleared.current = true;
    dispatch({ type: 'clear' });
  }, [dispatch]);

  // 바뀌기 직전의 자리를 기억해 두면, 바뀐 뒤 나머지가 새 자리로 미끄러진다. 화면은 스크롤하지 않는다
  const before = useRef<Snapshot | null>(null);
  const focusId = plan.focus?.item.id;

  function remember() {
    const all = (selector: string) => [...(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])];
    before.current = {
      tops: new Map(all('[data-below], [data-below] [data-row]').map((el) => [el, el.offsetTop])),
      // 고른 날에 따로 나와 있으면 사용자가 누른 그 줄
      rects: new Map(all('[data-item]').map((el) => [el.dataset.item!, el.getBoundingClientRect()])),
      dates: new Map(cards.map((c) => [c.id, c.nextDueDate])),
      shown: `${picked} ${state.forecast}`,
      focusId,
    };
  }
  // 날짜 변경은 안내(실행 취소)나 늦은 응답에서도 일어난다. React가 다시 그리기 전에 자리를 기억한다
  const onDueChange = useEffectEvent(remember);
  useEffect(() => dueSync.subscribe(() => onDueChange()), []);

  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || !root.current) return;
    const moved = cards.find((c) => (old.dates.get(c.id) ?? c.nextDueDate) !== c.nextDueDate);
    if (moved) keepFocus(moved.id);
    if (reducedMotion()) return;
    // 나머지가 미끄러지기 전에 도착할 자리를 잰다
    const from = moved && old.rects.get(moved.id);
    if (from) flyToDate(root.current, from, moved.id, shortTitle(moved.title), moved.nextDueDate);
    const timing = { duration: 160, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };
    const appear = [{ opacity: 0.2 }, { opacity: 1 }];
    if (old.shown !== `${picked} ${state.forecast}`) result.current?.animate(appear, timing);
    if (old.focusId !== focusId) root.current.querySelector('[data-focus]')?.animate(appear, timing);
    old.tops.forEach((top, el) => {
      const gap = top - el.offsetTop;
      if (gap && el.isConnected) el.animate([{ transform: `translateY(${gap}px)` }, { transform: 'none' }], timing);
    });
  });

  function pick(date: ISODate) {
    remember();
    dispatch({ type: 'pick', date });
  }

  function toggleForecast() {
    remember();
    dispatch({ type: 'forecast' });
  }

  function unpick(event: MouseEvent) {
    remember();
    dispatch({ type: 'clear' });
    // 버튼이 사라지므로 포커스는 고르던 날짜로. 마우스로 눌렀으면 화면을 옮기지 않는다
    root.current?.querySelector<HTMLElement>(`[data-date='${picked}']`)?.focus({ preventScroll: event.detail > 0 });
  }

  /** 안내의 날짜를 누르면: 달력에서 그날을 고르고 옮긴 줄로 */
  function showMoved(id: string, date: ISODate) {
    remember();
    flushSync(() => dispatch({ type: 'show', date }));
    jumpTo(id);
  }

  /** 사용자가 눌렀을 때만 그 자리로. mark: 여러 줄 가운데 어느 것인지 테두리로 알린다 */
  function bring(el: HTMLElement | null | undefined, mark: boolean) {
    el?.focus({ preventScroll: true, ...(mark && { focusVisible: true }) } as FocusOptions);
    el?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }
  const jumpTo = (id: string) => bring(root.current?.querySelector<HTMLElement>(`[data-card='${id}']`), true);

  const rest = [...plan.restToday, ...plan.restOverdue];
  const lateTarget = plan.restOverdue[0]?.id ?? (plan.focus?.reason === 'overdue' ? focusId : undefined);

  function jumpFor(id: string) {
    if (id === focusId) return { label: '대표 일정에서 보기', go: () => jumpTo(id) };
    return rest.some((c) => c.id === id) ? { label: '오늘·밀린 청소에서 보기', go: () => jumpTo(id) } : undefined;
  }

  return (
    <div ref={root}>
      {moves && <MoveToast server={moves} today={today} find={(id) => cards.find((c) => c.id === id)} onShow={showMoved} />}
      <p className={styles.summary}>
        <Summary text={agendaSummary(plan.counts)} late={plan.counts.overdue} onLate={lateTarget ? () => jumpTo(lateTarget) : undefined} />
      </p>
      <p className="sr-only" role="status">
        {summary}
      </p>
      <div className={styles.layout}>
        {plan.focus && <FocusCard card={plan.focus.item} reason={plan.focus.reason} today={today} moves={moves} />}
        <CleaningCalendar
          state={state}
          dispatch={dispatch}
          onPick={pick}
          days={days}
          today={today}
          logStatus={status}
          onRetry={retry}
          onForecast={toggleForecast}
          summary={picked && hidden ? { text: summary, go: () => bring(result.current, false) } : null}
        />
        <div className={styles.now}>
          {picked && (
            <section ref={result} tabIndex={-1} className={styles.result} aria-label="고른 날">
              <PickedDay date={picked} cards={cards} logs={logs} status={status} today={today} forecast={state.forecast} jumpFor={jumpFor} onClear={unpick} moves={moves} />
            </section>
          )}
          {rest.length > 0 && (
            <div data-below className={styles.restArea}>
              {plan.restToday.length > 0 && <RestGroup title={plan.focus?.reason === 'today' ? '오늘 더 할 청소' : '오늘 할 청소'} items={plan.restToday} today={today} moves={moves} />}
              {plan.restOverdue.length > 0 && <RestGroup title={plan.focus?.reason === 'overdue' ? '남은 밀린 청소' : '밀린 청소'} items={plan.restOverdue} today={today} moves={moves} />}
            </div>
          )}
        </div>
        <section data-below className={styles.listArea}>
          <Upcoming plan={plan} today={today} picked={picked} onPicked={() => bring(result.current, true)} moves={moves} />
        </section>
      </div>
    </div>
  );
}

/** 고른 날의 청소 이름이 마지막 것까지 보이는지. 기기 종류가 아니라 실제 높이·내용·스크롤로 정해진다 */
function useOutOfView(content: string) {
  const result = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const last = [...(result.current?.querySelectorAll('[data-line]') ?? [])].at(-1);
    if (!last) return;
    const watcher = new IntersectionObserver((entries) => setHidden(entries.at(-1)!.intersectionRatio < 0.95), { threshold: [0, 0.95] });
    watcher.observe(last);
    return () => watcher.disconnect();
  }, [content]);
  return { result, hidden };
}

/** 요약 한 줄. ‘밀린 청소 N건’을 누르면 남은 밀림(없으면 대표)으로 간다 */
function Summary({ text, late, onLate }: { text: string; late: number; onLate?: () => void }) {
  const part = `밀린 청소 ${late}건`;
  if (!onLate || !text.includes(part)) return text;
  const [head, tail] = text.split(part);
  return (
    <>
      {head}
      <button type="button" className={styles.lateJump} onClick={onLate}>
        {part}
      </button>
      {tail}
    </>
  );
}

/** 대표 카드: 카드 전체가 U05 링크 하나. 왜 먼저 나왔는지(오늘·N일 지남·N일 후)와 실제로 고른 부위를 함께 */
function FocusCard({ card, reason, today, moves }: { card: AgendaCard; reason: FocusReason; today: ISODate; moves?: MoveServer }) {
  const days = diffDays(today, card.nextDueDate);
  // ‘오늘 할 청소’에는 이미 오늘이 들어 있어 다시 쓰지 않는다
  const why = reason === 'today' ? null : reason === 'overdue' ? `${-days}일 지남` : `${days}일 후`;
  const doneToday = card.lastDoneDate === today;
  const dust = dustCount(reason, doneToday);
  return (
    <div className={styles.focusBox} data-focus data-item={card.id} data-more={Boolean(moves)}>
      <Link href={card.href} className={styles.focus} data-reason={reason} data-long={card.title.length > 16} data-card={card.id}>
        <span className={styles.flag}>
          {FLAG[reason]} {why && <b>{why}</b>}
        </span>
        <span className={styles.focusTitle}>{card.title}</span>
        {/* 좁은 화면은 한 줄: 대표가 바뀌어도 카드 높이와 아래 달력이 그대로다 */}
        <span className={styles.focusInfo} data-areas={card.areaNames.length > 0}>
          {card.areaNames.length > 0 && (
            <span className={styles.focusAreas}>
              <span className={styles.focusLabel}>고른 곳</span> {card.areaNames.join(', ')}
            </span>
          )}
          <span className={styles.focusMeta}>
            <span className={styles.focusMore}>예정일 </span>
            {formatShort(card.nextDueDate, today)}
            <span className={styles.focusMore}> · {card.cycleDays}일마다</span>
            {doneToday && <b className={styles.doneToday}> · 오늘 완료</b>}
          </span>
        </span>
        {/* 11-2C: 오늘 이미 끝낸 일정이 대표면, 다시 할 일처럼 보이지 않게 결과 보기로 */}
        <span className={styles.focusFoot}>
          <span className={styles.focusGo}>
            {doneToday ? '오늘 완료 결과 보기' : '준비물·방법 보기'} <span aria-hidden="true">→</span>
          </span>
          {/* 첫 화면의 먼지. 버튼 옆 남는 자리에만 서고, 좁으면 먼지가 잘린다(글과 버튼은 가리지 않는다) */}
          {dust > 0 && <span className={styles.dust} data-count={dust} aria-hidden="true" />}
        </span>
      </Link>
      {moves && <MoreButton card={card} today={today} server={moves} />}
    </div>
  );
}

interface RowsProps {
  items: readonly AgendaCard[];
  today: ISODate;
  picked?: ISODate | null;
  onPicked?: () => void;
  moves?: MoveServer;
}

function Rows({ items, today, picked, onPicked, moves }: RowsProps) {
  return (
    <ul className={styles.rows}>
      {items.map((c) => (
        // 고른 날로 따로 보여 주는 동안에도 줄은 그대로 둔다(목록이 들썩이지 않고, 상세 링크는 하나)
        <li key={c.id} data-row>
          <AgendaRow card={c} today={today} onPicked={c.nextDueDate === picked ? onPicked : undefined} moves={moves} />
        </li>
      ))}
    </ul>
  );
}

function RestGroup({ title, items, today, moves }: { title: string } & RowsProps) {
  return (
    <section>
      <h2 data-row className={styles.restTitle}>
        {title} <span>{items.length}건</span>
      </h2>
      <Rows items={items} today={today} moves={moves} />
    </section>
  );
}

/** 대표와 오늘·밀림을 뺀 모든 일정(먼 미래까지). 날짜를 골라도 줄지 않는다 */
function Upcoming({ plan, today, picked, onPicked, moves }: { plan: Agenda<AgendaCard> } & Omit<RowsProps, 'items'>) {
  const groups = [
    { title: `이번 주 · ${formatShort(plan.weekEnd, today)}까지`, items: plan.thisWeek },
    { title: '다음 주 이후', items: plan.later },
  ].filter((g) => g.items.length > 0);
  return (
    <>
      <h2 className={styles.restTitle}>
        다가오는 청소 <span>{plan.thisWeek.length + plan.later.length}건</span>
      </h2>
      {groups.length === 0 && (
        <p className={styles.none}>{plan.focus?.reason === 'upcoming' ? '대표 일정 말고 다른 예정 일정이 없어요.' : '다가오는 일정이 없어요.'}</p>
      )}
      <div>
        {groups.map((g) => (
          <section key={g.title}>
            <h3 data-row className={styles.rangeTitle}>{g.title}</h3>
            <Rows items={g.items} today={today} picked={picked} onPicked={onPicked} moves={moves} />
          </section>
        ))}
      </div>
    </>
  );
}

interface PickedProps {
  date: ISODate;
  cards: readonly AgendaCard[];
  logs: readonly CompletionLog[];
  status: LogStatus;
  today: ISODate;
  forecast: boolean;
  jumpFor: (id: string) => { label: string; go: () => void } | undefined;
  onClear: (event: MouseEvent) => void;
  moves?: MoveServer;
}

/** 고른 날: 그날 예정·밀림과 실제로 끝낸 청소, 켰을 때만 예상 */
function PickedDay({ date, cards, logs, status, today, forecast, jumpFor, onClear, moves }: PickedProps) {
  const due = cards.filter((c) => c.nextDueDate === date).sort(compareAgenda);
  const titled = logs.flatMap((log) => cards.filter((c) => c.id === log.scheduleId).map((c) => ({ log, title: c.title })));
  const done = titled.filter(({ log }) => log.doneDate === date);
  // 예정일이던 날에는 완료 표시가 없으니, 사라진 것처럼 보이지 않게 언제 했는지 알려 준다
  const moved = titled.filter(({ log }) => log.dueDate === date && log.doneDate !== date);
  const guessed = forecast ? cards.filter((c) => forecastDates(c, today, { from: date, to: date }).length > 0) : [];
  const real = due.length + done.length;
  let empty: ReactNode = null;
  if (real + guessed.length === 0) {
    empty = date <= today && status !== 'ready' ? '예정된 청소는 없어요. 완료 기록은 아직 확인하지 못했어요.' : moved.length > 0 ? null : '이날은 청소가 없어요.';
  }
  return (
    <>
      <div className={styles.pickedHead}>
        <h2 className={styles.restTitle}>
          {fullDate(date, today)} {real > 0 && <span>{real}건</span>}
          {guessed.length > 0 && <span>예상 {guessed.length}건</span>}
        </h2>
        <button type="button" className={styles.clear} onClick={onClear}>
          선택 해제
        </button>
      </div>
      <ul className={styles.rows}>
        {due.map((c) => (
          <li key={c.id}>
            <AgendaRow card={c} today={today} jump={jumpFor(c.id)} moves={moves} />
          </li>
        ))}
        {done.map(({ log, title }) => (
          <li key={`${log.scheduleId}-${log.roundNo}`}>
            <DoneRow log={log} title={title} today={today} />
          </li>
        ))}
        {guessed.map((c) => (
          <li key={`forecast-${c.id}`}>
            <ForecastRow card={c} date={date} />
          </li>
        ))}
      </ul>
      {guessed.length > 0 && <p className={styles.caveat}>실제 청소한 날에 따라 달라질 수 있어요.</p>}
      {empty && (
        <p data-line className={styles.none}>
          {empty}
        </p>
      )}
      {moved.map(({ log, title }) => (
        <p key={`${log.scheduleId}-${log.roundNo}`} data-line className={styles.none}>
          이날 예정이던 {title}: {formatShort(log.doneDate, today)}에 끝냈어요.
        </p>
      ))}
    </>
  );
}
