'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { formatShort, type ISODate } from '@/lib/date';
import { withDue } from '@/lib/member/due-sync';
import { takeCompleted } from '@/lib/member/fresh-completion';
import type { MoveServer } from '@/lib/member/move';
import { CompletionResult, type CompletionResultProps } from '../schedule/CompletionResult';
import { playFinish } from './finish-motion';
import { MoveDue, type MoveTarget } from './MoveDue';
import { MoveToast } from './MoveToast';
import styles from './round.module.css';
import { useDue } from './useDue';

interface Props extends Omit<CompletionResultProps, 'titleRef' | 'name' | 'nextDueDate' | 'cycleDays' | 'nextAction'> {
  /** 지금 일정(완료로 열린 다음 회차) */
  card: MoveTarget;
  /** 이 결과가 보여 주는, 완료한 회차 */
  roundNo: number;
  /** 완료할 때 정해진 다음 청소일(기록). 지금 예정일과 다를 수 있다 */
  plannedNext: ISODate;
  moves?: MoveServer;
}

/**
 * 회원 U05 완료 결과. 완료 직후와 당일 재진입 모두 저장된 이력으로 이 화면을 연다.
 * 열릴 때 결과 제목으로 포커스를 옮긴다(키보드·화면 낭독기 사용자가 결과를 바로 듣도록).
 * 방금 이 화면에서 처음 완료했을 때만 완료 연출을 한 번 재생한다. 다음 청소일을 바꿔도 회차가 같으므로 다시 나오지 않는다.
 */
export function MemberCompletionView({ card: saved, roundNo, plannedNext, moves, ...props }: Props) {
  const card = withDue(saved, useDue());
  const { id } = card;
  const titleRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const result = titleRef.current?.closest('section');
    if (takeCompleted(id, roundNo) && result) playFinish(result);
  }, [id, roundNo]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const nextAction = moves && (
    <>
      {/* 옮겨도 줄 수가 같아 아래가 움직이지 않는다 */}
      <span className={styles.plan}>
        {card.nextDueDate === plannedNext ? '완료한 날부터 계산했어요' : `처음 계산은 ${formatShort(plannedNext, props.today)}`}
      </span>
      <MoveDue target={card} server={moves} today={props.today} className={styles.moveText}>
        다음 청소일 변경
      </MoveDue>
    </>
  );
  return (
    <>
      <CompletionResult {...props} name={card.title} nextDueDate={card.nextDueDate} cycleDays={card.cycleDays} nextAction={nextAction} titleRef={titleRef} />
      {moves && <MoveToast server={moves} today={props.today} find={(other) => (other === id ? card : undefined)} />}
    </>
  );
}
