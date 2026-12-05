'use client';

import { formatShort, type ISODate } from '@/lib/date';
import { monthDay } from '@/lib/member/apply';
import type { ScheduleCard } from '@/lib/member/cards';
import { withDue } from '@/lib/member/due-sync';
import type { MoveServer } from '@/lib/member/move';
import { bucketOf, relativeLabel } from '@/lib/schedule';
import detail from '../schedule/detail.module.css';
import ui from '../ui.module.css';
import { MoveDue } from './MoveDue';
import { MoveToast } from './MoveToast';
import styles from './round.module.css';
import { useDue } from './useDue';

/** 머리 라벨: 상태 띠(오늘·밀림·다가옴), 청소명, 고른 곳, 기한·주기·지난 완료 (3회차 U05와 같은 구성) */
export function RoundHeader({ card: saved, today, moves }: { card: ScheduleCard; today: ISODate; moves?: MoveServer }) {
  const card = withDue(saved, useDue());
  const bucket = bucketOf(card.nextDueDate, today);
  const relative = relativeLabel(card.nextDueDate, today);
  const status =
    bucket === 'overdue' ? `밀린 청소 · ${relative}` : bucket === 'today' ? `오늘 할 청소 · ${formatShort(card.nextDueDate, today)}` : `다가오는 청소 · ${relative}`;
  return (
    <header className={detail.front}>
      <p className={detail.status} data-kind={bucket}>
        {status}
      </p>
      <div className={detail.frontBody}>
        <h1 className={ui.h1}>{card.title}</h1>
        <p className={styles.sub}>
          {card.areaNames.length > 0 && `고른 곳 ${card.areaNames.length}곳 · ${card.areaNames.join(', ')} · `}첫 예정일 {monthDay(card.firstDueDate)}
        </p>
      </div>
      <dl className={detail.meta}>
        <div>
          <dt>청소 기한</dt>
          <dd>
            {formatShort(card.nextDueDate, today)}
            {moves && (
              <MoveDue target={card} server={moves} today={today} className={styles.moveText}>
                날짜 변경
              </MoveDue>
            )}
          </dd>
        </div>
        <div>
          <dt>주기</dt>
          <dd>{card.cycleDays}일마다</dd>
        </div>
        <div>
          <dt>지난 완료</dt>
          <dd data-empty={card.lastDoneDate === null}>{card.lastDoneDate ? formatShort(card.lastDoneDate, today) : '아직 완료 기록 없음'}</dd>
        </div>
      </dl>
      {moves && <MoveToast server={moves} today={today} find={(id) => (id === card.id ? card : undefined)} />}
    </header>
  );
}
