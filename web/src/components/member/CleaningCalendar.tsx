'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ISODate } from '@/lib/date';
import {
  STATUS_KO, dayLabel, keyTarget, periodLabel, periodOf, shortTitle, weeksOf,
  type CalendarAction, type CalendarState, type CalendarView, type DayEntry, type DayStatus,
} from '@/lib/member/calendar';
import tap from '../interaction.module.css';
import styles from './calendar.module.css';
import type { LogStatus } from './useCompletions';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
const STATUSES: readonly DayStatus[] = ['due', 'late', 'done'];
const VIEWS: readonly [CalendarView, string][] = [['week', '주간'], ['month', '월간']];

interface Props {
  state: CalendarState;
  dispatch: (action: CalendarAction) => void;
  onPick: (date: ISODate) => void;
  days: ReadonlyMap<ISODate, DayEntry[]>;
  today: ISODate;
  logStatus: LogStatus;
  onRetry: () => void;
  onForecast: () => void;
  /** 고른 날의 결과가 화면에 다 보이지 않을 때만: 기호 설명 자리에 한 줄로 */
  summary: { text: string; go: () => void } | null;
}

/**
 * 주간과 월간은 같은 달력이다. 그 달의 주를 모두 깔아 두고 주간은 보는 주만 남기고 접는다.
 * 높이만 CSS 전환으로 바뀌므로 칸의 가로 위치가 그대로이고, 도중에 뒤집으면 그 높이에서 되돌아간다.
 */
export function CleaningCalendar({ state, dispatch, onPick, days, today, logStatus, onRetry, onForecast, summary }: Props) {
  const panel = useRef<HTMLElement>(null);
  const keyMove = useRef(false);
  // 기간을 옮길 때는 접고 펴는 움직임을 쓰지 않는다(다음 주로 갈 때 두 주가 엇갈려 보이지 않게)
  const [still, setStill] = useState(true);
  const { year, range } = periodLabel(state);
  const { from, to } = periodOf(state);
  const month = state.view === 'month';
  const unit = month ? '달' : '주';

  function go(action: CalendarAction) {
    setStill(action.type !== 'view');
    dispatch(action);
  }

  function changeView(view: CalendarView) {
    if (view === state.view) return;
    holdScroll(panel.current);
    go({ type: 'view', view });
  }

  useLayoutEffect(() => {
    if (!keyMove.current) return;
    keyMove.current = false;
    panel.current?.querySelector<HTMLElement>(`[data-date='${state.anchor}']`)?.focus();
  }, [state.anchor]);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const date = (event.target as HTMLElement).dataset.date;
    const next = date && !event.metaKey && !event.ctrlKey && !event.altKey ? keyTarget(event.key, date) : null;
    if (!next) return;
    event.preventDefault();
    keyMove.current = next !== state.anchor;
    go({ type: 'focus', date: next });
  }

  return (
    <section ref={panel} className={styles.panel} data-view={state.view} data-still={still} data-below aria-label="청소 달력">
      <div className={styles.bar}>
        <div className={styles.nav}>
          <button type="button" className={styles.step} aria-label={`이전 ${unit}`} onClick={() => go({ type: 'move', step: -1, today })}>
            <Chevron />
          </button>
          <h2 className={styles.period} aria-live="polite">
            <small>{year}</small> {range}
          </h2>
          <button type="button" className={styles.step} data-next aria-label={`다음 ${unit}`} onClick={() => go({ type: 'move', step: 1, today })}>
            <Chevron />
          </button>
        </div>
        <div className={styles.views} role="group" aria-label="달력 보기">
          {VIEWS.map(([view, label]) => (
            <button key={view} type="button" aria-pressed={state.view === view} onClick={() => changeView(view)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 높이가 정해진 한 줄: 기호 설명이거나, 고른 날 요약이거나. 바뀌어도 아래 날짜가 움직이지 않는다 */}
      <div className={styles.slot}>
        {summary ? (
          <button type="button" className={styles.summary} onClick={summary.go}>
            <span>{summary.text}</span>
            <Chevron />
          </button>
        ) : (
          <p className={styles.legend} aria-hidden="true">
            {STATUSES.map((s) => (
              <span key={s} data-status={s}>
                <StatusMark status={s} /> {s === 'done' && logStatus === 'loading' ? '완료 확인 중' : STATUS_KO[s]}
              </span>
            ))}
          </p>
        )}
        {(today < from || today > to) && (
          <button type="button" className={styles.today} onClick={() => go({ type: 'today', today })}>
            오늘로
          </button>
        )}
      </div>

      <div role="grid" aria-label={`${year} ${range}`} className={styles.grid} onKeyDown={onKeyDown}>
        <div role="row" className={styles.week}>
          {WEEKDAYS.map((d) => (
            <span key={d} role="columnheader" className={styles.weekday}>
              {d}
            </span>
          ))}
        </div>
        {weeksOf(state.month).map((week) => (
          <div key={week.start} role="row" className={styles.fold} data-open={month || week.days.includes(state.anchor)}>
            <div role="presentation" className={styles.week}>
              {week.days.map((date) => (
                <Day
                  key={date}
                  date={date}
                  entries={days.get(date) ?? []}
                  today={today}
                  selected={state.selected === date}
                  outside={month && date.slice(0, 7) !== state.month.slice(0, 7)}
                  tabStop={state.anchor === date}
                  onPick={onPick}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 켜고 끄는 자리와 점선 원의 뜻을 한 줄에. 위쪽 요약 줄과 자리를 다투지 않는다 */}
      <label className={`${tap.pick} ${styles.forecast}`}>
        <input type="checkbox" className={tap.box} checked={state.forecast} onChange={onForecast} />
        <StatusMark status="forecast" />
        <span>
          <span className={tap.mark}>예상 일정 보기</span>
          <small>밀린 청소는 빼고 계산해요</small>
        </span>
      </label>

      {logStatus === 'failed' && (
        <p className={styles.logNote} role="alert">
          완료 기록을 불러오지 못했어요. 예정된 청소는 그대로예요.{' '}
          <button type="button" className={styles.text} onClick={onRetry}>
            다시 시도
          </button>
        </p>
      )}
    </section>
  );
}

/** 접으면서 페이지가 짧아져도 브라우저가 화면을 끌어올리지 않게, 지금 보이는 아래 끝까지는 자리를 남긴다 */
function holdScroll(panel: HTMLElement | null): void {
  const area = panel?.parentElement;
  if (area) area.style.minHeight = `${Math.max(0, window.innerHeight - area.getBoundingClientRect().top)}px`;
}

interface DayProps {
  date: ISODate;
  entries: readonly DayEntry[];
  today: ISODate;
  selected: boolean;
  /** 앞뒤 달 날짜 */
  outside: boolean;
  tabStop: boolean;
  onPick: (date: ISODate) => void;
}

function Day({ date, entries, today, selected, outside, tabStop, onPick }: DayProps) {
  const statuses = STATUSES.filter((s) => entries.some((e) => e.status === s));
  const guessed = entries.filter((e) => e.status === 'forecast').length;
  const real = entries.length - guessed;
  // 넓은 칸: 실제 일정이 있으면 이름은 실제만. 예상은 날짜 줄 오른쪽에 건수로 얹어, 켜고 꺼도 칸 높이가 그대로다
  const named = entries.filter((e) => real === 0 || e.status !== 'forecast').slice(0, 2);
  const moreGuessed = real > 0 ? guessed : guessed - named.length;
  return (
    <span role="gridcell" aria-selected={selected} className={styles.cell}>
      <button
        type="button"
        className={styles.day}
        data-date={date}
        data-today={date === today}
        data-outside={outside}
        aria-current={date === today ? 'date' : undefined}
        aria-pressed={selected}
        aria-label={dayLabel(date, entries, today)}
        tabIndex={tabStop ? 0 : -1}
        onClick={() => onPick(date)}
      >
        <span className={styles.num}>
          {Number(date.slice(8))}
          {date === today && <small>오늘</small>}
        </span>
        {/* 좁은 칸: 상태 기호와 건수 */}
        <span className={styles.marks}>
          {statuses.map((s) => (
            <StatusMark key={s} status={s} />
          ))}
          {real > 1 && <small>{real}</small>}
          {guessed > 0 && <StatusMark status="forecast" />}
          {guessed > 1 && <small>{guessed}</small>}
        </span>
        {/* 넓은 칸: 이름 두 개까지 */}
        <span className={styles.labels}>
          {named.map((e) => (
            <span key={`${e.scheduleId}${e.status}`} className={styles.label} data-status={e.status}>
              <StatusMark status={e.status} />
              <span>{shortTitle(e.title)}</span>
            </span>
          ))}
          {real > 2 && <small>+{real - 2}</small>}
        </span>
        {moreGuessed > 0 && (
          <span className={styles.more}>
            <StatusMark status="forecast" />+{moreGuessed}
          </span>
        )}
      </button>
    </span>
  );
}

/** 색이 안 보여도 모양으로 구분된다: 예정 ● 밀림 ▲ 완료 ✓ 예상 ◌ */
export function StatusMark({ status }: { status: DayStatus }) {
  return (
    <svg className={styles.mark} data-status={status} viewBox="0 0 12 12" aria-hidden="true">
      {status === 'due' && <circle cx="6" cy="6" r="4" />}
      {status === 'forecast' && <circle cx="6" cy="6" r="4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 1.83" />}
      {status === 'late' && <path d="M6 1 11.5 11H.5Z" />}
      {status === 'done' && <path d="M1.5 6.5 5 10 10.5 2.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const Chevron = () => (
  <svg viewBox="0 0 12 20" width="10" height="17" aria-hidden="true">
    <path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
