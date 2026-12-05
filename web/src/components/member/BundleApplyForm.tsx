'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { checkCheckoutAction } from '@/app/packs/[id]/apply/check-actions';
import type { CheckoutCheckInput, CheckoutStatus } from '@/lib/member/checkout-status';
import { bundleApplyAction, type BundleState } from '@/app/packs/[id]/apply/bundle-actions';
import { DEVICE_LABELS, type Device } from '@/lib/catalog/bundle';
import { diffDays, isISODate, weekdayKo, type ISODate } from '@/lib/date';
import { CYCLE_MAX, CYCLE_MIN, monthDay, pointsText } from '@/lib/member/apply';
import { bundleValuesFrom, errorKey, firstBundleError, parseBundleApply, parseIdList, type BundleErrors, type BundleValues } from '@/lib/member/bundle-apply';
import { daysFor } from '@/lib/member/due-plan';
import { BlockImplicitSubmit, ConfirmPanel, DayNotice, LostCheck } from './checkout';
import { useSeoulToday } from './useSeoulToday';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import { bundleFillParam, chargeHref, withQuery } from '@/lib/member/return-fill';
import { CycleField, DueField } from './ApplyForm';
import styles from './apply.module.css';

export interface BundleRow {
  id: string;
  title: string;
  conditionLabel: string;
  defaultCycle: number | null;
  /** 이미 내 일정에 있으면 그 일정(읽기 전용 표시) */
  owned: { scheduleId: string; nextDueDate: ISODate; cycleDays: number } | null;
}

export interface BundleFormProps {
  packId: string;
  /** 묶음 이름(구매 내용 확인에 쓴다) */
  title?: string;
  device: Device;
  mode: 'buy' | 'reapply';
  rows: BundleRow[];
  /** 새로 추가할 루틴(서버가 계산, 구성 순서) */
  newIds: string[];
  today: ISODate;
  weekend: ISODate;
  /** 구매면 묶음 가격, 무료 재적용이면 0 */
  price: number;
  balance: number | null;
  cancelHref: string;
  /** 저장 액션(기본은 실제 서버 액션). 로컬 대체 처리기 검증에서만 바꾼다 */
  action?: BundleAction;
  /** 응답을 받지 못했을 때 처리 여부 조회(기본은 실제 서버 액션, 읽기만) */
  checkAction?: (input: CheckoutCheckInput) => Promise<CheckoutStatus>;
  /** 11-3B: 충전하고 돌아왔을 때 주소에 실려 온 루틴별 입력 */
  prefill?: BundleValues;
  /** 충전 뒤 돌아올 이 화면 주소(입력값은 링크를 만들 때 붙인다) */
  returnHref?: string;
}

export type BundleAction = (prev: BundleState, formData: FormData) => Promise<BundleState>;

/** 응답을 받지 못하면 입력을 남기고 안내(저장 성공·로그인 이동은 리디렉션이라 다시 던진다) */
async function submit(run: BundleAction, prev: BundleState, formData: FormData): Promise<BundleState> {
  try {
    return await run(prev, formData);
  } catch (error) {
    unstable_rethrow(error);
    // 11-2C-2A 보완: 바로 다시 요청하지 않고, 화면이 처리 여부부터 확인한다(LostCheck)
    return { values: bundleValuesFrom(formData, parseIdList(String(formData.get('routines') ?? ''))), lost: true };
  }
}

const dayLabel = (d: string) => (isISODate(d) ? `${monthDay(d)} (${weekdayKo(d)})` : '날짜를 골라 주세요');

/**
 * 묶음 U04: 세 항목을 ‘새로 추가’(루틴마다 첫 예정일·주기)와 ‘이미 내 일정에 있음’(읽기 전용)으로 나누고,
 * 아래 고정 막대에 추가 건수·전체 가격·잔액과 다음 행동 버튼을 둔다.
 * 11-2C-2A: 입력란의 Enter로는 아무것도 처리하지 않는다. 0P 재적용은 버튼 한 번, 구매는 ‘구매 내용 확인’ → 확인 영역 → 최종 확정.
 * 입력은 구성 전체(이미 있는 항목 포함)를 루틴 ID로 들고 있어, 구성이 바뀌어 다시 그려지거나 확인에서 돌아와도 남는다.
 */
export function BundleApplyForm(props: BundleFormProps) {
  const { packId, title, device, mode, rows, newIds, today, price, cancelHref } = props;
  const initial: BundleState = {
    values: Object.fromEntries(
      rows.map((r) => [r.id, props.prefill?.[r.id] ?? { firstDue: today, cycle: r.defaultCycle ? String(r.defaultCycle) : '' }]),
    ),
  };
  const run = props.action ?? bundleApplyAction;
  const [state, action, pending] = useActionState((prev: BundleState, data: FormData) => submit(run, prev, data), initial);
  const [values, setValues] = useState<BundleValues>(initial.values);
  // 서버 오류·확인 전 검사 오류는 그 칸을 고치기 시작하면 지운다(새 응답이 오면 다시 보인다)
  const [edited, setEdited] = useState<{ of: BundleState | null; keys: string[] }>({ of: null, keys: [] });
  const [review, setReview] = useState<{ of: BundleState; errors: BundleErrors } | null>(null);
  const ready = useHydrated();
  const clock = useSeoulToday(today);
  const days = daysFor(clock.today);
  const balance = state.balance ?? props.balance;
  const short = price > 0 && balance !== null && balance < price;
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLDivElement>(null);
  // 숨은 이전 화면과 겹치지 않게 고정 id 대신 useId
  const uid = useId();

  const reviewErrors = review?.of === state ? review.errors : {};
  const errors = Object.fromEntries(
    Object.entries({ ...state.errors, ...reviewErrors }).filter(([k]) => !(edited.of === state && edited.keys.includes(k))),
  );
  const change = (id: string, field: 'firstDue' | 'cycle', v: string) => {
    if (field === 'firstDue') setTouchedRows((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setValues((prev) => ({ ...prev, [id]: { ...prev[id], [field]: v } }));
    setEdited((prev) => ({ of: state, keys: [...(prev.of === state ? prev.keys : []), errorKey(id, field)] }));
  };
  const focusError = (errs: BundleErrors | undefined) => {
    const key = firstBundleError(errs, newIds);
    if (!key) return;
    const box = formRef.current?.querySelector(`[data-field="${key}"]`);
    (box?.querySelector<HTMLElement>('input[type="date"], input[inputmode="numeric"]') ?? box?.querySelector<HTMLElement>('input:checked'))?.focus();
  };

  useEffect(() => {
    focusError(state.errors);
    // 오류 응답이 올 때만 옮긴다(입력할 때마다 옮기지 않게 newIds는 보지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // 단계: 응답(state)이 바뀌면 항상 입력 단계로 돌아온다(부족·구성 변경·응답 유실 뒤에는 다시 확인해야 처리)
  const [stage, setStage] = useState<{ of: BundleState; snapshot: FormData } | null>(null);
  // 확인 뒤 가격·구성이 바뀌면(서버 다시 읽기) 확인을 버리고 입력으로 돌아온다
  const snapPrice = stage ? Number(stage.snapshot.get('expectedPrice')) : price;
  const snapExpected = stage ? String(stage.snapshot.get('expected') ?? '') : newIds.join(',');
  const stale = stage !== null && stage.of === state && mode === 'buy' && (snapPrice !== price || snapExpected !== newIds.join(','));
  const confirming = stage !== null && stage.of === state && !stale;

  // 자정: 건드리지 않은 행의 처음 기본값(어제 = 그때의 오늘)만 새 오늘로. 구매 확인 중에는 옮기지 않는다
  const [touchedRows, setTouchedRows] = useState<string[]>([]);
  const lastToday = useRef(today);
  useEffect(() => {
    const prev = lastToday.current;
    if (clock.today === prev) return;
    lastToday.current = clock.today;
    if (confirming) return;
    setValues((cur) =>
      Object.fromEntries(
        Object.entries(cur).map(([id, v]) => [id, !touchedRows.includes(id) && v.firstDue === prev ? { ...v, firstDue: clock.today } : v]),
      ),
    );
  }, [clock.today, confirming, touchedRows]);

  // 응답 유실 뒤 처리 여부 확인
  const [lostNone, setLostNone] = useState<BundleState | null>(null);
  // 입력으로 돌아오면 안내 문구로 포커스(한 번)
  const lostMsg = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.lost && lostNone === state) lostMsg.current?.focus();
  }, [lostNone, state]);
  const showLost = Boolean(state.lost) && lostNone !== state;
  const check = props.checkAction ?? checkCheckoutAction;
  const checkInput: CheckoutCheckInput = { kind: mode === 'buy' ? 'bundle' : 'reapply', packId, device, expected: newIds };
  const returnFocus = useRef(false);
  useEffect(() => {
    if (confirming) headingRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      editRef.current?.querySelector<HTMLElement>('input:checked, input')?.focus();
    }
  }, [confirming]);

  const sending = useRef<BundleState | null>(null);
  const execute = (data: FormData) => {
    if (!ready || pending || short || sending.current === state) return;
    sending.current = state;
    startTransition(() => action(data));
  };
  const formData = () => (formRef.current ? new FormData(formRef.current) : null);
  const reviewPurchase = () => {
    const parsed = parseBundleApply(newIds, values, clock.check());
    if (!parsed.ok) {
      setReview({ of: state, errors: parsed.errors });
      setEdited({ of: state, keys: [] });
      window.requestAnimationFrame(() => focusError(parsed.errors));
      return;
    }
    const data = formData();
    if (data) setStage({ of: state, snapshot: data });
  };

  const newRows = rows.filter((r) => newIds.includes(r.id));
  const keptRows = rows.filter((r) => !newIds.includes(r.id));
  const remain = balance !== null ? balance - price : null;
  const cycleText = (v: string | undefined) =>
    /^\d{1,3}$/.test(v ?? '') && Number(v) >= CYCLE_MIN && Number(v) <= CYCLE_MAX ? `${v}일마다` : '주기를 적어 주세요';

  return (
    // 제출 이벤트로는 아무것도 하지 않는다(버튼이 직접 실행)
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} className={styles.form} noValidate>
      <BlockImplicitSubmit />
      <input type="hidden" name="packId" value={packId} />
      <input type="hidden" name="device" value={device} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="expected" value={newIds.join(',')} />
      <input type="hidden" name="routines" value={rows.map((r) => r.id).join(',')} />
      {/* 확인 화면에 보인 가격 = DB가 비교하는 가격(확인 사본에 함께 담긴다) */}
      {mode === 'buy' && <input type="hidden" name="expectedPrice" value={price} />}
      {state.formError && (
        <p className={styles.formError} role="alert">
          {state.formError}
        </p>
      )}
      {showLost && <LostCheck paid={mode === 'buy'} check={() => check(checkInput)} onBack={() => setLostNone(state)} />}
      {state.lost && !showLost && (
        <p className={styles.formError} role="status" tabIndex={-1} ref={lostMsg}>
          {mode === 'buy' ? '구매 기록이 확인되지 않은 상태예요.' : '추가 기록이 확인되지 않은 상태예요.'} 입력은 그대로예요. {mode === 'buy' ? '다시 확정하면 이미 처리됐는지 먼저 보고, 두 번 차감하지 않아요.' : '다시 추가해도 같은 일정이 두 번 생기지 않아요.'}
        </p>
      )}
      {stale && (
        <p className={styles.formError} role="alert">
          확인한 뒤 {snapPrice !== price ? `가격이 ${pointsText(snapPrice)}에서 ${pointsText(price)}로` : '새로 추가할 일정 구성이'} 바뀌었어요. 차감하지 않았어요. 바뀐 내용을 다시 확인해 주세요.
        </p>
      )}
      <DayNotice rendered={clock.rendered} today={clock.today} skew={clock.skew} />

      <div ref={editRef} hidden={confirming || showLost} className={styles.editArea}>
        <section aria-labelledby={`${uid}-new`} className={styles.group}>
          <h2 id={`${uid}-new`} className={styles.groupTitle}>
            새로 추가 <span>{newRows.length}개</span>
          </h2>
          {newRows.map((r) => (
            <div key={r.id} className={styles.itemCard}>
              <p className={styles.itemTitle}>
                {r.title} <span>{r.conditionLabel}</span>
              </p>
              <DueField
                value={values[r.id]?.firstDue ?? ''}
                today={days.today}
                weekend={days.weekend}
                resolveDays={() => daysFor(clock.check())}
                error={errors[errorKey(r.id, 'firstDue')]}
                onChange={(v) => change(r.id, 'firstDue', v)}
                name={`due:${r.id}`}
                legend={`${r.title} 첫 예정일`}
                field={errorKey(r.id, 'firstDue')}
              />
              <CycleField
                value={values[r.id]?.cycle ?? ''}
                error={errors[errorKey(r.id, 'cycle')]}
                onChange={(v) => change(r.id, 'cycle', v)}
                name={`cycle:${r.id}`}
                label={`${r.title} 반복 주기`}
                field={errorKey(r.id, 'cycle')}
                hint={`${CYCLE_MIN}–${CYCLE_MAX}일. 기본 ${r.defaultCycle ?? '-'}일을 미리 채워 두었어요.`}
              />
            </div>
          ))}
        </section>

        {keptRows.length > 0 && (
          <section aria-labelledby={`${uid}-kept`} className={styles.group}>
            <h2 id={`${uid}-kept`} className={styles.groupTitle}>
              이미 내 일정에 있음 <span>{keptRows.length}개 · 바꾸지 않아요</span>
            </h2>
            <ul className={styles.keptList}>
              {keptRows.map((r) => (
                <li key={r.id}>
                  <b>{r.title}</b>
                  <span>
                    다음 {r.owned ? dayLabel(r.owned.nextDueDate) : '-'} · {r.owned?.cycleDays ?? '-'}일마다 · 날짜·주기·체크·완료 기록 그대로
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 일정별 요약·부족 안내는 일반 영역에(고정 막대가 화면을 많이 가리지 않게) */}
        <section className={styles.summary} aria-label="새로 추가할 일정 요약">
          <p className={styles.summaryTitle}>새로 추가할 일정 {newRows.length}개</p>
          <ul className={styles.barList}>
            {newRows.map((r) => (
              <li key={r.id}>
                {r.title} · {dayLabel(values[r.id]?.firstDue ?? '')} 시작 · {cycleText(values[r.id]?.cycle)}
              </li>
            ))}
          </ul>
          {keptRows.length > 0 && <p className={styles.summaryMeta}>이미 있는 {keptRows.map((r) => r.title).join(', ')}은 그대로 둬요.</p>}
        </section>
        {short && (
          <p className={styles.formError} role="alert">
            {pointsText(price)}가 필요해요. 지금 {pointsText(balance ?? 0)}라 {pointsText(price - (balance ?? 0))}가 부족해요. 충전하고 돌아오면 입력한 날짜·주기가 그대로 남아 있어요.{' '}
          </p>
        )}

        <div className={styles.bar} role="region" aria-label="확정 요약">
          <p className={styles.barTitle}>
            {DEVICE_LABELS[device]} · 새로 추가 {newIds.length}개{keptRows.length > 0 && ` · 이미 있는 일정 ${keptRows.length}개`}
          </p>
          <p className={styles.summaryMeta}>
            {mode === 'buy' && balance !== null
              ? `묶음 전체 ${pointsText(price)} · 보유 ${pointsText(balance)} → 사용 ${pointsText(price)} → 남음 ${remain !== null && remain >= 0 ? pointsText(remain) : `${pointsText(price - balance)} 부족`}`
              : '구매한 묶음 · 무료로 다시 적용 · 0P, 잔액 그대로'}
          </p>
          <div className={styles.actions}>
            {short && props.returnHref && (
              <Link className={ui.button} href={chargeHref(withQuery(props.returnHref, { fill: bundleFillParam(values, newIds) }), price - (balance ?? 0))}>
                {pointsText(price - (balance ?? 0))} 충전하러 가기
              </Link>
            )}
            {mode === 'buy' ? (
              <button type="button" className={`${ui.button} ${styles.submit}`} onClick={reviewPurchase} disabled={short || !ready}>
                구매 내용 확인
              </button>
            ) : (
              <button
                type="button"
                className={`${ui.button} ${ui.key} ${styles.submit}`}
                onClick={() => {
                  const data = formData();
                  if (data) execute(data);
                }}
                disabled={pending || !ready}
                aria-busy={pending}
              >
                {pending ? '추가하는 중…' : `무료로 일정 ${newIds.length}개 추가`}
              </button>
            )}
            <Link href={cancelHref} className={styles.cancel}>
              취소
            </Link>
          </div>
        </div>
        <p className={styles.footnote}>오늘 {monthDay(days.today)} 기준 · 한국 날짜</p>
      </div>

      {confirming && stage && (
        <BundleConfirm
          snapshot={stage.snapshot}
          title={title ?? '묶음'}
          device={device}
          rows={rows}
          today={days.today}
          balance={balance}
          headingRef={headingRef}
          pending={pending}
          disabled={short || !ready}
          onEdit={() => {
            returnFocus.current = true;
            setStage(null);
          }}
          onConfirm={() => execute(stage.snapshot)}
        />
      )}
    </form>
  );
}

/**
 * 묶음 구매 확인: 새 루틴 목록(expected)·루틴별 날짜·주기·가격을 모두 확인 사본(snapshot)에서 읽는다 — 최종 확정이 보내는 값과 같은 출처.
 */
function BundleConfirm({
  snapshot,
  title,
  device,
  rows,
  today,
  balance,
  headingRef,
  pending,
  disabled,
  onEdit,
  onConfirm,
}: {
  snapshot: FormData;
  title: string;
  device: Device;
  rows: BundleRow[];
  today: ISODate;
  balance: number | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  pending: boolean;
  disabled: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  const expected = parseIdList(String(snapshot.get('expected') ?? ''));
  const price = Number(snapshot.get('expectedPrice'));
  const newRows = rows.filter((r) => expected.includes(r.id));
  const keptRows = rows.filter((r) => !expected.includes(r.id));
  const late = (d: string) => (isISODate(d) ? Math.max(0, diffDays(d, today)) : 0);
  return (
    <ConfirmPanel
      headingRef={headingRef}
      rows={[
        {
          label: '대상',
          value: (
            <>
              {title} · {DEVICE_LABELS[device]}
              <span className={styles.confirmSub}>
                새 일정 {newRows.length}개{keptRows.length > 0 && ` · 기존 ${keptRows.length}개 유지`}
              </span>
            </>
          ),
        },
        {
          label: '일정',
          value: (
            <>
              {newRows.map((r) => {
                const due = String(snapshot.get(`due:${r.id}`) ?? '');
                return (
                  <span key={r.id} className={styles.confirmLine}>
                    {r.title} · {dayLabel(due)} 시작 · {String(snapshot.get(`cycle:${r.id}`) ?? '')}일마다
                    {late(due) > 0 && ` · ${late(due)}일 밀림`}
                  </span>
                );
              })}
              {keptRows.map((r) => (
                <span key={r.id} className={styles.keptLine}>
                  {r.title} · 그대로 유지
                </span>
              ))}
            </>
          ),
        },
        { label: '금액', value: `보유 ${pointsText(balance ?? 0)} → 사용 ${pointsText(price)} → 남음 ${pointsText((balance ?? 0) - price)}` },
        { label: '조건', value: '일부 루틴이 있어도 묶음 전체 가격을 사용해요. 기존 일정은 바뀌지 않아요. 모의 포인트 · 실제 결제 없음' },
      ]}
      confirmLabel={`${pointsText(price)}로 구매하고 일정 ${newRows.length}개 추가`}
      pendingLabel="구매하는 중…"
      pending={pending}
      disabled={disabled}
      onEdit={onEdit}
      onConfirm={onConfirm}
    />
  );
}
