'use client';

import { unstable_isUnrecognizedActionError } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { completeRoundAction, readStepChecksAction, setStepCheckAction } from '@/app/schedule/[id]/actions';
import type { StepGroup } from '@/lib/catalog/selection';
import { createCheckSync, type CheckReply } from '@/lib/member/check-sync';
import { markCompleted } from '@/lib/member/fresh-completion';
import detail from '../schedule/detail.module.css';
import { CompleteDock } from './CompleteDock';
import { StepChecks } from './StepChecks';

/** 로컬 대체 처리기 검증용. 평소에는 실제 서버 액션 */
export interface RoundActions {
  checkAction?: typeof setStepCheckAction;
  readAction?: typeof readStepChecksAction;
  completeAction?: typeof completeRoundAction;
}

interface Props extends RoundActions {
  scheduleId: string;
  /** 지금 화면이 보여 주는 회차. 체크·완료 요청에 함께 보내 옛 화면의 요청을 DB가 가려낸다 */
  roundNo: number;
  groups: readonly StepGroup[];
  initialChecked: readonly string[];
  source: string;
  supplies: ReactNode;
  history: ReactNode;
}

/**
 * U05 완료 전 (회원): 준비물 | 방법(현재 회차 단계 체크) | 완료 기록 + 완료 바.
 * 체크는 회차별로 저장되고(R04) 완료와 별개다. 회차가 바뀌면 부모가 key로 새로 그린다.
 * 저장 순서와 실패 처리는 lib/member/check-sync.ts가 맡는다.
 */
export function MemberRoundView(props: Props) {
  const { scheduleId, roundNo, groups, initialChecked, source, supplies, history } = props;
  const { checkAction = setStepCheckAction, readAction = readStepChecksAction, completeAction = completeRoundAction } = props;
  const [sync] = useState(() => 
    createCheckSync({
      save: (key, checked) => checkAction(scheduleId, roundNo, key, checked).then(toReply, unknownOrLogin),
      read: () => readAction(scheduleId, roundNo).catch((error: unknown) => ({ status: unknownOrLogin(error) })),
    }),
  );
  const state = useSyncExternalStore(sync.subscribe, sync.getState, sync.getState);

  const isChecked = (key: string) => state.steps[key]?.want ?? initialChecked.includes(key);
  const keys = groups.flatMap((g) => g.steps.map((s) => s.key));
  const done = keys.filter(isChecked).length;

  return (
    <>
      <div className={detail.cols}>
        {supplies}
        <StepChecks
          groups={groups}
          isChecked={isChecked}
          state={state}
          progress={`${done}/${keys.length}`}
          source={source}
          onToggle={(key) => sync.toggle(key, isChecked(key))}
          onRetry={sync.retry}
        />
        {history}
      </div>
      <CompleteDock
        sync={sync}
        done={done}
        total={keys.length}
        complete={() => completeAction(scheduleId, roundNo)}
        onFirstComplete={() => markCompleted(scheduleId, roundNo)}
      />
    </>
  );
}

function toReply(res: Awaited<ReturnType<typeof setStepCheckAction>>): CheckReply {
  if (!res.ok) return res.reason;
  return res.status === 'stale' ? 'stale' : 'saved';
}

/** 로그인이 끝나면 프록시가 요청을 로그인 화면으로 돌려 액션이 실행되지 않는다. 그 밖의 오류는 저장 여부를 알 수 없다 */
function unknownOrLogin(error: unknown): 'login' | 'unknown' {
  return unstable_isUnrecognizedActionError(error) ? 'login' : 'unknown';
}
