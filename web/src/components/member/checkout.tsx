'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { CheckoutStatus } from '@/lib/member/checkout-status';
import { monthDay } from '@/lib/member/apply';
import type { ISODate } from '@/lib/date';
import ui from '../ui.module.css';
import styles from './apply.module.css';

/**
 * 11-2C-2A: 폼의 첫 버튼을 ‘비활성 submit’으로 둔다. HTML 규칙상 기본 버튼이 비활성이면 입력란의 Enter·모바일 완료 키로
 * 폼이 암묵적으로 제출되지 않는다(하이드레이션 전에도). 실제 동작 버튼은 모두 type="button"이라 Enter·Space·클릭은 그대로다.
 * 키 입력을 가로채지 않으므로 한글 조합·날짜 선택기·라디오 동작에 영향이 없다.
 */
export function BlockImplicitSubmit() {
  return <button type="submit" disabled hidden aria-hidden="true" tabIndex={-1} />;
}

/** 자정이 지났거나 기기 날짜가 어긋났을 때 한 줄 안내(입력은 그대로) */
export function DayNotice({ rendered, today, skew }: { rendered: ISODate; today: ISODate; skew: boolean }) {
  if (skew) {
    return (
      <p className={styles.dayNotice} role="status">
        기기 날짜가 한국 날짜({monthDay(today)})와 달라요. 날짜를 확인해 주세요. 입력은 그대로예요.
      </p>
    );
  }
  if (today === rendered) return null;
  return (
    <p className={styles.dayNotice} role="status">
      날짜가 바뀌어 오늘은 {monthDay(today)}이에요. 직접 정한 첫 예정일은 바꾸지 않아요.
    </p>
  );
}

export interface ConfirmRow {
  label: string;
  value: ReactNode;
}

/**
 * 구매 내용 확인(유료 단일·묶음 공용): 제목(열리면 포커스) → 대상 → 일정 → 금액 → 조건 → 수정하기 / 최종 확정.
 * 제목이 포커스를 받으므로, ‘구매 내용 확인’에서 이어 누른 Enter는 아무 버튼도 실행하지 않는다.
 */
export function ConfirmPanel({
  headingRef,
  rows,
  confirmLabel,
  pendingLabel,
  pending,
  disabled,
  onEdit,
  onConfirm,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  rows: ConfirmRow[];
  confirmLabel: string;
  pendingLabel: string;
  pending: boolean;
  disabled: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  // 숨은 이전 화면과 겹치지 않게 고정 id 대신 useId
  const titleId = useId();
  return (
    <section className={styles.confirm} aria-labelledby={titleId}>
      <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.confirmTitle}>
        구매 내용을 확인해 주세요
      </h2>
      <dl className={styles.confirmList}>
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.confirmActions}>
        <button type="button" className={styles.editButton} onClick={onEdit} disabled={pending}>
          수정하기
        </button>
        <button type="button" className={`${ui.button} ${ui.key} ${styles.submit}`} onClick={onConfirm} disabled={pending || disabled} aria-busy={pending}>
          {pending ? pendingLabel : confirmLabel}
        </button>
      </div>
    </section>
  );
}

/**
 * 11-2C-2A 보완 · C-2B: 확정 응답을 받지 못했을 때. 다시 저장·구매하지 않고 처리 기록만 읽는다(열리면 한 번 자동, 이후 버튼으로만).
 * - 기록 있음: ‘…완료돼 있었어요’ + 저장된 결과 링크
 * - 기록 없음: 미처리로 단정하지 않는다(보낸 요청이 아직 처리 중일 수 있음). 다시 확인이 먼저, 입력으로 돌아가기는 사용자가 고른다
 * - 읽기 실패: ‘…결과 다시 확인’만
 * 어느 경우에도 구매 버튼을 두지 않는다. 돌아가서 다시 확정해도 DB가 같은 팩·묶음의 두 번째 구매를 막는다(exists).
 */
export function LostCheck({ paid, check, onBack }: { paid: boolean; check: () => Promise<CheckoutStatus>; onBack: () => void }) {
  const [phase, setPhase] = useState<{ step: 'checking' } | { step: 'done'; href: string } | { step: 'not_found' } | { step: 'unknown' }>({ step: 'checking' });
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const word = paid ? '구매' : '저장';
  const subject = paid ? '구매가' : '저장이';
  const run = useCallback(async () => {
    setPhase({ step: 'checking' });
    let result: CheckoutStatus;
    try {
      result = await check();
    } catch {
      result = { status: 'unknown' };
    }
    setPhase(result.status === 'done' ? { step: 'done', href: result.href } : { step: result.status });
  }, [check]);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, [run]);
  useEffect(() => {
    if (phase.step !== 'checking') headingRef.current?.focus();
  }, [phase.step]);

  const recheck = (
    <button type="button" className={`${ui.button} ${styles.submit}`} onClick={() => void run()}>
      {word} 결과 다시 확인
    </button>
  );
  return (
    <section className={styles.confirm} aria-labelledby={titleId} aria-busy={phase.step === 'checking'}>
      {phase.step === 'checking' && (
        <p id={titleId} className={styles.confirmTitle} role="status">
          응답을 받지 못해 {word} 기록을 확인하고 있어요…
        </p>
      )}
      {phase.step === 'done' && (
        <>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.confirmTitle}>
            {subject} 완료돼 있었어요
          </h2>
          <p>응답만 늦었고 처리는 끝났어요. 다시 {word}하지 않아요.</p>
          <div className={styles.confirmActions}>
            <Link href={phase.href} className={`${ui.button} ${styles.submit}`}>
              저장된 결과 보기
            </Link>
          </div>
        </>
      )}
      {phase.step === 'not_found' && (
        <>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.confirmTitle}>
            아직 {word} 기록이 보이지 않아요
          </h2>
          <p>
            보낸 요청이 아직 처리 중일 수 있어요. 잠시 뒤 다시 확인해 주세요.
            {paid && ' 이미 처리됐다면 다시 확정해도 두 번 차감하지 않아요.'}
          </p>
          <div className={styles.confirmActions}>
            <button type="button" className={styles.editButton} onClick={onBack}>
              입력으로 돌아가기
            </button>
            {recheck}
          </div>
        </>
      )}
      {phase.step === 'unknown' && (
        <>
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.confirmTitle}>
            {word} 처리 여부를 확인하지 못했어요
          </h2>
          <p>
            연결이 불안정해요. 처리 여부를 확인하기 전에는 다시 {word}하지 않아요.
            {paid && ' 이미 구매됐다면 다시 확정해도 두 번 차감하지 않아요.'}
          </p>
          <div className={styles.confirmActions}>{recheck}</div>
        </>
      )}
    </section>
  );
}
