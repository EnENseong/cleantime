import Link from 'next/link';
import { formatShort, type ISODate } from '@/lib/date';
import type { Schedule } from '@/lib/schedule';
import styles from './home.module.css';
import { demoScheduleHref } from '@/lib/routes';

/** 오늘 할 청소 카드. 준비물은 누를 수 없는 미리보기이고, 카드 전체가 링크 하나다 */
export function TodayCard({ schedule, today }: { schedule: Schedule; today: ISODate }) {
  const { supplies } = schedule.routine;
  const prep = supplies.map((s) => s.short).join(', ');

  return (
    <Link href={demoScheduleHref(schedule.id)} className={styles.card} data-id={schedule.id}>
      <span className={styles.cardBand}>
        {formatShort(schedule.dueDate, today)} · {schedule.cycleDays}일마다
      </span>
      <span className={styles.cardBody}>
        <span className={styles.cardName}>{schedule.name}</span>
        <span className={styles.cardPack}>
          {schedule.routine.pack} · {schedule.routine.place}
        </span>
      </span>
      <span className={styles.cardPrep}>
        <b>준비물 {supplies.length}가지</b> · {prep}
      </span>
      <span className={styles.cardCta}>
        <span>준비물·방법 보기</span>
        <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
