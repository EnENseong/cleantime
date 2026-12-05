'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, useEffect, useId, useReducer, useRef, useState, type RefObject } from 'react';
import { applyScheduleAction, type ApplyState } from '@/app/packs/[id]/apply/actions';
import { diffDays, isISODate, weekdayKo, type ISODate } from '@/lib/date';
import { applyHref as applyPath, applyValuesFrom, CYCLE_MAX, CYCLE_MIN, dateBounds, fieldErrors, firstErrorField, fullDate, monthDay, pointsText, type ApplyErrors } from '@/lib/member/apply';
import { calcHint, calcPending, dayText, daysFor, dueChoice, dueReducer, initialDue, liveProblems, modeLabel, overdueDays, validCycle, type DueChoice, type DueDays } from '@/lib/member/due-plan';
import { checkCheckoutAction } from '@/app/packs/[id]/apply/check-actions';
import type { CheckoutCheckInput, CheckoutStatus } from '@/lib/member/checkout-status';
import { BlockImplicitSubmit, ConfirmPanel, DayNotice, LostCheck } from './checkout';
import { useSeoulToday } from './useSeoulToday';
import ui from '../ui.module.css';
import { useHydrated } from '../useHydrated';
import { chargeHref, singleFillQuery, withQuery, type SingleFill } from '@/lib/member/return-fill';
import styles from './apply.module.css';

export interface ApplyFormProps {
  packId: string;
  areaIds: string[];
  /** 확정 요약 첫 줄 (‘화장실 구석 청소 · 2곳’) */
  title: string;
  /** 서버에서 계산한 한국 날짜 (화면과 서버가 같은 날을 쓰게) */
  today: ISODate;
  weekend: ISODate;
  defaultCycle: number | null;
  /** 11-2C-2A: 적용 조건(구매 내용 확인의 ‘대상’에 팩명과 함께) */
  conditionLabel?: string;
  /** 11-2C: 고른 부위 이름(확정 요약에 그대로 보여 준다) */
  areaNames?: string[];
  cancelHref: string;
  /** 10회차 유료: 가격(P)과 지금 잔액. 무료면 price 0, balance null */
  price: number;
  balance: number | null;
  /** 저장 액션(기본은 실제 서버 액션). 로컬 대체 처리기 검증에서만 바꾼다 */
  action?: ApplyAction;
  /** 응답을 받지 못했을 때 처리 여부 조회(기본은 실제 서버 액션, 읽기만) */
  checkAction?: (input: CheckoutCheckInput) => Promise<CheckoutStatus>;
  /** 11-3B: 충전하고 돌아왔을 때 주소에 실려 온 입력(다시 검증·다시 확정해야 저장) */
  prefill?: SingleFill | null;
}

export type ApplyAction = (prev: ApplyState, formData: FormData) => Promise<ApplyState>;


/**
 * 연결이 끊겨 서버 응답을 받지 못하면(7회차 회귀 확인에서 발견) 앱 오류 화면 대신 같은 폼에 안내하고 입력을 남긴다.
 * 저장 성공·로그인 이동은 리디렉션 오류로 오므로 그대로 다시 던진다(unstable_rethrow).
 * 같은 루틴은 DB에서 하나라, 실제로 저장된 뒤 응답만 잃었어도 다시 누르면 저장된 구성으로 간다.
 */
async function submitApply(run: ApplyAction, prev: ApplyState, formData: FormData): Promise<ApplyState> {
  try {
    return await run(prev, formData);
  } catch (error) {
    unstable_rethrow(error);
    // 11-2C-2A 보완: 바로 다시 요청하지 않고, 화면이 처리 여부부터 확인한다(LostCheck)
    return { values: applyValuesFrom(formData), lost: true };
  }
}

/** 오류 칸 안에서 포커스를 받을 입력: 날짜 입력 → 선택된 칩 → 첫 입력 */
function focusTarget(box: Element | null): HTMLElement | null {
  if (!box) return null;
  return box.querySelector<HTMLElement>('input[type="date"], input[name="cycle"]')
    ?? box.querySelector<HTMLElement>('input:checked')
    ?? box.querySelector<HTMLElement>('input:not([type="hidden"])');
}

function choiceOf(value: string, today: ISODate, weekend: ISODate): DueChoice {
  if (value === today) return 'today';
  return value === weekend ? 'weekend' : 'custom';
}

/**
 * U04 일정 등록: 첫 예정일 → 반복 주기 → (선택) 마지막 청소일로 계산 → 확정 요약 → 버튼.
 * 11-2C-2A: 입력과 확정을 나눈다. 입력란의 Enter로는 아무것도 저장하지 않고(BlockImplicitSubmit), 무료는 ‘내 일정에 추가’ 버튼 한 번,
 * 유료는 ‘구매 내용 확인’ → 확인 영역(제목에 포커스) → ‘…로 구매하고 일정 1개 추가’로만 액션을 부른다.
 * form action은 쓰지 않는다 — React 19는 action 제출 뒤 폼을 초기화해 라디오 표시가 상태와 어긋난다(9회차 M02).
 */
export function ApplyForm(props: ApplyFormProps) {
  const { packId, areaIds, today, defaultCycle, price } = props;
  const initial: ApplyState = {
    values: props.prefill
      ? { ...props.prefill, dueTouched: '1' }
      : { firstDue: today, cycle: defaultCycle ? String(defaultCycle) : '', lastDone: '' },
  };
  const run = props.action ?? applyScheduleAction;
  const [state, action, pending] = useActionState((prev: ApplyState, data: FormData) => submitApply(run, prev, data), initial);
  const ready = useHydrated();
  const balance = state.balance ?? props.balance;
  const short = price > 0 && balance !== null && balance < price;
  const formRef = useRef<HTMLFormElement>(null);
  // 응답 유실 뒤 기록이 보이지 않아 사용자가 ‘입력으로 돌아가기’를 고르면 입력으로(같은 응답 상태 기준)
  const [lostNone, setLostNone] = useState<ApplyState | null>(null);
  // 입력으로 돌아오면 안내 문구로 포커스(한 번)
  const lostMsg = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.lost && lostNone === state) lostMsg.current?.focus();
  }, [lostNone, state]);
  const showLost = Boolean(state.lost) && lostNone !== state;
  const checkInput: CheckoutCheckInput = { kind: price > 0 ? 'single' : 'free', packId };
  const check = props.checkAction ?? checkCheckoutAction;
  // 같은 요청을 두 번 보내지 않게(중복 클릭·키 반복). 응답이 오면(state가 바뀌면) 풀린다
  const sending = useRef<ApplyState | null>(null);
  const execute = (data: FormData) => {
    if (!ready || pending || short || sending.current === state) return;
    sending.current = state;
    startTransition(() => action(data));
  };
  // 저장이 칸 오류로 돌아오면 첫 오류 칸으로 포커스 (오류 문구는 aria-describedby로 함께 읽힘)
  useEffect(() => {
    const field = firstErrorField(state.errors);
    if (field) focusTarget(formRef.current?.querySelector(`[data-field="${field}"]`) ?? null)?.focus();
  }, [state]);
  return (
    // 제출 이벤트로는 아무것도 하지 않는다(버튼이 직접 실행)
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} className={styles.form} noValidate>
      <BlockImplicitSubmit />
      <input type="hidden" name="packId" value={packId} />
      {areaIds.map((id) => (
        <input key={id} type="hidden" name="areaIds" value={id} />
      ))}
      {state.formError && (
        <p className={styles.formError} role="alert">
          {state.formError}
        </p>
      )}
      {showLost && <LostCheck paid={price > 0} check={() => check(checkInput)} onBack={() => setLostNone(state)} />}
      {state.lost && !showLost && (
        <p className={styles.formError} role="status" tabIndex={-1} ref={lostMsg}>
          {price > 0 ? '구매 기록이 확인되지 않은 상태예요.' : '저장 기록이 확인되지 않은 상태예요.'} 입력은 그대로예요. {price > 0 ? '다시 확정하면 이미 처리됐는지 먼저 보고, 두 번 차감하지 않아요.' : '다시 추가해도 같은 일정이 두 번 생기지 않아요.'}
        </p>
      )}
      {/* 실패 후에는 서버가 돌려준 입력으로 다시 마운트(확인 단계도 처음부터). 처리 여부 확인 중에는 입력을 숨긴다 */}
      <ApplyFields
        hidden={showLost}
        key={JSON.stringify(state)}
        {...props}
        balance={balance}
        state={state}
        restored={Boolean(props.prefill) || (state !== initial && JSON.stringify(state) !== JSON.stringify(initial))}
        control={{ pending, ready, short, formRef, execute }}
      />
    </form>
  );
}

/** 11-2C: 기본 주기가 없는 팩(화장실 구석 청소)에서 바로 고를 수 있는 주기 */
const CYCLE_SHORTCUTS = [7, 14, 30] as const;

interface Control {
  pending: boolean;
  ready: boolean;
  short: boolean;
  formRef: RefObject<HTMLFormElement | null>;
  execute: (data: FormData) => void;
}

function ApplyFields({
  packId,
  areaIds,
  title,
  conditionLabel,
  today,
  state,
  restored,
  price,
  balance,
  defaultCycle,
  areaNames = [],
  cancelHref,
  control,
  hidden = false,
}: ApplyFormProps & { state: ApplyState; restored: boolean; control: Control; hidden?: boolean }) {
  const clock = useSeoulToday(today);
  // 첫 예정일·주기·마지막 청소일·방식을 한 상태로(칩·요약·제출값이 같은 값). 오류 뒤에는 보낸 값 그대로 복원
  const [due, dispatch] = useReducer(dueReducer, state.values, (v) => initialDue(v, daysFor(today), restored));
  const { firstDue, cycle, lastDone, days } = due;
  // ‘오늘’·‘이번 주말’을 누르는 순간 한국 날짜를 다시 확인한다
  const pick = (kind: DueChoice) => {
    if (kind === 'custom') return dispatch({ type: 'custom' });
    dispatch({ type: kind, days: daysFor(clock.check()) });
  };
  // 서버 오류·확인 전 검사 오류는 해당 칸을 고치기 시작하면 지운다
  const [edited, setEdited] = useState<Partial<Record<keyof ApplyErrors, boolean>>>({});
  const [reviewErrors, setReviewErrors] = useState<ApplyErrors>({});
  const serverErrors: ApplyErrors = Object.fromEntries(
    Object.entries({ ...state.errors, ...reviewErrors }).filter(([k]) => !edited[k as keyof ApplyErrors]),
  );
  const live = liveProblems(due);
  const errors: ApplyErrors = { ...serverErrors, firstDue: serverErrors.firstDue ?? live.firstDue ?? undefined, lastDone: serverErrors.lastDone ?? live.lastDone ?? undefined };
  const touch = (field: keyof ApplyErrors) => {
    setEdited((prev) => ({ ...prev, [field]: true }));
    setReviewErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== field)));
  };
  const cycleNum = validCycle(cycle);
  const cycleOk = cycleNum !== null;
  const pendingCalc = calcPending(due);
  const dateOk = isISODate(firstDue) && !errors.firstDue && !pendingCalc;
  // 마지막 청소일 칸에 오류가 있으면 이전 계산값 기준의 밀림 안내를 띄우지 않는다
  const late = errors.lastDone ? 0 : overdueDays(due);
  const mode = modeLabel(due);
  const paid = price > 0;

  // 유료: 입력 → 구매 내용 확인 → 최종 확정. 확인 영역은 지금 입력의 사본(snapshot)으로 실행한다
  const [stage, setStage] = useState<{ step: 'edit' } | { step: 'confirm'; snapshot: FormData }>({ step: 'edit' });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    // 가격이 바뀌어 확인을 버린 경우에는 제목이 없어 아무것도 하지 않는다
    if (stage.step === 'confirm') headingRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      focusTarget(editRef.current?.querySelector('[data-field="firstDue"]') ?? null)?.focus();
    }
  }, [stage]);
  const formData = () => (control.formRef.current ? new FormData(control.formRef.current) : null);
  const review = () => {
    const found = fieldErrors({ firstDue, cycle, lastDone }, clock.check());
    if (Object.keys(found).length > 0) {
      setReviewErrors(found);
      setEdited({});
      const field = firstErrorField(found);
      // 오류 문구가 그려진 뒤 첫 오류 칸으로
      window.requestAnimationFrame(() => focusTarget(editRef.current?.querySelector(`[data-field="${field}"]`) ?? null)?.focus());
      return;
    }
    const data = formData();
    if (data) setStage({ step: 'confirm', snapshot: data });
  };
  // 확인 뒤 가격이 바뀌면(서버 다시 읽기) 확인을 버리고 입력으로 돌아온다
  const snapshotPrice = stage.step === 'confirm' ? Number(stage.snapshot.get('expectedPrice')) : price;
  const stale = stage.step === 'confirm' && snapshotPrice !== price;
  const confirming = stage.step === 'confirm' && !stale;
  const remain = balance !== null ? balance - price : null;
  // 자정이 지나면 칩 기준을 바꾼다. 건드리지 않은 처음 기본값만 새 오늘로(구매 확인 중에는 옮기지 않음)
  useEffect(() => {
    if (clock.today !== due.days.today) dispatch({ type: 'rollover', days: daysFor(clock.today), moveDefault: !confirming });
  }, [clock.today, due.days.today, confirming]);

  return (
    <div hidden={hidden} className={styles.editArea}>
      <DayNotice rendered={clock.rendered} today={clock.today} skew={clock.skew} />
      {stale && (
        <p className={styles.formError} role="alert">
          확인한 뒤 가격이 {pointsText(snapshotPrice)}에서 {pointsText(price)}로 바뀌었어요. 차감하지 않았어요. 바뀐 내용을 다시 확인해 주세요.
        </p>
      )}
      {/* 확인 중에는 입력을 숨긴다(값·열림·계산 방식은 그대로 남아 ‘수정하기’로 돌아온다) */}
      <div ref={editRef} hidden={confirming} className={styles.editArea}>
        {/* 오류 뒤 복원용(폼 전용, 저장에는 쓰지 않음) */}
        <input type="hidden" name="dueMode" value={due.mode} />
        <input type="hidden" name="dueCustom" value={due.customOpen ? '1' : ''} />
        <input type="hidden" name="dueTouched" value={due.touched ? '1' : '0'} />
        {/* 확인 화면에 보인 가격 = DB가 비교하는 가격(확인 사본에 함께 담긴다) */}
        {paid && <input type="hidden" name="expectedPrice" value={price} />}
        {errors.areas && <p className={styles.formError} role="alert">{errors.areas}</p>}
        <DueField
          value={firstDue}
          today={days.today}
          weekend={days.weekend}
          error={errors.firstDue}
          choice={dueChoice(due)}
          onPick={(kind) => (touch('firstDue'), pick(kind))}
          onChange={(v) => (touch('firstDue'), dispatch({ type: 'customDate', value: v }))}
        />
        <CycleField
          value={cycle}
          error={errors.cycle}
          onChange={(v) => (touch('cycle'), dispatch({ type: 'cycle', value: v }))}
          shortcuts={defaultCycle ? undefined : CYCLE_SHORTCUTS}
          hint={defaultCycle ? `이 팩의 기본 주기는 ${defaultCycle}일이에요. 바꿀 수 있어요.` : '7일·14일·30일 중 고르거나 직접 입력하세요.'}
        />
        <LastDoneField
          value={lastDone}
          today={days.today}
          error={errors.lastDone}
          cycleOk={cycleOk}
          hint={calcHint(due)}
          pendingCalc={pendingCalc}
          onPin={() => (touch('firstDue'), dispatch({ type: 'pin' }))}
          onChange={(v) => (touch('lastDone'), dispatch({ type: 'lastDone', value: v }))}
        />
        <section className={styles.summary} aria-label="확정 요약">
          <p className={styles.summaryTitle}>{title}</p>
          {areaNames.length > 0 && <p className={styles.summaryAreas}>고른 곳 · {areaNames.join(', ')}</p>}
          <p>
            {pendingCalc ? '첫 예정일 · 마지막 청소일을 고치면 다시 계산해요' : dateOk ? `${dayText(firstDue, days.today)} 시작` : '첫 예정일을 골라 주세요'} ·{' '}
            {cycleOk ? `${cycleNum}일마다` : '주기를 적어 주세요'}
            {dateOk && mode && <span className={styles.summaryMode}> · {mode}</span>}
          </p>
          {late > 0 && !pendingCalc && (
            <p className={styles.summaryLate}>
              저장하면 {late}일 밀린 청소로 보여요.{' '}
              <button type="button" className={styles.linkButton} onClick={() => (touch('firstDue'), pick('today'))}>
                오늘부터 시작
              </button>
            </p>
          )}
          {paid && balance !== null ? (
            <p className={styles.summaryMeta}>
              보유 {pointsText(balance)} → 사용 {pointsText(price)} → 남음 {remain !== null && remain >= 0 ? pointsText(remain) : '부족'} · 새 일정 1개
            </p>
          ) : (
            <p className={styles.summaryMeta}>무료 · 새 일정 1개</p>
          )}
        </section>
        {control.short && (
          <p className={styles.formError} role="alert">
            {pointsText(price)}가 필요해요. 지금 {pointsText(balance ?? 0)}라 {pointsText(price - (balance ?? 0))}가 부족해요. 충전하고 돌아오면 입력한 날짜·주기가 그대로 남아 있어요.
          </p>
        )}
        <div className={styles.actions}>
          {control.short && (
            <Link
              className={ui.button}
              href={chargeHref(
                withQuery(applyPath(packId, areaIds), singleFillQuery({ firstDue, cycle, lastDone, dueMode: due.mode })),
                price - (balance ?? 0),
              )}
            >
              {pointsText(price - (balance ?? 0))} 충전하러 가기
            </Link>
          )}
          {paid ? (
            <button type="button" className={`${ui.button} ${styles.submit}`} onClick={review} disabled={control.short || !control.ready}>
              구매 내용 확인
            </button>
          ) : (
            <button
              type="button"
              className={`${ui.button} ${ui.key} ${styles.submit}`}
              onClick={() => {
                const data = formData();
                if (data) control.execute(data);
              }}
              disabled={control.pending || !control.ready}
              aria-busy={control.pending}
            >
              {control.pending ? '추가하는 중…' : '내 일정에 추가'}
            </button>
          )}
          <Link href={cancelHref} className={styles.cancel}>
            취소
          </Link>
        </div>
        <p className={styles.footnote}>오늘 {monthDay(days.today)} 기준 · 한국 날짜</p>
      </div>
      {confirming && stage.step === 'confirm' && (
        <SingleConfirm
          snapshot={stage.snapshot}
          title={conditionLabel ? `${title} · ${conditionLabel}` : title}
          areaNames={areaNames}
          today={days.today}
          balance={balance}
          headingRef={headingRef}
          pending={control.pending}
          disabled={control.short || !control.ready}
          onEdit={() => {
            returnFocus.current = true;
            setStage({ step: 'edit' });
          }}
          onConfirm={() => control.execute(stage.snapshot)}
        />
      )}
    </div>
  );
}

/**
 * 단일 구매 확인: 표시하는 날짜·주기·가격을 모두 확인 사본(snapshot)에서 읽는다 — 최종 확정이 보내는 값과 같은 출처.
 */
function SingleConfirm({
  snapshot,
  title,
  areaNames,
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
  areaNames: string[];
  today: ISODate;
  balance: number | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  pending: boolean;
  disabled: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  const firstDue = String(snapshot.get('firstDue') ?? '');
  const cycle = String(snapshot.get('cycle') ?? '');
  const price = Number(snapshot.get('expectedPrice'));
  const late = isISODate(firstDue) ? Math.max(0, diffDays(firstDue, today)) : 0;
  return (
    <ConfirmPanel
      headingRef={headingRef}
      rows={[
        { label: '대상', value: title },
        {
          label: '일정',
          value: (
            <>
              {dayText(firstDue, today)} ({weekdayKo(firstDue)}) 시작 · {cycle}일마다 · 새 일정 1개
              {areaNames.length > 0 && <span className={styles.confirmSub}>고른 곳 · {areaNames.join(', ')}</span>}
              {late > 0 && <span className={styles.confirmSub}>저장하면 {late}일 밀린 청소로 보여요</span>}
            </>
          ),
        },
        { label: '금액', value: `보유 ${pointsText(balance ?? 0)} → 사용 ${pointsText(price)} → 남음 ${pointsText((balance ?? 0) - price)}` },
        { label: '조건', value: '모의 포인트 사용 · 실제 결제 없음' },
      ]}
      confirmLabel={`${pointsText(price)}로 구매하고 일정 1개 추가`}
      pendingLabel="구매하는 중…"
      pending={pending}
      disabled={disabled}
      onEdit={onEdit}
      onConfirm={onConfirm}
    />
  );
}

interface DueProps {
  value: string;
  today: ISODate;
  weekend: ISODate;
  error?: string;
  onChange: (v: string) => void;
  /** 11-2C 보완: 바깥에서 정한 칩 표시와 칩 누름(무료·유료 단일 폼). 없으면 값에서 정한다(묶음) */
  choice?: DueChoice;
  onPick?: (kind: DueChoice) => void;
  /** 11-2C-2A 묶음: ‘오늘’·‘이번 주말’을 누르는 순간의 한국 날짜 기준(자정이 지난 탭) */
  resolveDays?: () => DueDays;
  /** 11회차 묶음: 루틴마다 같은 칸을 쓰려고 이름·제목·오류 위치 표시를 바꿀 수 있다 */
  name?: string;
  legend?: string;
  field?: string;
}

export function DueField({ value, today, weekend, error, onChange, choice, onPick, resolveDays, name = 'firstDue', legend = '첫 예정일', field = 'firstDue' }: DueProps) {
  const id = useId();
  // 묶음처럼 상태를 넘기지 않는 곳: ‘직접 선택’을 눌렀는지만 기억하고, 나머지 표시는 날짜 값에서 정한다(11-2C 보완)
  const [customOpen, setCustomOpen] = useState(choiceOf(value, today, weekend) === 'custom');
  const shown: DueChoice = choice ?? (customOpen ? 'custom' : choiceOf(value, today, weekend));
  const pick = (next: DueChoice) => {
    if (onPick) return onPick(next);
    setCustomOpen(next === 'custom');
    const now = resolveDays?.() ?? { today, weekend };
    if (next === 'today') onChange(now.today);
    if (next === 'weekend') onChange(now.weekend);
  };
  return (
    <fieldset className={styles.field} data-field={field} aria-describedby={error ? `${id}-err` : undefined}>
      <legend>{legend}</legend>
      <div className={styles.chips}>
        <Chip label={`오늘 · ${monthDay(today)}`} checked={shown === 'today'} name={`${id}-c`} onSelect={() => pick('today')} />
        {weekend !== today && (
          <Chip label={`이번 주말 · ${monthDay(weekend)}`} checked={shown === 'weekend'} name={`${id}-c`} onSelect={() => pick('weekend')} />
        )}
        <Chip label="직접 선택" checked={shown === 'custom'} name={`${id}-c`} onSelect={() => pick('custom')} />
      </div>
      {shown === 'custom' && (
        <input
          type="date"
          className={styles.input}
          aria-label={`${legend} 직접 선택`}
          min={dateBounds(today).min}
          max={dateBounds(today).max}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <input type="hidden" name={name} value={value} />
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </fieldset>
  );
}

function Chip({ label, checked, name, onSelect }: { label: string; checked: boolean; name: string; onSelect: () => void }) {
  return (
    <label className={styles.chip} data-checked={checked}>
      {/* 11-2C-2A 보완: 이미 선택된 칩을 다시 눌러도(포인터·Space) 그 날짜를 정한 것으로 받는다 — 라디오는 이때 change가 없어 click으로 받는다.
          방향키 선택도 click을 보낸다 */}
      <input type="radio" name={name} checked={checked} onClick={onSelect} onChange={() => undefined} />
      {label}
    </label>
  );
}

interface CycleProps {
  value: string;
  error?: string;
  onChange: (v: string) => void;
  name?: string;
  label?: string;
  field?: string;
  hint?: string;
  /** 11-2C: 누르면 칸을 채우는 주기 바로가기(일). 없으면 입력 칸만 */
  shortcuts?: readonly number[];
}

export function CycleField({ value, error, onChange, name = 'cycle', label = '반복 주기', field = 'cycle', hint, shortcuts }: CycleProps) {
  const id = useId();
  return (
    <div className={styles.field} data-field={field}>
      <label htmlFor={id}>{label}</label>
      {/* 11-2C: 바로가기(7·14·30일)와 직접 입력을 한 줄에 — 좁은 화면에서도 확정 버튼이 첫 화면에 남게 */}
      <div className={shortcuts?.length ? `${styles.cycleRow} ${styles.cycleWithShortcuts}` : styles.cycleRow}>
        {shortcuts && shortcuts.length > 0 && (
          <span className={styles.chips} role="group" aria-label={`${label} 바로 고르기`}>
            {shortcuts.map((days) => (
              <button
                key={days}
                type="button"
                className={`${styles.chip} ${styles.chipSmall}`}
                data-checked={value === String(days)}
                aria-pressed={value === String(days)}
                aria-label={`${days}일마다`}
                onClick={() => onChange(String(days))}
              >
                {days}일
              </button>
            ))}
          </span>
        )}
        <span className={styles.cycleInputWrap}>
          <input
            id={id}
            name={name}
            inputMode="numeric"
            className={`${styles.input} ${styles.cycleInput}`}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
          />
          <span>일마다</span>
        </span>
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        {hint ?? `${CYCLE_MIN}–${CYCLE_MAX}일. 팩에 기본 주기가 있으면 미리 채워 두었어요.`}
      </p>
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </div>
  );
}

interface LastProps {
  value: string;
  today: ISODate;
  error?: string;
  cycleOk: boolean;
  /** 계산이 적용됐을 때만: ‘11월 25일 + 7일 → 12월 2일 시작’ */
  hint: string | null;
  /** 계산 중에만: 첫 날짜 고정(이후 주기 변경은 반복 간격에만) */
  onPin: () => void;
  /** 마지막 청소일이 범위 밖이라 계산을 보류한 상태 */
  pendingCalc: boolean;
  onChange: (v: string) => void;
}

function LastDoneField({ value, today, error, cycleOk, hint, pendingCalc, onPin, onChange }: LastProps) {
  const id = useId();
  return (
    <details className={styles.optional} data-field="lastDone" open={Boolean(value || error)}>
      <summary>선택 · 마지막 청소일로 계산</summary>
      <label htmlFor={id}>마지막으로 청소한 날</label>
      <input
        id={id}
        type="date"
        name="lastDone"
        min={dateBounds(today).min}
        max={today}
        className={styles.input}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && (
        <div className={styles.calcRow}>
          <p className={styles.calcResult} role="status">
            {hint}
          </p>
          <button type="button" className={styles.pinButton} onClick={onPin}>
            첫 날짜 고정
          </button>
          <p className={styles.pinHint}>주기를 바꿔도 첫 날짜는 그대로예요.</p>
        </div>
      )}
      {pendingCalc && <p className={styles.hint}>마지막 청소일을 고치면 다시 계산해요.</p>}
      <p id={`${id}-hint`} className={styles.hint}>
        {cycleOk ? '‘마지막 청소일 + 주기’를 첫 예정일로 적용해요. 주기를 바꾸면 다시 계산하고, 고정하면 첫 예정일은 그대로 둬요.' : '주기를 고르면 첫 예정일을 계산해 드려요.'}
        {' '}{fullDate(dateBounds(today).min)}부터 오늘까지 고를 수 있어요.
        {' '}날짜 계산에만 쓰고 완료 기록으로 남기지 않아요.
      </p>
      {error && <p id={`${id}-err`} className={styles.error}>{error}</p>}
    </details>
  );
}

