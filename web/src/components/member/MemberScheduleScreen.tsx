import Link from 'next/link';
import type { PackDetail } from '@/lib/catalog/types';
import { previewSelection, type SelectionPreview } from '@/lib/catalog/selection';
import type { ISODate } from '@/lib/date';
import { toCard } from '@/lib/member/cards';
import { completedToday, toCleaningLog } from '@/lib/member/complete';
import type { MoveServer } from '@/lib/member/move';
import type { ScheduleRound } from '@/lib/member/schedules';
import { StepPanel, SupplyPanel } from '../catalog/PackGuide';
import catalog from '../catalog/catalog.module.css';
import { HistoryPanel } from '../schedule/HistoryPanel';
import ui from '../ui.module.css';
import { MemberCompletionView } from './MemberCompletionView';
import { MemberRoundView, type RoundActions } from './MemberRoundView';
import { RoundHeader } from './RoundHeader';

interface Props extends ScheduleRound {
  /** 공개 팩 상세. 읽지 못했으면 null */
  pack: PackDetail | null;
  today: ISODate;
  homeHref: string;
  /** 로컬 대체 처리기 검증용. 평소에는 실제 서버 액션 */
  actions?: RoundActions;
  /** 날짜 변경(11-2G). 없으면 버튼도 없다 */
  moves?: MoveServer;
}

/** 읽어 온 일정으로 그리는 U05. 실제 회원 화면과 로컬 검증 화면이 함께 쓴다 */
export function MemberScheduleScreen({ schedule, logs, checkedSteps, pack: read, today, homeHref, actions, moves }: Props) {
  const pack = read && read.access === 'full' ? read : null;
  const card = toCard(schedule, pack ?? read);
  const preview = pack ? previewSelection(pack, schedule.areaIds) : null;
  const history = logs.map(toCleaningLog);
  const done = completedToday(schedule, logs, today);

  if (done) {
    return (
      <main className={ui.main}>
        <BackLink href={homeHref} />
        <MemberCompletionView
          roundNo={done.log.roundNo}
          band={card.areaNames.length ? `고른 곳 ${card.areaNames.length}곳 · ${card.areaNames.join(', ')}` : '내 일정'}
          log={toCleaningLog(done.log)}
          timing={done.timing}
          plannedNext={done.log.nextDueDate}
          card={card}
          moves={moves}
          logs={history}
          today={today}
          homeHref={homeHref}
          guide={<Guide preview={preview} source={pack?.source ?? ''} />}
        />
      </main>
    );
  }

  return (
    <main className={ui.main}>
      <BackLink href={homeHref} />
      <RoundHeader card={card} today={today} moves={moves} />
      <MemberRoundView
        key={schedule.roundNo}
        scheduleId={schedule.id}
        roundNo={schedule.roundNo}
        groups={preview?.stepGroups ?? []}
        initialChecked={checkedSteps}
        {...actions}
        source={pack?.source ?? ''}
        supplies={
          preview ? (
            <SupplyPanel supplies={preview.supplies} title="① 필요한 준비물" />
          ) : (
            <p className={ui.dashedBox}>
              {read?.access === 'preview'
                ? '유료 팩의 준비물과 방법은 구매한 계정에서만 열려요. 완료는 그대로 할 수 있어요.'
                : '준비물과 방법을 불러오지 못했어요. 완료는 그대로 할 수 있어요.'}
            </p>
          )
        }
        history={<HistoryPanel logs={history} today={today} />}
      />
    </main>
  );
}

/** 결과 화면의 ‘청소 방법 다시 보기’: 저장한 부위의 준비물·방법 (읽기 전용) */
function Guide({ preview, source }: { preview: SelectionPreview | null; source: string }) {
  if (!preview) return <p className={ui.dashedBox}>준비물과 방법을 불러오지 못했어요.</p>;
  return (
    <div className={catalog.columns}>
      <SupplyPanel supplies={preview.supplies} title="준비물" />
      <StepPanel groups={preview.stepGroups} source={source} />
    </div>
  );
}

export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className={ui.back}>
      ← 내 일정
    </Link>
  );
}
