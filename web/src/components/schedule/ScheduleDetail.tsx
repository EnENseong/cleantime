'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { ISODate } from '@/lib/date';
import { completionOn, type Schedule } from '@/lib/schedule';
import { checksOf, type CheckKind, type RoundChecks } from '@/state/schedule-reducer';
import { useSchedule } from '@/state/ScheduleProvider';
import tap from '../interaction.module.css';
import ui from '../ui.module.css';
import { CheckPanel } from './CheckPanel';
import { CompletionResult, ReadOnlyGuide } from './CompletionResult';
import { DetailHeader } from './DetailHeader';
import styles from './detail.module.css';
import { HistoryPanel } from './HistoryPanel';
import { DEMO_SCHEDULE } from '@/lib/routes';

/** U05 내 청소 상세: 준비물 → 방법 → 완료 기록, 완료 바. 오늘 완료했으면 완료 결과 */
export function ScheduleDetail({ id }: { id: string }) {
  const { state, dispatch } = useSchedule();
  const schedule = state.schedules.find((s) => s.id === id);
  const { today } = state;
  // 일시적인 알림이 아니라 일정 데이터로 판단한다: 다른 일정을 다녀와도 같은 날이면 결과 유지
  const summary = schedule ? completionOn(schedule, today) : null;
  const done = summary !== null;
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    dispatch({ type: 'viewed', scheduleId: id });
  }, [id, dispatch]);

  // 상세에 들어올 때, 그리고 완료로 결과 화면이 될 때 제목(결과 제목)으로 포커스
  useEffect(() => {
    if (done) window.scrollTo({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
  }, [id, done]);

  if (!schedule) return <NotFound />;

  if (summary) {
    return (
      <main className={ui.main}>
        <Link href={DEMO_SCHEDULE} className={ui.back}>
          ← 내 일정
        </Link>
        <CompletionResult
          band={`${schedule.routine.pack} · ${schedule.routine.place}`}
          name={schedule.name}
          log={summary.log}
          timing={summary.timing}
          nextDueDate={summary.nextDueDate}
          cycleDays={schedule.cycleDays}
          logs={schedule.logs}
          today={today}
          homeHref={DEMO_SCHEDULE}
          guide={<ReadOnlyGuide schedule={schedule} />}
          titleRef={titleRef}
        />
      </main>
    );
  }

  const checks = checksOf(state, id);
  const toggle = (kind: CheckKind) => (index: number) =>
    dispatch({ type: 'toggleCheck', scheduleId: id, kind, index });

  return (
    <main className={ui.main}>
      <Link href={DEMO_SCHEDULE} className={ui.back}>
        ← 내 일정
      </Link>
      <DetailHeader schedule={schedule} today={today} titleRef={titleRef} />
      <DetailPanels schedule={schedule} today={today} checks={checks} toggle={toggle} />
      <CompleteDock
        progress={`준비물 ${checks.supplies.length}/${schedule.routine.supplies.length} · 방법 ${checks.steps.length}/${schedule.routine.steps.length}`}
        onComplete={() => dispatch({ type: 'complete', scheduleId: id, roundDueDate: schedule.dueDate })}
      />
    </main>
  );
}

interface PanelsProps {
  schedule: Schedule;
  today: ISODate;
  checks: RoundChecks;
  toggle: (kind: CheckKind) => (index: number) => void;
}

/** 모바일: 준비물 → 방법 → 완료 기록 순서. 데스크톱 배치는 CSS grid 영역으로 바꾼다 */
function DetailPanels({ schedule, today, checks, toggle }: PanelsProps) {
  const { routine } = schedule;
  return (
    <div className={styles.cols}>
      <CheckPanel
        title="① 준비물"
        variant="supplies"
        items={routine.supplies}
        checked={checks.supplies}
        onToggle={toggle('supplies')}
        renderItem={(s) => (
          <>
            <span>
              <span className={tap.mark}>{s.name}</span>
            </span>
            <span className={styles.qty}>{s.qty}</span>
          </>
        )}
        footer={<Criteria items={routine.criteria} />}
      />
      <CheckPanel
        title="② 방법"
        variant="steps"
        items={routine.steps}
        checked={checks.steps}
        onToggle={toggle('steps')}
        renderItem={(text, i) => (
          <>
            <span className={styles.stepNo}>
              <span className={tap.mark}>{String(i + 1).padStart(2, '0')}</span>
            </span>
            <span>{text}</span>
          </>
        )}
        footer={<p className={styles.fine}>출처: {routine.source}</p>}
      />
      <HistoryPanel logs={schedule.logs} today={today} />
    </div>
  );
}

function Criteria({ items }: { items: readonly string[] }) {
  return (
    <div className={styles.fine}>
      <h3>고르는 기준</h3>
      <ul>
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 완료 바: 체크와 별개로 완료한다 (R04). 완료하면 화면이 완료 결과로 바뀌므로
 * 비활성 버튼은 두지 않는다. 같은 날 재완료는 reducer와 completeSchedule이 막는다 (R03).
 */
function CompleteDock({ progress, onComplete }: { progress: string; onComplete: () => void }) {
  return (
    <div className={styles.dock}>
      <p>{progress} · 체크와 별개로 완료할 수 있어요</p>
      <button type="button" className={`${ui.button} ${ui.key}`} onClick={onComplete}>
        오늘 청소 완료
      </button>
    </div>
  );
}

function NotFound() {
  return (
    <main className={ui.main}>
      <Link href={DEMO_SCHEDULE} className={ui.back}>
        ← 내 일정
      </Link>
      <h1 className={ui.h1}>일정을 찾을 수 없어요</h1>
      <p className={ui.dashedBox}>시연 데이터가 바뀌었거나 없는 일정이에요. 내 일정에서 다시 골라 주세요.</p>
    </main>
  );
}
