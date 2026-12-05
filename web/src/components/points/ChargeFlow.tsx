'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { ChargeResult } from '@/app/account/points/actions';
import { pointsText } from '@/lib/member/apply';
import { CHARGE_LIMITS, CHARGE_UNITS, fitsCap, suggestUnit, type ChargeUnit } from '@/lib/member/point-rules';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import styles from './points.module.css';

export type ChargeRun = (amount: number, requestId: string) => Promise<ChargeResult>;

export interface ChargeFlowProps {
  balance: number;
  /** 오늘(한국 날짜) 남은 충전 횟수 */
  left: number;
  /** 구매 화면에서 왔을 때 부족한 포인트 */
  need?: number;
  /** 구매 화면 복귀 주소(검증된 내부 경로) */
  next?: string | null;
  walletHref: string;
  run: ChargeRun;
}

type Problem = 'daily' | 'cap' | 'failed' | 'lost' | 'signed_out';
type Step =
  | { name: 'pick' }
  | { name: 'confirm' }
  | { name: 'done'; amount: number; balance: number; before: number };

const newRequestId = () => crypto.randomUUID();

/**
 * 모의 충전: 금액 고르기 → 충전 내용 확인 → 충전 완료.
 * 중복 방지: 버튼은 type=button(Enter 제출 없음), 처리 중 잠금(ref) + disabled, 요청 ID는 확인 단계마다 하나 —
 * 같은 ID는 DB가 한 번만 반영한다. 응답을 잃으면 같은 ID로 ‘결과 확인’만 할 수 있고(금액을 바꿔 새로 보내지 않음),
 * 이미 충전됐다면 다시 충전하지 않는다. 성공하면 서버 화면(잔액·내역)을 다시 읽는다. 구매는 자동으로 하지 않는다.
 */
export function ChargeFlow({ balance, left, need = 0, next, walletHref, run }: ChargeFlowProps) {
  const router = useRouter();
  const ready = useHydrated();
  const uid = useId();
  const [amount, setAmount] = useState<ChargeUnit | null>(() => suggestUnit(balance, need));
  const [step, setStep] = useState<Step>({ name: 'pick' });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  // 확인 단계의 요청 ID. 결과가 확실해질 때까지(완료·한도) 같은 값을 쓴다
  const [req, setReq] = useState<{ id: string; amount: number } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step.name !== 'pick') headRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const unsure = problem === 'lost' || problem === 'failed';
  const noneLeft = left <= 0;
  const after = amount ? balance + amount : balance;

  const toConfirm = () => {
    if (!amount || !fitsCap(amount, balance) || noneLeft) return;
    if (!req || req.amount !== amount) setReq({ id: newRequestId(), amount });
    setProblem(null);
    setStep({ name: 'confirm' });
  };

  const send = async () => {
    if (!req || lock.current || !ready) return;
    lock.current = true;
    setPending(true);
    try {
      const out = await run(req.amount, req.id);
      if (out.status === 'charged' || out.status === 'already') {
        setReq(null);
        setProblem(null);
        setStep({ name: 'done', amount: out.amount, balance: out.balance, before: out.balance - out.amount });
        router.refresh();
      } else if (out.status === 'daily_limit' || out.status === 'balance_limit') {
        setReq(null);
        setProblem(out.status === 'daily_limit' ? 'daily' : 'cap');
        setStep({ name: 'pick' });
        router.refresh();
      } else if (out.status === 'signed_out') {
        setProblem('signed_out');
      } else {
        // 서버가 DB 결과를 받지 못함: 반영됐을 수도 있어 같은 ID로만 다시 확인한다
        setProblem('failed');
      }
    } catch {
      setProblem('lost');
    } finally {
      lock.current = false;
      setPending(false);
    }
  };

  if (step.name === 'done') {
    return (
      <div className={styles.charge}>
        <section className={`${styles.slip} ${styles.done}`} aria-labelledby={`${uid}-done`}>
          <span className={styles.stamp} aria-hidden="true">
            충전
            <br />
            완료
          </span>
          <span className={styles.doneDust} aria-hidden="true" />
          <h2 id={`${uid}-done`} ref={headRef} tabIndex={-1}>
            충전했어요
          </h2>
          <strong className={styles.plus}>+{step.amount.toLocaleString('ko-KR')}P</strong>
          <dl>
            <div>
              <dt>충전 전</dt>
              <dd>{pointsText(step.before)}</dd>
            </div>
            <div className={styles.total}>
              <dt>지금 잔액</dt>
              <dd>{pointsText(step.balance)}</dd>
            </div>
          </dl>
        </section>
        <div className={styles.actions}>
          {next ? (
            <>
              <Link href={next} className={ui.button}>
                구매 화면으로 돌아가기
              </Link>
              <Link href={walletHref} className={styles.textLink}>
                내역 보기
              </Link>
            </>
          ) : (
            <>
              <Link href={walletHref} className={ui.button}>
                포인트 내역 보기
              </Link>
              <button type="button" className={`${styles.textLink} ${styles.textButton}`} onClick={() => setStep({ name: 'pick' })}>
                한 번 더 충전
              </button>
            </>
          )}
        </div>
        {next && <p className={styles.meta}>돌아가면 가격과 잔액을 다시 확인해요. 구매는 직접 확정할 때만 돼요.</p>}
      </div>
    );
  }

  return (
    <form className={styles.charge} onSubmit={(e) => e.preventDefault()} noValidate>
      {problem && <ProblemBox ref={problemRef} problem={problem} balance={balance} />}
      <p className={styles.mock}>
        <span aria-hidden="true">ⓘ</span>
        <span>
          <b>실제 결제가 일어나지 않는 모의 충전이에요.</b> 카드·계좌 정보를 받지 않아요.
        </span>
      </p>

      {step.name === 'pick' ? (
        <>
          <fieldset className={styles.amounts} disabled={noneLeft}>
            <legend>충전할 금액</legend>
            {CHARGE_UNITS.map((u) => {
              const over = !fitsCap(u, balance);
              const fills = need > 0 && u === suggestUnit(balance, need) && u >= need;
              return (
                <label key={u} className={styles.amount}>
                  <input type="radio" name="amount" value={u} checked={amount === u} disabled={over} onChange={() => setAmount(u)} />
                  {fills && <span className={styles.hint}>부족분 충분</span>}
                  <strong>{u.toLocaleString('ko-KR')}</strong>
                  <span>{over ? '상한 초과' : 'P'}</span>
                </label>
              );
            })}
          </fieldset>
          <dl className={styles.preview} aria-live="polite">
            <div>
              <dt>지금</dt>
              <dd>{pointsText(balance)}</dd>
            </div>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
            <div className={styles.afterBox}>
              <dt>충전 후</dt>
              <dd>{amount ? pointsText(after) : '—'}</dd>
            </div>
          </dl>
          <p className={styles.meta}>
            오늘 남은 충전 {left}/{CHARGE_LIMITS.perDay}회 · 잔액 {pointsText(CHARGE_LIMITS.maxBalance)}까지
            {need > 0 && ` · 구매까지 ${pointsText(need)} 부족`}
          </p>
          {suggestUnit(balance) === null && <p className={styles.meta}>잔액이 상한에 가까워 더 충전할 수 없어요. 포인트를 쓰면 다시 충전할 수 있어요.</p>}
          {noneLeft && <p className={styles.meta}>오늘 충전 {CHARGE_LIMITS.perDay}회를 모두 썼어요. 한국 시각 0시 이후 다시 충전할 수 있어요.</p>}
          <div className={styles.actions}>
            <button
              type="button"
              className={ui.button}
              onClick={toConfirm}
              disabled={!ready || !amount || noneLeft || unsure || !fitsCap(amount, balance)}
            >
              충전 내용 확인
            </button>
            <Link href={next ?? walletHref} className={styles.textLink}>
              {next ? '구매 화면으로' : '취소'}
            </Link>
          </div>
        </>
      ) : (
        <>
          <section className={styles.slip} aria-labelledby={`${uid}-confirm`}>
            <h2 id={`${uid}-confirm`} ref={headRef} tabIndex={-1}>
              충전 내용 확인
            </h2>
            <dl>
              <div>
                <dt>충전 금액</dt>
                <dd>{pointsText(req?.amount ?? 0)}</dd>
              </div>
              <div>
                <dt>지금 잔액</dt>
                <dd>{pointsText(balance)}</dd>
              </div>
              <div className={styles.total}>
                <dt>충전 후 잔액</dt>
                <dd>{pointsText(balance + (req?.amount ?? 0))}</dd>
              </div>
              <div>
                <dt>결제</dt>
                <dd>없음 (모의 충전)</dd>
              </div>
            </dl>
          </section>
          <div className={styles.actions}>
            {!unsure && (
              <button type="button" className={`${styles.textLink} ${styles.textButton}`} onClick={() => setStep({ name: 'pick' })} disabled={pending}>
                수정하기
              </button>
            )}
            <button
              type="button"
              className={`${ui.button} ${ui.key}`}
              onClick={send}
              disabled={!ready || pending}
              aria-busy={pending}
            >
              {pending ? (unsure ? '확인하는 중…' : '충전하는 중…') : unsure ? '충전 결과 확인' : `${pointsText(req?.amount ?? 0)} 충전하기`}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

const PROBLEM_TEXT: Record<Problem, { title: string; body: string }> = {
  daily: { title: '오늘은 더 충전할 수 없어요', body: `충전은 하루 ${CHARGE_LIMITS.perDay}회까지예요. 내일(한국 시각 0시 이후) 다시 충전할 수 있어요.` },
  cap: { title: '잔액 상한을 넘어요', body: `충전 후 잔액은 ${CHARGE_LIMITS.maxBalance.toLocaleString('ko-KR')}P까지예요. 더 작은 금액을 골라 주세요.` },
  failed: { title: '충전 결과를 받지 못했어요', body: '충전됐는지 아직 몰라요. 아래 ‘충전 결과 확인’을 누르면 같은 요청으로 확인해요. 이미 충전됐다면 다시 충전하지 않아요.' },
  lost: { title: '연결이 끊겨 결과를 받지 못했어요', body: '충전됐는지 아직 몰라요. 아래 ‘충전 결과 확인’을 누르면 같은 요청으로 확인해요. 이미 충전됐다면 다시 충전하지 않아요.' },
  signed_out: { title: '로그인이 풀렸어요', body: '다시 로그인한 뒤 충전해 주세요. 포인트는 바뀌지 않았어요.' },
};

function ProblemBox({ problem, balance, ref }: { problem: Problem; balance: number; ref: React.Ref<HTMLDivElement> }) {
  const t = PROBLEM_TEXT[problem];
  return (
    <div className={styles.problem} role="alert" tabIndex={-1} ref={ref}>
      {t.title}
      <p>{t.body}</p>
      {(problem === 'daily' || problem === 'cap') && <p>지금 잔액 {pointsText(balance)} 그대로예요.</p>}
    </div>
  );
}
