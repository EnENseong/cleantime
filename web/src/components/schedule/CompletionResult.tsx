import Link from 'next/link';
import { useId, type ReactNode, type Ref } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { relativeLabel, timingLabel, type CleaningLog, type Schedule, type Timing } from '@/lib/schedule';
import ui from '../ui.module.css';
import styles from './completion.module.css';
import { HistoryList } from './HistoryPanel';

export interface CompletionResultProps {
  /** 결과 카드 위 띠 (팩 · 장소) */
  band: string;
  /** 일정 이름 — 제목은 ‘{name} 완료’ */
  name: string;
  log: CleaningLog;
  timing: Timing;
  nextDueDate: ISODate;
  cycleDays: number;
  /** 최신순 완료 기록 전체 */
  logs: readonly CleaningLog[];
  today: ISODate;
  /** ‘내 일정으로’ 주소 (3회차 시연 /demo/schedule, 회원 /schedule) */
  homeHref: string;
  /** ‘청소 방법 다시 보기’ 안의 읽기 전용 준비물·방법 */
  guide: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  /** 다음 청소일 아래에 더할 것(회원: 날짜 변경) */
  nextAction?: ReactNode;
}

/**
 * U05 완료 결과: 오늘 완료한 일정을 다시 시작하는 것처럼 보이지 않도록
 * 체크리스트 대신 결과만 보여 준다. 기록과 방법은 필요할 때 펼친다.
 * 3회차 시연과 7회차 회원 일정이 같은 화면을 쓴다.
 */
export function CompletionResult(props: CompletionResultProps) {
  const { band, name, log, timing, nextDueDate, cycleDays, logs, today, homeHref, guide, titleRef, nextAction } = props;
  const titleId = useId();

  return (
    <>
      <section className={styles.result} aria-labelledby={titleId}>
        <p className={styles.band}>
          {band}
        </p>
        <div className={styles.body}>
          <h1 id={titleId} className={ui.h1} tabIndex={-1} ref={titleRef}>
            {name} 완료
          </h1>
          <dl className={styles.facts}>
            <div>
              <dt>완료한 날</dt>
              <dd className={styles.doneDate}>
                {formatShort(log.doneDate, today)}
                <DoneStamp />
              </dd>
            </div>
            <div>
              <dt>예정일 대비</dt>
              <dd>
                <span className={styles.timing} data-kind={timing.kind}>
                  {timingLabel(timing)}
                </span>
                <span className={styles.sub}>예정 {formatShort(log.dueDate, today)}</span>
              </dd>
            </div>
            <div>
              <dt>다음 청소</dt>
              <dd>
                <span className={styles.next} data-finish="next">
                  {formatShort(nextDueDate, today)}
                </span>
                <span className={styles.sub}>
                  {relativeLabel(nextDueDate, today)} · {cycleDays}일마다
                </span>
                {nextAction}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <Link href={homeHref} className={`${ui.button} ${styles.primary}`}>
        내 일정으로
      </Link>

      <details className={styles.more}>
        <summary>완료 기록 보기 ({logs.length}회)</summary>
        <HistoryList logs={logs} today={today} />
      </details>

      <details className={styles.more}>
        <summary>청소 방법 다시 보기</summary>
        {guide}
      </details>
    </>
  );
}

/** 완료한 날 옆의 확인 도장. 먼지는 완료 연출(member/finish-motion.ts)에서만 잠깐 보인다 */
function DoneStamp() {
  return (
    <span className={styles.seal} aria-hidden="true">
      <svg viewBox="0 0 56 56" data-finish="stamp">
        <circle cx="28" cy="28" r="25" strokeWidth="3" />
        <circle cx="28" cy="28" r="20" strokeWidth="1.2" />
        <path d="M17 29.5c2.6 1.7 4.7 4.2 6.4 7.2C27.3 28 32.6 21.5 40 16.5" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span data-finish="dust" />
    </span>
  );
}

/** 3회차 시연의 읽기 전용 준비물·방법 (체크박스와 진행률 없음) */
export function ReadOnlyGuide({ schedule }: { schedule: Schedule }) {
  const { supplies, steps, source } = schedule.routine;
  return (
    <div className={styles.guide}>
      <h2>준비물</h2>
      <ul>
        {supplies.map((s) => (
          <li key={s.name}>
            <span>{s.name}</span> <span className={styles.sub}>{s.qty}</span>
          </li>
        ))}
      </ul>
      <h2>방법</h2>
      <ol>
        {steps.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
      <p className={styles.sub}>출처: {source}</p>
    </div>
  );
}
