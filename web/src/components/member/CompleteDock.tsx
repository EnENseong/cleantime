'use client';

import { unstable_isUnrecognizedActionError } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { RoundActionResult } from '@/app/schedule/[id]/actions';
import type { CheckSync } from '@/lib/member/check-sync';
import { forgetCompleted } from '@/lib/member/fresh-completion';
import detail from '../schedule/detail.module.css';
import ui from '../ui.module.css';
import { ProgressLane } from './ProgressLane';
import styles from './round.module.css';

/** 완료를 보내기 전에 남은 체크 저장을 기다려 주는 최대 시간 */
const CHECK_WAIT_MS = 1500;

const UNKNOWN = '완료 결과를 받지 못했어요. 다시 누르면 저장됐는지 먼저 확인해요.';
const LOGIN_AGAIN = '로그인이 끝나 완료를 저장하지 못했어요. 새로고침해 다시 로그인해 주세요.';

/**
 * Next.js는 서버 액션을 한 번에 하나씩 보내므로, 멈춘 체크 요청이 있으면 완료도 그 뒤에서 기다린다.
 * 이동은 기다리는 액션보다 먼저 처리되고 대기열을 다시 움직인다. 그래서 같은 주소를 다시 적어 완료를 바로 보낸다.
 * 앞지른 체크가 늦게 도착해도 DB가 회차로 걸러 낸다(stale). Next.js가 이 순서를 바꾸면 원래처럼 기다릴 뿐이다.
 * 방문 기록에 다른 값이 있으면 그대로 둔다. __NA가 있으면 Next.js가 자기 기록으로 보고 지나치므로 비운다(Next.js가 다시 채운다).
 */
function passWaitingCheck() {
  window.history.replaceState({ ...window.history.state, __NA: undefined }, '', window.location.href);
}

interface Props {
  sync: CheckSync;
  /** 체크한 단계 수 / 전체 단계 수(방법을 불러오지 못했으면 0) */
  done: number;
  total: number;
  complete: () => Promise<RoundActionResult>;
  /** 이번 요청으로 처음 완료됐고 이 화면을 계속 보고 있었을 때(완료 연출용) */
  onFirstComplete: () => void;
}

/**
 * 완료 바: 체크와 별개로 완료한다(R04). 처리 중에는 다시 누를 수 없다.
 * 응답을 받지 못했으면 같은 회차로 다시 보낸다 — DB가 이미 저장된 회차면 그 결과를 돌려준다(R03).
 */
export function CompleteDock({ sync, done, total, complete, onFirstComplete }: Props) {
  // useTransition으로 감싸면 완료가 끝날 때까지 뒤로 가기 같은 화면 이동도 함께 기다린다
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const [message, setMessage] = useState<string | null>(null);

  // 처리 중에 화면을 떠나면 연출하지 않는다. 결과 화면은 이 정리보다 먼저(layout effect) 표시를 읽는다
  const watching = useRef(false);
  useEffect(
    () => () => {
      watching.current = false;
      forgetCompleted();
    },
    [],
  );

  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    watching.current = true;
    setPending(true);
    setMessage(null);
    await sync.flushAndHold(CHECK_WAIT_MS);
    const request = complete();
    if (sync.isSending()) passWaitingCheck();
    const res = await request.catch(lostReply);
    if (res.ok && res.status === 'completed' && watching.current && document.visibilityState === 'visible') onFirstComplete();
    const problem = problemOf(res);
    // 성공하면 서버가 보낸 결과 화면으로 바뀔 때까지 ‘완료하는 중’을 유지한다
    if (!problem) return;
    sending.current = false;
    setPending(false);
    setMessage(problem);
    sync.release();
  };

  return (
    <div className={detail.dock} data-dock>
      <p className={styles.dockText}>
        {total > 0 && `방법 ${done}/${total} 체크 · `}체크와 별개로 완료할 수 있어요
      </p>
      {total > 0 && <ProgressLane done={done} total={total} />}
      <button type="button" className={`${ui.button} ${ui.key}`} onClick={() => void submit()} disabled={pending} aria-busy={pending}>
        {pending ? '완료하는 중…' : message ? '다시 시도' : '오늘 청소 완료'}
      </button>
      <p className={styles.dockMessage} role="alert">
        {message}
      </p>
    </div>
  );
}

function lostReply(error: unknown): RoundActionResult {
  return { ok: false, reason: unstable_isUnrecognizedActionError(error) ? 'login' : 'unknown' };
}

/** 저장됐거나 이미 바뀐 회차면 null — 서버가 화면을 결과나 새 회차로 다시 그린다 */
function problemOf(res: RoundActionResult): string | null {
  if (res.ok) return null;
  if (res.reason === 'unknown') return UNKNOWN;
  return res.reason === 'login' ? LOGIN_AGAIN : '완료를 저장하지 못했어요. 체크한 단계는 그대로예요. 다시 시도해 주세요.';
}
