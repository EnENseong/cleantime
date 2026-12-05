'use client';

import Link from 'next/link';
import { diffDays, formatShort, weekdayKo, type ISODate } from '@/lib/date';
import { forecastReason, type CompletionLog } from '@/lib/member/calendar';
import type { MoveServer } from '@/lib/member/move';
import { timingLabel, timingOf } from '@/lib/schedule';
import tap from '../interaction.module.css';
import styles from './agenda.module.css';
import { StatusMark } from './CleaningCalendar';
import { MoveDue } from './MoveDue';

/** 화면에 필요한 일정 한 건(실제 회원 카드와 예시 카드가 같은 모양) */
export interface AgendaCard {
  id: string;
  /** 한 건을 여는 주소(회원: /schedule/{id}) */
  href: string;
  title: string;
  areaNames: string[];
  nextDueDate: ISODate;
  cycleDays: number;
  lastDoneDate: ISODate | null;
  /** 등록 시각(같은 예정일 순서 고정) */
  createdAt?: string;
  /** 날짜 변경(11-2G)이 옛 화면을 가려내는 값 */
  roundNo?: number;
  dueVersion?: number;
}

/** ⋯ 날짜 변경. 카드와 줄은 전체가 링크라 그 옆에 형제로 얹는다 */
export function MoreButton({ card, today, server }: { card: AgendaCard; today: ISODate; server: MoveServer }) {
  return (
    <MoveDue target={card} server={server} today={today} className={styles.moreButton}>
      <span aria-hidden="true">⋯</span>
      <span className="sr-only">날짜 변경, {card.title}</span>
    </MoveDue>
  );
}

interface RowProps {
  card: AgendaCard;
  today: ISODate;
  /** 이미 위에 나온 일정이면 상세 링크를 또 만들지 않고 그 자리로 옮겨 준다 */
  jump?: { label: string; go: () => void };
  /** 고른 날 칸에 나와 있는 일정: 줄은 그대로 두고 화살표 대신 표시만(누르면 고른 날 칸으로) */
  onPicked?: () => void;
  /** 있으면 줄 끝에 ⋯ 날짜 변경. 상세 링크가 있는 줄에만 나온다 */
  moves?: MoveServer;
}

/** 예정표 한 줄: 날짜 열(다음 해면 연도) + 이름·고른 곳 + 상대 날짜·주기. 줄 전체가 링크(또는 버튼) 하나 */
export function AgendaRow({ card, today, jump, onPicked, moves }: RowProps) {
  const days = diffDays(today, card.nextDueDate);
  const late = days < 0;
  const relative = late ? `${-days}일 지남` : days === 0 ? '오늘' : `${days}일 후`;
  const [y, m, d] = card.nextDueDate.split('-').map(Number);
  const otherYear = card.nextDueDate.slice(0, 4) !== today.slice(0, 4);
  const body = (
    <>
      {/* 화면 낭독기는 ‘12월 28일 월요일’처럼 한 번에 읽고, 보이는 날짜 열은 건너뛴다 */}
      <span className="sr-only">
        {otherYear ? `${y}년 ` : ''}
        {m}월 {d}일 {weekdayKo(card.nextDueDate)}요일,
      </span>
      <span className={styles.date} aria-hidden="true">
        {otherYear && <small className={styles.year}>{y}</small>}
        <span className={styles.md}>
          {m}.{d}
        </span>
        <small>{weekdayKo(card.nextDueDate)}요일</small>
      </span>
      <span className={styles.rowMain}>
        <span data-line className={styles.rowTitle}>{card.title}</span>
        {card.areaNames.length > 0 && <span className={styles.rowAreas}>{card.areaNames.join(', ')}</span>}
        <span className={styles.rowMeta}>
          {card.lastDoneDate === today && <b className={styles.doneToday}>오늘 완료 · </b>}
          {late ? <b className={styles.late}>{relative}</b> : relative} · {card.cycleDays}일마다
        </span>
        {jump && <span className={styles.jumpLabel}>{jump.label}</span>}
      </span>
      {!jump && (
        <span className={onPicked ? styles.pickedTag : tap.arrow} aria-hidden={!onPicked}>
          {onPicked ? '고른 날' : '→'}
        </span>
      )}
    </>
  );
  const className = `${tap.row} ${styles.row}`;
  const go = jump?.go ?? onPicked;
  return go ? (
    <button type="button" className={className} data-late={late} onClick={go}>
      {body}
    </button>
  ) : (
    <div className={styles.item} data-item={card.id} data-more={Boolean(moves)}>
      <Link href={card.href} className={className} data-late={late} data-card={card.id}>
        {body}
      </Link>
      {moves && <MoreButton card={card} today={today} server={moves} />}
    </div>
  );
}

/** 지난 완료 한 건(읽기 전용): 같은 청소의 새 예정과 헷갈리지 않게 회차와 당시 기한을 함께 */
export function DoneRow({ log, title, today }: { log: CompletionLog; title: string; today: ISODate }) {
  return (
    <div className={styles.row}>
      <span className={styles.stamp}>
        <StatusMark status="done" /> 완료
      </span>
      <span className={styles.rowMain}>
        <span data-line className={styles.rowTitle}>{title}</span>
        <span className={styles.rowMeta}>
          {log.roundNo}회차 · 기한 {formatShort(log.dueDate, today)} · {timingLabel(timingOf(log))}
        </span>
      </span>
    </div>
  );
}

/** 예상 한 건(읽기 전용): 확정 일정이 아니므로 날짜 대신 ‘예상’, 이름 아래에 근거 */
export function ForecastRow({ card, date }: { card: AgendaCard; date: ISODate }) {
  return (
    <div className={styles.row} data-forecast>
      <span className={styles.stamp}>
        <StatusMark status="forecast" /> 예상
      </span>
      <span className={styles.rowMain}>
        <span className={styles.rowTitle}>{card.title}</span>
        {card.areaNames.length > 0 && <span className={styles.rowAreas}>{card.areaNames.join(', ')}</span>}
        {/* 예상은 근거까지 보여야 다 보인 것이다 */}
        <span data-line className={styles.rowMeta}>
          {forecastReason(card, date)}
        </span>
      </span>
    </div>
  );
}
