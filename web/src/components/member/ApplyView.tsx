import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { bundleApplyHref, parseDevice } from '@/lib/catalog/bundle';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { normalizeAreaIds, parseAreaParam, selectionHref } from '@/lib/catalog/selection';
import type { PackDetail } from '@/lib/catalog/types';
import { todayInSeoul } from '@/lib/date';
import { applyHref, applyTitle, defaultCycle, monthDay, pointsText, weekendShortcut } from '@/lib/member/apply';
import { readSingleFill, type SingleFill } from '@/lib/member/return-fill';
import { getMyBalance, getMyPurchase } from '@/lib/member/purchases';
import { getMyScheduleByRoutine, type MemberSchedule } from '@/lib/member/schedules';
import { createServerSupabase, getSessionUser } from '@/lib/supabase/server';
import ui from '../ui.module.css';
import { ApplyForm } from './ApplyForm';
import { BundleApplyView } from './BundleApplyView';
import styles from './apply.module.css';

type Param = string | string[] | undefined;

const areaNames = (pack: PackDetail, ids: readonly string[]) =>
  pack.areas.filter((a) => ids.includes(a.id)).map((a) => a.name);

/**
 * U04 일정 등록 (회원 전용). 이미 담은 루틴이면 저장된 구성을 보여 준다 (R05).
 * 10회차 유료: 결제 전에는 요약과 본인 잔액만 읽는다(본문은 받지 않음). 확정은 구매 함수 한 번.
 */
export async function ApplyView({ id, areasParam, deviceParam, reapplyParam, query = {} }: { id: string; areasParam: Param; deviceParam?: Param; reapplyParam?: Param; query?: Record<string, Param> }) {
  const user = await getSessionUser();
  const raw = Array.isArray(areasParam) ? areasParam.join(',') : (areasParam ?? '');
  const device = parseDevice(deviceParam);
  if (!user) redirect(loginHref(device ? bundleApplyHref(id, device) : applyHref(id, raw ? raw.split(',') : [])));

  const packResult = await getPack(id, resolveCatalogSource(), await createServerSupabase());
  if (packResult.ok && packResult.data === null) notFound();
  if (!packResult.ok || !packResult.data) return <LoadError href={applyHref(id, raw ? raw.split(',') : [])} />;

  const pack = packResult.data;
  // 11회차 묶음: 기기·구성·부분 중복을 다루는 별도 화면
  if (pack.category === 'bundle') {
    return (
      <main className={ui.main}>
        <BundleApplyView pack={pack} deviceParam={deviceParam} reapplyParam={reapplyParam} fillParam={query.fill} />
      </main>
    );
  }
  const areaIds = parseAreaParam(pack, areasParam);
  const backHref = selectionHref(pack.id, areaIds);
  const paid = pack.pricePoints > 0;
  const [existing, balance, purchase] = await Promise.all([
    getMyScheduleByRoutine(pack.id),
    paid ? getMyBalance() : null,
    paid ? getMyPurchase(pack.id) : null,
  ]);
  if (!existing.ok || (balance && !balance.ok) || (purchase && !purchase.ok)) return <LoadError href={applyHref(pack.id, areaIds)} />;
  const bought = Boolean(purchase?.ok && purchase.data);

  return (
    <main className={ui.main}>
      {/* 뒤로 링크와 카드를 같은 폭으로 가운데에 둔다 */}
      <div className={styles.narrow}>
        <Link href={backHref} className={ui.back}>
          ← 팩 상세
        </Link>
        {existing.data ? (
          <SavedSchedule pack={pack} saved={existing.data} requested={areaIds} bought={bought} />
        ) : pack.areas.length > 0 && areaIds.length === 0 ? (
          <NeedAreas backHref={backHref} />
        ) : (
          <NewSchedule pack={pack} areaIds={areaIds} backHref={backHref} balance={balance?.ok ? balance.data : null} prefill={paid ? readSingleFill(query) : null} />
        )}
      </div>
    </main>
  );
}

function NewSchedule({ pack, areaIds, backHref, balance, prefill }: { pack: PackDetail; areaIds: string[]; backHref: string; balance: number | null; prefill: SingleFill | null }) {
  const today = todayInSeoul();
  const names = areaNames(pack, areaIds);
  const paid = pack.pricePoints > 0;
  return (
    <section className={styles.card} aria-labelledby="apply-title">
      <p className={styles.band}>{paid ? `일정과 가격 확인 · 유료 ${pointsText(pack.pricePoints)}` : '내 일정에 담기 · 무료'}</p>
      <div className={styles.head}>
        <h1 className={ui.h1} id="apply-title">
          {pack.title}
        </h1>
        {names.length > 0 && <p className={styles.areas}>고른 곳 {names.length}곳 · {names.join(', ')}</p>}
        {paid && <p className={styles.areas}>추가될 일정 1개 · 구매하면 전체 준비물 {pack.supplyCount}가지와 방법 {pack.stepCount}단계가 열려요</p>}
        {prefill && <p className={styles.hint} role="status">충전 전에 고른 날짜·주기를 불러왔어요. 가격과 잔액은 지금 기준으로 다시 확인했어요.</p>}
      </div>
      <ApplyForm
        packId={pack.id}
        conditionLabel={pack.conditionLabel}
        areaIds={areaIds}
        title={applyTitle(pack, areaIds.length)}
        today={today}
        weekend={weekendShortcut(today)}
        defaultCycle={defaultCycle(pack)}
        areaNames={names}
        cancelHref={backHref}
        price={pack.pricePoints}
        balance={paid ? balance : null}
        prefill={prefill}
      />
    </section>
  );
}

/** R05: 다시 담기 — 저장된 날짜·주기·부위를 보존하고 그대로 보여 준다 */
function SavedSchedule({ pack, saved, requested, bought }: { pack: PackDetail; saved: MemberSchedule; requested: string[]; bought: boolean }) {
  const savedIds = normalizeAreaIds(pack, saved.areaIds);
  const savedNames = areaNames(pack, savedIds);
  // 둘 다 팩 순서로 맞춘 뒤 비교한다 (DB 반환 순서와 무관)
  const differs = requested.length > 0 && requested.join(',') !== savedIds.join(',');
  return (
    <section className={styles.card} aria-labelledby="saved-title">
      <p className={styles.band}>{bought ? '구매한 팩 · 이미 내 일정에 있어요' : '이미 내 일정에 있어요'}</p>
      <div className={styles.saved}>
        <h1 className={ui.h1} id="saved-title">
          {pack.title}
        </h1>
        <dl>
          {savedNames.length > 0 && (
            <>
              <dt>고른 곳</dt>
              <dd>{savedNames.join(', ')}</dd>
            </>
          )}
          <dt>다음 예정일</dt>
          <dd>{monthDay(saved.nextDueDate)}</dd>
          <dt>반복 주기</dt>
          <dd>{saved.cycleDays}일마다</dd>
        </dl>
        {bought && <p className={styles.hint}>다시 구매하거나 차감하지 않아요. 날짜·주기·기록도 그대로 둬요.</p>}
        {differs && (
          <p className={styles.hint} role="status">
            이번에 고른 곳({areaNames(pack, requested).join(', ')})은 반영하지 않았어요. 저장된 구성과 날짜를 그대로 둬요.
          </p>
        )}
        {/* 11-2C 보완: 저장된 그 일정의 U05로 바로 */}
        <Link href={`/schedule/${saved.id}`} className={ui.button}>
          저장된 일정 열기
        </Link>
      </div>
    </section>
  );
}

function NeedAreas({ backHref }: { backHref: string }) {
  return (
    <section className={styles.card}>
      <p className={styles.band}>내 일정에 담기</p>
      <div className={styles.saved}>
        <h1 className={ui.h1}>청소할 곳을 먼저 골라 주세요</h1>
        <p>화장실 구석 청소는 집에 있는 곳을 한 곳 이상 골라야 담을 수 있어요.</p>
        <Link href={backHref} className={ui.button}>
          청소할 곳 고르기
        </Link>
      </div>
    </section>
  );
}

function LoadError({ href }: { href: string }) {
  return (
    <main className={ui.main}>
      <div className={`${ui.dashedBox} ${styles.narrow}`} role="alert">
        <h1 className={ui.h1}>등록 화면을 불러오지 못했어요</h1>
        <p>잠시 후 다시 시도해 주세요. 고르던 곳은 그대로 남아 있어요.</p>
        <a className={ui.button} href={href}>
          다시 시도
        </a>
      </div>
    </main>
  );
}
