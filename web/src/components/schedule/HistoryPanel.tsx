import { useId } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { timingLabel, timingOf, type CleaningLog } from '@/lib/schedule';
import styles from './detail.module.css';

interface Props {
  logs: readonly CleaningLog[];
  today: ISODate;
}

/** 완료 기록 목록: 회차 예정일과 실제 완료일을 비교해 일찍·제때·늦게를 표시한다 (R03) */
export function HistoryList({ logs, today }: Props) {
  if (logs.length === 0) return <p className={styles.fine}>아직 완료 기록 없음</p>;
  return (
    <ul className={styles.logs}>
      {logs.map((log) => {
        const timing = timingOf(log);
        return (
          <li key={`${log.dueDate}-${log.doneDate}`}>
            <span>
              {formatShort(log.doneDate, today)} 완료
              <span className={styles.logDue}>예정 {formatShort(log.dueDate, today)}</span>
            </span>
            <span className={styles.timing} data-kind={timing.kind}>
              {timingLabel(timing)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** 상세(완료 전)의 완료 기록 패널 */
export function HistoryPanel({ logs, today }: Props) {
  const titleId = useId();
  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>
        완료 기록 <span>{logs.length}회</span>
      </h2>
      <HistoryList logs={logs} today={today} />
    </section>
  );
}
