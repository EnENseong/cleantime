import type { Ref } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { bucketOf, isDoneOn, relativeLabel, type Schedule } from '@/lib/schedule';
import ui from '../ui.module.css';
import styles from './detail.module.css';

type StatusKind = 'today' | 'overdue' | 'upcoming' | 'done';

function statusOf(schedule: Schedule, today: ISODate): { kind: StatusKind; text: string } {
  const date = formatShort(schedule.dueDate, today);
  const relative = relativeLabel(schedule.dueDate, today);
  if (isDoneOn(schedule, today)) return { kind: 'done', text: `오늘 완료 · 다음 청소 ${date} · ${relative}` };
  const bucket = bucketOf(schedule.dueDate, today);
  if (bucket === 'overdue') return { kind: 'overdue', text: `밀린 청소 · ${relative}` };
  if (bucket === 'today') return { kind: 'today', text: `오늘 할 청소 · ${date}` };
  return { kind: 'upcoming', text: `다가오는 청소 · ${relative}` };
}

interface Props {
  schedule: Schedule;
  today: ISODate;
  titleRef?: Ref<HTMLHeadingElement>;
}

/** U05 머리 라벨: 상태 띠, 청소명, 기한·주기·지난 완료 */
export function DetailHeader({ schedule, today, titleRef }: Props) {
  const status = statusOf(schedule, today);
  const { lastDoneDate } = schedule;

  return (
    <header className={styles.front}>
      <p className={styles.status} data-kind={status.kind}>
        {status.text}
      </p>
      <div className={styles.frontBody}>
        <h1 className={ui.h1} tabIndex={-1} ref={titleRef}>
          {schedule.name}
        </h1>
        <p className={styles.pack}>
          {schedule.routine.pack} · {schedule.routine.place}
        </p>
      </div>
      <dl className={styles.meta}>
        <div>
          <dt>청소 기한</dt>
          <dd>{formatShort(schedule.dueDate, today)}</dd>
        </div>
        <div>
          <dt>주기</dt>
          <dd>{schedule.cycleDays}일마다</dd>
        </div>
        <div>
          <dt>지난 완료</dt>
          {/* R01: 실제 마지막 완료일이 없으면 기록 없음 표시 */}
          <dd data-empty={lastDoneDate === null}>
            {lastDoneDate ? formatShort(lastDoneDate, today) : '아직 완료 기록 없음'}
          </dd>
        </div>
      </dl>
    </header>
  );
}
