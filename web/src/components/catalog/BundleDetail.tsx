import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  bundleApplyHref,
  bundleRoutineIds,
  bundleStepsFor,
  DAY_LABELS,
  DEVICE_LABELS,
  DEVICES,
  mergeShoppingList,
  otherDevice,
  parseDevice,
  type BundleStep,
  type Device,
  type ShoppingLine,
} from '@/lib/catalog/bundle';
import { getBundleParts, getPack, resolveCatalogSource, type BundleParts } from '@/lib/catalog/catalog';
import type { PackDetail } from '@/lib/catalog/types';
import { getMyPurchase } from '@/lib/member/purchases';
import { listMySchedules } from '@/lib/member/schedules';
import ui from '../ui.module.css';
import styles from './catalog.module.css';
import b from './bundle.module.css';
import { BundlePreview, type DeviceOption } from './BundlePreview';
import { SourceText } from './SourceText';

interface Props {
  pack: PackDetail;
  viewer: SupabaseClient | null;
  signedIn: boolean;
  deviceParam: string | string[] | undefined;
  restored: boolean;
}

/** 구성 루틴(모두 승인된 무료 팩)의 상세. 준비물 합치기·개수에만 서버에서 쓴다 */
async function loadRoutines(ids: readonly string[]): Promise<PackDetail[] | null> {
  const results = await Promise.all(ids.map((id) => getPack(id)));
  const packs = results.map((r) => (r.ok ? r.data : null));
  return packs.every((p): p is PackDetail => p !== null) ? packs : null;
}

const shoppingFor = (parts: BundleParts, routines: readonly PackDetail[], device: Device): ShoppingLine[] =>
  mergeShoppingList(
    bundleRoutineIds(parts.items, device).map((id) => {
      const p = routines.find((r) => r.id === id)!;
      return { title: p.title, supplies: p.supplies.map((l) => l.supply) };
    }),
  );

/**
 * U03 묶음 상세. 비구매: 기기 선택 미리보기(구성·개수만). 구매자: 선택 기기·통합 장보기·주말 작업 순서·각 일정 링크.
 * 구매 여부는 DB가 정한다(작업 순서·출처는 구매자에게만 온다).
 */
export async function BundleDetail({ pack, viewer, signedIn, deviceParam, restored }: Props) {
  const source = resolveCatalogSource();
  const parts = await getBundleParts(pack.id, source, signedIn ? viewer : null);
  const allIds = parts.ok ? [...new Set(parts.data.items.map((i) => i.routineId))] : [];
  const routines = parts.ok && allIds.length > 0 ? await loadRoutines(allIds) : null;
  if (!parts.ok || !routines) {
    return (
      <div className={`${styles.stateBox} ${styles.stateError}`} role="alert">
        <p>묶음 구성을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
      </div>
    );
  }

  if (pack.access === 'preview' || !signedIn) {
    const options = Object.fromEntries(
      DEVICES.map((d) => [
        d,
        {
          routines: bundleRoutineIds(parts.data.items, d).map((id) => {
            const r = routines.find((x) => x.id === id)!;
            const item = parts.data.items.find((i) => i.routineId === id)!;
            return { id, title: r.title, conditionLabel: r.conditionLabel, cycleDays: r.cycleDays, byDevice: item.device !== null };
          }),
          supplyCount: shoppingFor(parts.data, routines, d).length,
        },
      ]),
    ) as Record<Device, DeviceOption>;
    return (
      <BundlePreview
        packId={pack.id}
        title={pack.title}
        price={pack.pricePoints}
        stepCount={pack.stepCount}
        previewSupplies={pack.previewSupplies}
        options={options}
        initialDevice={parseDevice(deviceParam)}
        signedIn={signedIn}
        restored={restored}
      />
    );
  }

  const [purchase, schedules] = await Promise.all([getMyPurchase(pack.id), listMySchedules()]);
  const device = purchase.ok ? parseDevice(purchase.data?.device) : null;
  if (!device || !schedules.ok) {
    return (
      <div className={`${styles.stateBox} ${styles.stateError}`} role="alert">
        <p>구매한 묶음 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
      </div>
    );
  }
  const mine = new Map(schedules.data.map((s) => [s.routineId, s.id]));
  return (
    <BundlePurchased
      pack={pack}
      device={device}
      shopping={shoppingFor(parts.data, routines, device)}
      steps={bundleStepsFor(parts.data.steps, device)}
      titles={new Map(routines.map((r) => [r.id, r.title]))}
      mine={mine}
      missing={bundleRoutineIds(parts.data.items, device).filter((id) => !mine.has(id)).length}
    />
  );
}

interface PurchasedProps {
  pack: PackDetail;
  device: Device;
  shopping: ShoppingLine[];
  steps: BundleStep[];
  titles: Map<string, string>;
  /** 루틴 ID → 내 일정 ID */
  mine: Map<string, string>;
  /** 지금 기기 기준으로 내 일정에 없는 루틴 수 */
  missing: number;
}

/** 구매한 묶음: 선택 기기 → 통합 장보기 → 주말 작업 순서(각 단계에서 내 일정 U05로) → 구매한 팩 막대 */
function BundlePurchased({ pack, device, shopping, steps, titles, mine, missing }: PurchasedProps) {
  const other = otherDevice(device);
  const days = (['sat', 'sun'] as const).map((day) => ({ day, steps: steps.filter((s) => s.day === day) }));
  // 화면 번호는 토요일부터 이어서 매긴다(기기별로 빠진 단계 번호를 건너뛰지 않게)
  const order = days.flatMap((d) => d.steps).map((s) => s.stepNo);
  return (
    <>
      <div className={b.deviceLine}>
        <p>선택한 세탁기 · {DEVICE_LABELS[device]}</p>
        <Link className={b.routineLink} href={bundleApplyHref(pack.id, other, true)}>
          {DEVICE_LABELS[other]}로 바꿔 무료로 다시 적용 →
        </Link>
        {missing > 0 && (
          <Link className={b.routineLink} href={bundleApplyHref(pack.id, device, true)}>
            빠진 일정 {missing}개 무료로 다시 추가 →
          </Link>
        )}
      </div>
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="bundle-shopping">
          <h2 id="bundle-shopping">
            ① 장보기 한 목록 <span>{shopping.length}가지</span>
          </h2>
          <ul className={b.shopping}>
            {shopping.map(({ supply, usedBy }) => (
              <li key={supply.id}>
                <b>{supply.name}</b>
                <span className={b.usedBy}>쓰는 곳: {usedBy.join(' · ')}</span>
                <span className={b.shopMeta}>
                  {supply.purpose}
                  {supply.criteria && ` · 고르는 기준: ${supply.criteria}`}
                </span>
                {supply.shop && (
                  <a className={b.shopLink} href={supply.shop.url} target="_blank" rel="noopener noreferrer external">
                    구매처 보기 ↗<span className="sr-only"> ({supply.name}, {supply.shop.label}, 새 창에서 외부 판매처 열기)</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.panel} aria-labelledby="bundle-steps">
          <h2 id="bundle-steps">
            ② 주말 작업 순서 <span>{steps.length}단계</span>
          </h2>
          {days.map(({ day, steps: list }) => (
            <div key={day}>
              <h3 className={b.day}>{DAY_LABELS[day]}</h3>
              <ol className={b.steps}>
                {list.map((s) => {
                  const no = order.indexOf(s.stepNo) + 1;
                  const scheduleId = s.routineId ? mine.get(s.routineId) : undefined;
                  const title = s.routineId ? titles.get(s.routineId) : undefined;
                  return (
                    <li key={s.stepNo} className={b.step}>
                      <span className={b.stepNo}>{String(no).padStart(2, '0')}</span>
                      <div className={b.stepBody}>
                        <p>{s.body}</p>
                        {s.routineId && title && (
                          <Link className={b.routineLink} href={scheduleId ? `/schedule/${scheduleId}` : `/packs/${s.routineId}`}>
                            {scheduleId ? `내 일정 ‘${title}’ 열기 →` : `‘${title}’ 가이드 보기 →`}
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          <p className={styles.source}>체크와 완료는 각 일정에서 따로 해요. 출처: <SourceText source={pack.source ?? ''} /></p>
        </section>
      </div>
      <div className={styles.add} role="region" aria-label="구매한 팩">
        <p className={styles.addSummary}>
          <b>구매한 팩 · {pack.title}</b>
          <span>장보기와 작업 순서를 언제든 다시 볼 수 있어요. 일정은 내 일정에서 하나씩 관리해요.</span>
        </p>
        <Link className={`${ui.button} ${styles.addButton}`} href="/schedule">
          내 일정 보기
        </Link>
      </div>
    </>
  );
}
