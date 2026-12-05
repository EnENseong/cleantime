'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useId, useRef, type CSSProperties } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { groupSchedules, type ScheduleGroups } from '@/lib/schedule';
import { useSchedule } from '@/state/ScheduleProvider';
import ui from '../ui.module.css';
import { DoneNotice } from './DoneNotice';
import styles from './home.module.css';
import { OverdueGroup } from './OverdueGroup';
import { ScheduleRow } from './ScheduleRow';
import { TodayCard } from './TodayCard';

/** U01 내 일정: 오늘 → 밀린 → 다가오는 */
export function ScheduleHome() {
  const { state, dispatch } = useSchedule();
  const { today, notice } = state;
  const groups = groupSchedules(state.schedules, today);
  const rootRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const id = useId();

  // 상세에서 돌아와 화면이 보일 때: 방금 완료했으면 피드백, 아니면 보던 일정, 없으면 제목.
  // Next.js가 이전 화면을 숨겨 보존하므로 마운트 시점이 아닌 '보이는 시점'의 최신 상태를 읽는다.
  const focusOnShow = useEffectEvent(() => {
    const root = rootRef.current;
    const lastViewedId = state.lastViewedId;
    if (!root || !lastViewedId) return;
    const target =
      notice?.scheduleId === lastViewedId
        ? noticeRef.current
        : root.querySelector<HTMLElement>(`[data-id="${CSS.escape(lastViewedId)}"]`);
    (target ?? root.querySelector<HTMLElement>('h1'))?.focus();
  });

  useEffect(() => {
    focusOnShow();
  }, []);

  return (
    <main className={ui.main} ref={rootRef}>
      <p className={ui.date}>{formatShort(today, today)}</p>
      <h1 className={ui.h1} tabIndex={-1}>
        내 청소 일정
      </h1>
      <DoneNotice notice={notice} today={today} ref={noticeRef} />
      {state.schedules.length === 0 ? (
        <EmptySchedules titleId={`${id}-empty`} />
      ) : (
        <HomeSections
          groups={groups}
          today={today}
          idPrefix={id}
          overdueExpanded={state.overdueExpanded}
          onToggleOverdue={() => dispatch({ type: 'setOverdueExpanded', expanded: !state.overdueExpanded })}
        />
      )}
    </main>
  );
}

interface SectionsProps {
  groups: ScheduleGroups;
  today: ISODate;
  idPrefix: string;
  overdueExpanded: boolean;
  onToggleOverdue: () => void;
}

/** 오늘 → 밀린 → 다가오는. 데스크톱에서는 오늘 열이 가장 넓은 3열 */
function HomeSections({ groups, today, idPrefix, overdueExpanded, onToggleOverdue }: SectionsProps) {
  const rest = (groups.overdue.length ? 1 : 0) + (groups.upcoming.length ? 1 : 0);
  return (
    <div className={styles.home} style={{ '--rest': rest } as CSSProperties}>
      <section aria-labelledby={`${idPrefix}-today`}>
        <h2 className={ui.sectionTitle} id={`${idPrefix}-today`}>
          오늘 할 청소 <span>{groups.today.length}건</span>
        </h2>
        {groups.today.length > 0 ? (
          groups.today.map((s) => <TodayCard key={s.id} schedule={s} today={today} />)
        ) : (
          <p className={ui.dashedBox}>오늘 예정된 청소가 없어요.</p>
        )}
      </section>
      <OverdueGroup schedules={groups.overdue} today={today} expanded={overdueExpanded} onToggle={onToggleOverdue} />
      {groups.upcoming.length > 0 && (
        <section aria-labelledby={`${idPrefix}-upcoming`}>
          <h2 className={ui.sectionTitle} id={`${idPrefix}-upcoming`}>
            다가오는 청소 <span>{groups.upcoming.length}건</span>
          </h2>
          <ul className={styles.list}>
            {groups.upcoming.map((s) => (
              <ScheduleRow key={s.id} schedule={s} today={today} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function EmptySchedules({ titleId }: { titleId: string }) {
  return (
    <section className={styles.empty} aria-labelledby={titleId}>
      <h2 id={titleId}>아직 등록한 청소가 없어요</h2>
      <p>우리 집에 맞는 루틴을 고르면 준비물과 청소일이 함께 저장돼요.</p>
      <Link href="/packs" className={ui.button}>
        첫 루틴 찾기
      </Link>
    </section>
  );
}
