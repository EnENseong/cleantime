import { withClient, type QueryResult } from '../supabase/session-query';

/**
 * 10회차 모의 포인트: 본인 잔액·본인 구매·제작자 본인 판매(C04). 모두 세션 클라이언트(RLS·DB 함수가 본인 확인).
 * 쓰기는 purchase_pack() 한 함수로만 한다(app/packs/[id]/apply/actions.ts).
 */

/** 지갑 행이 없으면 0P (지급 전 회원) */
export function getMyBalance(): Promise<QueryResult<number>> {
  return withClient('잔액 조회', async (c) => {
    const { data, error } = await c.from('member_wallets').select('balance').maybeSingle();
    if (error) throw new Error(error.message);
    return (data?.balance as number | undefined) ?? 0;
  });
}

export interface MyPurchase {
  id: string;
  packId: string;
  pricePoints: number;
  scheduleId: string | null;
  createdAt: string;
  /** 11회차 묶음: 지금 적용한 기기(단일 팩은 null) */
  device: string | null;
}

/** 이 팩을 샀으면 구매 1건, 아니면 null */
export function getMyPurchase(packId: string): Promise<QueryResult<MyPurchase | null>> {
  return withClient('구매 조회', async (c) => {
    const { data, error } = await c
      .from('purchases')
      .select('id,pack_id,price_points,schedule_id,created_at,device')
      .eq('pack_id', packId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data
      ? { id: data.id, packId: data.pack_id, pricePoints: data.price_points, scheduleId: data.schedule_id, createdAt: data.created_at, device: data.device }
      : null;
  });
}

export interface Sale {
  purchaseId: string;
  packId: string;
  packTitle: string;
  soldAt: string;
  pricePoints: number;
  feePoints: number;
  /** 판매 당시 기록한 제작자 몫(가격의 80%) */
  creatorPoints: number;
  /** 11-3A: 실제로 제작자 지갑에 들어간 포인트. 개편 전 판매는 기록만 있어 0 */
  creditedPoints: number;
}

export interface SalesSummary {
  count: number;
  price: number;
  fee: number;
  earning: number;
  /** 실제 지갑 적립 합계(earning과 다르면 개편 전 판매가 섞여 있다) */
  credited: number;
}

/** 판매 목록을 합계로 (순수 함수) */
export function summarizeSales(sales: readonly Sale[]): SalesSummary {
  return sales.reduce(
    (sum, s) => ({
      count: sum.count + 1,
      price: sum.price + s.pricePoints,
      fee: sum.fee + s.feePoints,
      earning: sum.earning + s.creatorPoints,
      credited: sum.credited + s.creditedPoints,
    }),
    { count: 0, price: 0, fee: 0, earning: 0, credited: 0 },
  );
}

interface SaleRow {
  purchase_id: string;
  pack_id: string;
  pack_title: string;
  sold_at: string;
  price_points: number;
  fee_points: number;
  creator_points: number;
  /** 11-3A 마이그레이션 전 DB에는 없다(그때는 0으로 읽는다) */
  credited_points?: number | null;
}

/** C04: 본인이 원 제작자인 판매, 최신순(DB가 정렬). 구매자 정보는 받지 않는다 */
export function listMySales(): Promise<QueryResult<Sale[]>> {
  return withClient('판매 내역 조회', async (c) => {
    const { data, error } = await c.rpc('my_sales');
    if (error) throw new Error(error.message);
    return ((data ?? []) as SaleRow[]).map((r) => ({
      purchaseId: r.purchase_id,
      packId: r.pack_id,
      packTitle: r.pack_title,
      soldAt: r.sold_at,
      pricePoints: r.price_points,
      feePoints: r.fee_points,
      creatorPoints: r.creator_points,
      creditedPoints: r.credited_points ?? 0,
    }));
  });
}

export type PurchaseOutcome =
  | { status: 'purchased' | 'exists'; purchaseId: string; scheduleId: string | null; balance: number }
  | { status: 'schedule_exists'; scheduleId: string; balance: number }
  | { status: 'insufficient'; balance: number; price: number; shortfall: number }
  /** 11-2C-2A 보완: 확인한 가격과 지금 가격이 다름(차감 없음) */
  | { status: 'price_changed'; price: number }
  | { status: 'refused'; reason: string };

/** DB가 거절 사유로 올리는 오류(raise) — 화면 안내로 바꾼다. 그 밖의 오류는 실패로 */
const REFUSALS = ['pack_unavailable', 'own_pack', 'invalid_cycle', 'invalid_date'];

/**
 * 구매 확정: 차감·구매(가격·수수료·제작자 보존)·원장·일정을 DB 함수 한 번(한 트랜잭션)으로.
 * 잔액·소유자는 DB가 정하고, 요청에는 팩 ID·첫 예정일·주기와 화면이 확인한 가격을 보낸다.
 * 확인 가격이 지금 가격과 다르면 price_changed(차감 없음). 같은 팩 재요청은 exists(재차감 없음, 가격 비교보다 먼저).
 */
export function purchasePack(packId: string, firstDue: string, cycleDays: number, expectedPrice: number): Promise<QueryResult<PurchaseOutcome>> {
  return withClient('구매 확정', async (c) => {
    const { data, error } = await c.rpc('purchase_pack', {
      p_pack_id: packId,
      p_first_due_date: firstDue,
      p_cycle_days: cycleDays,
      p_expected_price: expectedPrice,
    });
    if (error) {
      if (REFUSALS.includes(error.message)) return { status: 'refused', reason: error.message };
      throw new Error(error.message);
    }
    const out = data as Record<string, unknown> | null;
    switch (out?.status) {
      case 'purchased':
      case 'exists':
        return { status: out.status, purchaseId: String(out.purchase_id), scheduleId: (out.schedule_id as string | null) ?? null, balance: Number(out.balance) };
      case 'schedule_exists':
        return { status: 'schedule_exists', scheduleId: String(out.schedule_id), balance: Number(out.balance) };
      case 'insufficient':
        return { status: 'insufficient', balance: Number(out.balance), price: Number(out.price), shortfall: Number(out.shortfall) };
      case 'price_changed':
        return { status: 'price_changed', price: Number(out.price) };
      default:
        throw new Error('구매 결과 형식이 올바르지 않음');
    }
  });
}

/** 11회차: 묶음 구매가 가리키는 일정(added 새로 추가 · kept 이미 있던 일정 · reapplied 무료 재적용) */
export interface PurchaseLink {
  routineId: string;
  scheduleId: string | null;
  link: 'added' | 'kept' | 'reapplied';
  device: string | null;
  createdAt: string;
}

export function listPurchaseLinks(purchaseId: string): Promise<QueryResult<PurchaseLink[]>> {
  return withClient('구매 일정 연결 조회', async (c) => {
    const { data, error } = await c
      .from('purchase_schedules')
      .select('routine_id,schedule_id,link,device,created_at')
      .eq('purchase_id', purchaseId)
      .order('created_at');
    if (error) throw new Error(error.message);
    return ((data ?? []) as { routine_id: string; schedule_id: string | null; link: PurchaseLink['link']; device: string | null; created_at: string }[])
      .map((r) => ({ routineId: r.routine_id, scheduleId: r.schedule_id, link: r.link, device: r.device, createdAt: r.created_at }));
  });
}

/** 화면이 새 일정으로 보내는 값(루틴마다 첫 예정일·주기) */
export interface BundleItemInput {
  routineId: string;
  firstDue: string;
  cycleDays: number;
}

export type BundleOutcome =
  | { status: 'purchased' | 'reapplied'; addedCount: number; keptCount: number; balance: number | null }
  | { status: 'exists' | 'all_exist' | 'changed' }
  | { status: 'insufficient'; balance: number; price: number; shortfall: number }
  | { status: 'price_changed'; price: number }
  | { status: 'refused'; reason: string };

const BUNDLE_REFUSALS = ['pack_unavailable', 'own_pack', 'invalid_device', 'invalid_cycle', 'invalid_date', 'invalid_items', 'not_purchased'];

/**
 * 묶음 구매(purchase_bundle) 또는 구매한 묶음의 무료 재적용(reapply_bundle). DB 함수 한 번 = 한 트랜잭션.
 * expected: 화면이 ‘새로 추가’로 보여 준 루틴. DB가 다시 계산해 다르면 changed(쓰기 없음).
 * 저장 직전 다른 경로로 같은 루틴이 담기면 composition_changed → 전부 되돌리고 changed로 안내한다.
 */
export function submitBundle(
  mode: 'buy' | 'reapply',
  packId: string,
  device: string,
  expected: readonly string[],
  items: readonly BundleItemInput[],
  /** 구매(buy)에서 화면이 확인한 묶음 가격. 재적용은 0P라 보내지 않는다 */
  expectedPrice: number | null = null,
): Promise<QueryResult<BundleOutcome>> {
  return withClient(mode === 'buy' ? '묶음 구매' : '묶음 재적용', async (c) => {
    const base = {
      p_bundle: packId,
      p_device: device,
      p_expected: expected,
      p_items: items.map((i) => ({ routine_id: i.routineId, first_due: i.firstDue, cycle: String(i.cycleDays) })),
    };
    const { data, error } = await (mode === 'buy'
      ? c.rpc('purchase_bundle', { ...base, p_expected_price: expectedPrice })
      : c.rpc('reapply_bundle', base));
    if (error) {
      if (error.message === 'composition_changed') return { status: 'changed' };
      if (BUNDLE_REFUSALS.includes(error.message)) return { status: 'refused', reason: error.message };
      throw new Error(error.message);
    }
    return toBundleOutcome(data as Record<string, unknown> | null);
  });
}

/** DB 응답 → 화면 결과 (순수 함수) */
export function toBundleOutcome(out: Record<string, unknown> | null): BundleOutcome {
  const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  switch (out?.status) {
    case 'purchased':
    case 'reapplied':
      return {
        status: out.status,
        addedCount: count(out.added),
        keptCount: count(out.kept),
        balance: typeof out.balance === 'number' ? out.balance : null,
      };
    case 'exists':
    case 'all_exist':
    case 'changed':
      return { status: out.status };
    case 'insufficient':
      return { status: 'insufficient', balance: Number(out.balance), price: Number(out.price), shortfall: Number(out.shortfall) };
    case 'price_changed':
      return { status: 'price_changed', price: Number(out.price) };
    default:
      throw new Error('묶음 결과 형식이 올바르지 않음');
  }
}
