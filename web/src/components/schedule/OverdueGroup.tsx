import { useId } from 'react';
import type { ISODate } from '@/lib/date';
import type { Schedule } from '@/lib/schedule';
import ui from '../ui.module.css';
import styles from './home.module.css';
import { ScheduleRow } from './ScheduleRow';

interface Props {
  schedules: readonly Schedule[];
  today: ISODate;
  expanded: boolean;
  onToggle: () => void;
}

/** 밀린 청소: 총건수와 가장 오래된 1건을 먼저 보이고 나머지는 펼친다 */
export function OverdueGroup({ schedules, today, expanded, onToggle }: Props) {
  const id = useId();
  if (schedules.length === 0) return null;
  const rest = schedules.length - 1;
  const shown = expanded ? schedules : schedules.slice(0, 1);

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 className={ui.sectionTitle} id={`${id}-title`}>
        밀린 청소{' '}
        <span>
          {schedules.length}건{rest > 0 && !expanded ? ' · 가장 오래된 1건 표시' : ''}
        </span>
      </h2>
      <ul className={styles.list} id={`${id}-list`}>
        {shown.map((s) => (
          <ScheduleRow key={s.id} schedule={s} today={today} />
        ))}
      </ul>
      {rest > 0 && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          onClick={onToggle}
        >
          {expanded ? '접기' : `나머지 ${rest}건 펼치기`}
        </button>
      )}
    </section>
  );
}
