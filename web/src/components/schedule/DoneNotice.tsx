import type { Ref } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { timingLabel, timingOf } from '@/lib/schedule';
import type { DoneNotice as Notice } from '@/state/schedule-reducer';
import ui from '../ui.module.css';

interface Props {
  notice: Notice | null;
  today: ISODate;
  ref?: Ref<HTMLParagraphElement>;
}

export function noticeText(notice: Notice, today: ISODate): string {
  const lead = `${notice.name} 완료`;
  const timing = timingLabel(timingOf(notice.log));
  return `✓ ${lead} · ${timing} · 다음 청소 ${formatShort(notice.nextDueDate, today)}`;
}

/** U01 복귀 시 맨 위 완료 피드백. 상태 영역은 항상 두어 낭독기가 변화를 알린다 */
export function DoneNotice({ notice, today, ref }: Props) {
  return (
    <div role="status">
      {notice && (
        <p ref={ref} tabIndex={-1} className={ui.notice}>
          {noticeText(notice, today)}
        </p>
      )}
    </div>
  );
}
