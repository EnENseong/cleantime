import Link from 'next/link';
import { formatShort, type ISODate } from '@/lib/date';
import { bucketOf, isDoneOn, relativeLabel, type Schedule } from '@/lib/schedule';
import styles from './home.module.css';
import { demoScheduleHref } from '@/lib/routes';

/** 밀린·다가오는 일정 한 줄. 행 전체가 해당 일정 상세로 가는 링크 하나다 */
export function ScheduleRow({ schedule, today }: { schedule: Schedule; today: ISODate }) {
  const overdue = bucketOf(schedule.dueDate, today) === 'overdue';
  const date = formatShort(schedule.dueDate, today);
  const relative = relativeLabel(schedule.dueDate, today);

  return (
    <li>
      <Link
        href={demoScheduleHref(schedule.id)}
        className={overdue ? `${styles.row} ${styles.overdue}` : styles.row}
        data-id={schedule.id}
      >
        <span className={styles.rowName}>{schedule.name}</span>
        <span className={styles.rowMeta}>
          {overdue ? (
            <>
              <b className={styles.late}>{relative}</b> · {date}
            </>
          ) : (
            <>
              {date} · {relative}
              {isDoneOn(schedule, today) && <span className={styles.doneTag}> · 오늘 완료</span>}
            </>
          )}
        </span>
        <span className={styles.chevron} aria-hidden="true">
          ›
        </span>
      </Link>
    </li>
  );
}
