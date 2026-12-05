import Link from 'next/link';
import {
  bundleApplyHref,
  bundleHref,
  DEVICE_LABELS,
  otherDevice,
  parseDevice,
  planBundle,
  planCountText,
  type BundlePlan,
  type Device,
} from '@/lib/catalog/bundle';
import { getBundleParts, getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import type { PackDetail, PackSummary } from '@/lib/catalog/types';
import { todayInSeoul, weekdayKo } from '@/lib/date';
import { monthDay, pointsText, weekendShortcut } from '@/lib/member/apply';
import { readBundleFill } from '@/lib/member/return-fill';
import { getMyBalance, getMyPurchase } from '@/lib/member/purchases';
import { listMySchedules } from '@/lib/member/schedules';
import { createServerSupabase } from '@/lib/supabase/server';
import ui from '../ui.module.css';
import { BundleApplyForm, type BundleRow } from './BundleApplyForm';
import styles from './apply.module.css';

type Param = string | string[] | undefined;

/**
 * 묶음 U04 (회원). 구성·내 일정·구매·잔액을 요청마다 다시 읽어 ‘새로 추가 / 이미 있음’을 나눈다.
 * - 기기를 고르지 않았으면 U03으로 되돌려 고르게 한다.
 * - 미구매 · 전부 보유: ‘내 일정 보기’ (구매 버튼 없음, 0P)
 * - 미구매 · 일부/0개 보유: 구매 폼(전체 가격은 DB 값, 11-3A부터 500P)
 * - 이미 구매: 저장된 결과 + ‘무료로 다시 적용’ 선택(reapply=1이면 0P 폼)
 */
export async function BundleApplyView({ pack, deviceParam, reapplyParam, fillParam }: { pack: PackDetail; deviceParam: Param; reapplyParam: Param; fillParam?: Param }) {
  const device = parseDevice(deviceParam);
  if (!device) return <NeedDevice pack={pack} />;

  const session = await createServerSupabase();
  const [parts, schedules, purchase, balance] = await Promise.all([
    getBundleParts(pack.id, resolveCatalogSource(), session),
    listMySchedules(),
    getMyPurchase(pack.id),
    getMyBalance(),
  ]);
  if (!parts.ok || !schedules.ok || !purchase.ok || !balance.ok) return <LoadError href={bundleApplyHref(pack.id, device)} />;
  const ids = [...new Set(parts.data.items.map((i) => i.routineId))];
  const routineResults = await Promise.all(ids.map((id) => getPack(id)));
  const routines = routineResults.map((r) => (r.ok ? r.data : null)).filter((p): p is PackDetail => p !== null);
  const owned = schedules.data.map((s) => ({ id: s.id, routineId: s.routineId, nextDueDate: s.nextDueDate, cycleDays: s.cycleDays }));
  const plan = planBundle(parts.data.items, device, routines, owned);
  if (!plan) return <LoadError href={bundleApplyHref(pack.id, device)} />;

  const bought = purchase.data !== null;
  const reapply = bought && (Array.isArray(reapplyParam) ? reapplyParam[0] : reapplyParam) === '1';
  const today = todayInSeoul();
  const rows: BundleRow[] = plan.rows.map(({ routine, owned: o }) => ({
    id: routine.id,
    title: routine.title,
    conditionLabel: routine.conditionLabel,
    defaultCycle: routine.cycleDays,
    owned: o ? { scheduleId: o.id, nextDueDate: o.nextDueDate, cycleDays: o.cycleDays } : null,
  }));
  const nothingNew = plan.newIds.length === 0;
  const band = reapply
    ? '무료로 다시 적용 · 0P'
    : bought
      ? '구매한 팩'
      : nothingNew
        ? '일정 확인 · 차감 없음'
        : `일정과 가격 확인 · 묶음 ${pointsText(pack.pricePoints)}`;

  return (
    <div className={styles.wide}>
      <Link href={bundleHref(pack.id, device)} className={ui.back}>
        ← 팩 상세
      </Link>
      <section className={styles.cardOpen} aria-labelledby="bundle-title">
        <p className={styles.band}>{band}</p>
        <div className={styles.head}>
          <h1 className={ui.h1} id="bundle-title">
            {pack.title}
          </h1>
          <p className={styles.areas}>
            {DEVICE_LABELS[device]} · {planCountText(plan)}
            {!bought && !nothingNew && ` · 묶음 전체 ${pointsText(pack.pricePoints)}`}
          </p>
          {!bought && plan.newIds.length > 0 && plan.keptCount > 0 && (
            <p className={styles.hint}>이미 있는 일정이 있어도 묶음 가격은 {pointsText(pack.pricePoints)} 그대로예요. 대신 장보기·주말 순서는 세 루틴 전체로 받아요.</p>
          )}
          {!bought && !reapply && Object.keys(readBundleFill(fillParam)).length > 0 && (
            <p className={styles.hint} role="status">충전 전에 고른 날짜·주기를 불러왔어요. 가격과 잔액은 지금 기준으로 다시 확인했어요.</p>
          )}
          {!bought && (
            <Link className={styles.cancel} href={bundleHref(pack.id, otherDevice(device))}>
              {DEVICE_LABELS[otherDevice(device)]}로 바꾸기
            </Link>
          )}
        </div>
        {plan.newIds.length === 0 ? (
          <AllExist plan={plan} rows={rows} bought={bought} packId={pack.id} />
        ) : bought && !reapply ? (
          <BoughtView plan={plan} packId={pack.id} device={device} />
        ) : (
          <BundleApplyForm
            packId={pack.id}
            title={pack.title}
            device={device}
            mode={reapply ? 'reapply' : 'buy'}
            rows={rows}
            newIds={plan.newIds}
            today={today}
            weekend={weekendShortcut(today)}
            price={reapply ? 0 : pack.pricePoints}
            balance={reapply ? null : balance.data}
            cancelHref={bundleHref(pack.id, device)}
            prefill={reapply ? undefined : readBundleFill(fillParam)}
            returnHref={bundleApplyHref(pack.id, device)}
          />
        )}
      </section>
    </div>
  );
}

const dayText = (d: string) => `${monthDay(d)} (${weekdayKo(d)})`;

function KeptList({ rows }: { rows: BundleRow[] }) {
  return (
    <ul className={styles.keptList}>
      {rows.map((r) => (
        <li key={r.id}>
          <b>{r.title}</b>
          <span>
            {r.owned ? `다음 ${dayText(r.owned.nextDueDate)} · ${r.owned.cycleDays}일마다` : '아직 내 일정에 없어요'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 세 일정이 모두 있으면: 차감 0P, 구매하지 않는다(미구매면 묶음 본문은 미리보기 그대로) */
function AllExist({ plan, rows, bought, packId }: { plan: BundlePlan; rows: BundleRow[]; bought: boolean; packId: string }) {
  return (
    <div className={styles.saved}>
      <p className={styles.summaryTitle} role="status">
        {bought ? `빠진 일정이 없어요 · ${DEVICE_LABELS[plan.device]} 기준 ${plan.rows.length}개 모두 있어요` : `세 일정이 모두 내 일정에 있어요 · 차감 0P`}
      </p>
      <KeptList rows={rows} />
      <p className={styles.hint}>
        {bought
          ? '새로 추가하거나 차감하지 않아요.'
          : '이미 다 담겨 있어 구매하지 않아도 돼요. 차감·구매 기록이 생기지 않고, 장보기 목록·주말 순서는 구매 전 미리보기로 남아요.'}
      </p>
      <Link href="/schedule" className={ui.button}>
        내 일정 보기
      </Link>
      {bought && (
        <Link href={`/packs/${packId}`} className={styles.cancel}>
          구매한 팩 보기
        </Link>
      )}
    </div>
  );
}

/** 이미 산 묶음에 다시 왔을 때: 다시 사거나 차감하지 않는다. 빠진 일정은 사용자가 고르면 무료로 다시 적용 */
function BoughtView({ plan, packId, device }: { plan: BundlePlan; packId: string; device: Device }) {
  const missing = plan.rows.filter((r) => !r.owned).map((r) => r.routine);
  return (
    <div className={styles.saved}>
      <p className={styles.summaryTitle} role="status">
        구매한 팩이에요 · 다시 사거나 차감하지 않아요
      </p>
      <p>
        {DEVICE_LABELS[device]} 기준으로 내 일정에 없는 루틴이 {missing.length}개 있어요: {missing.map((r: PackSummary) => r.title).join(', ')}
      </p>
      <Link href={bundleApplyHref(packId, device, true)} className={ui.button}>
        무료로 다시 적용 · 일정 {missing.length}개 추가 · 0P
      </Link>
      <Link href={`/packs/${packId}`} className={styles.cancel}>
        구매한 팩 보기
      </Link>
    </div>
  );
}

function NeedDevice({ pack }: { pack: PackDetail }) {
  return (
    <div className={styles.narrow}>
      <Link href={bundleHref(pack.id, null)} className={ui.back}>
        ← 팩 상세
      </Link>
      <section className={styles.card}>
        <p className={styles.band}>일정과 가격 확인</p>
        <div className={styles.saved}>
          <h1 className={ui.h1}>세탁기 종류를 먼저 골라 주세요</h1>
          <p>드럼과 통돌이에 따라 세탁조 루틴이 달라요. 고르지 않으면 구매할 수 없어요.</p>
          <Link href={bundleHref(pack.id, null)} className={ui.button}>
            세탁기 고르기
          </Link>
        </div>
      </section>
    </div>
  );
}

function LoadError({ href }: { href: string }) {
  return (
    <div className={`${ui.dashedBox} ${styles.narrow}`} role="alert">
      <h1 className={ui.h1}>등록 화면을 불러오지 못했어요</h1>
      <p>잠시 후 다시 시도해 주세요. 고른 세탁기는 주소에 그대로 남아 있어요.</p>
      <a className={ui.button} href={href}>
        다시 시도
      </a>
    </div>
  );
}

