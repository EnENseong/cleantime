import { withClient, type QueryResult } from '../supabase/session-query';
import { CHARGE_LIMITS } from './point-rules';
import { ledgerKindLabel } from './points';

/**
 * 11-3B 포인트 내역: 본인 원장(point_ledger, RLS 본인 행 + 열 권한). 사건 키·지급을 일으킨 회원은 읽지 않는다.
 * 필터·합계·오늘 충전 횟수 계산은 순수 함수로 두고, 판정(한도·금액)은 DB가 한다.
 */

export interface LedgerEntry {
  id: number;
  delta: number;
  kind: string;
  packId: string | null;
  memo: string;
  balanceAfter: number;
  createdAt: string;
}

export const LEDGER_FILTERS = ['all', 'earn', 'use', 'charge'] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number];
export const LEDGER_FILTER_LABELS: Record<LedgerFilter, string> = { all: '전체', earn: '적립', use: '사용', charge: '충전' };

export function parseLedgerFilter(raw: unknown): LedgerFilter {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (LEDGER_FILTERS as readonly string[]).includes(v) ? (v as LedgerFilter) : 'all';
}

/** 적립 = 충전이 아닌 증가, 사용 = 감소, 충전 = 모의 충전 */
export function matchesFilter(e: Pick<LedgerEntry, 'delta' | 'kind'>, f: LedgerFilter): boolean {
  if (f === 'all') return true;
  if (f === 'charge') return e.kind === 'charge';
  if (f === 'use') return e.delta < 0;
  return e.delta > 0 && e.kind !== 'charge';
}

/** 제작자 활동 보상(판매 적립·첫 승인·무료 팩 등록·완료) */
export const CREATOR_KINDS = ['sale', 'first_approval', 'free_add', 'free_complete'] as const;
export const isCreatorKind = (kind: string) => (CREATOR_KINDS as readonly string[]).includes(kind);

/** ‘+3,000P’ / ‘−500P’ — 색 말고 기호로도 구분한다(빼기는 U+2212) */
export function signedPoints(delta: number): string {
  const n = Math.abs(delta).toLocaleString('ko-KR');
  return delta < 0 ? `−${n}P` : `+${n}P`;
}

/** 내역 한 줄의 사유: 종류 이름 + (팩 이름이 있으면) 팩 */
export function entryReason(e: Pick<LedgerEntry, 'kind' | 'memo' | 'packId'>): { label: string; pack: string | null } {
  const pack = e.packId && e.memo ? e.memo : null;
  return { label: ledgerKindLabel(e.kind), pack };
}

/** 한국 날짜 기준 오늘 0시(UTC ISO). 충전 하루 5회는 DB와 같은 기준(Asia/Seoul) */
export function seoulDayStartISO(now: Date): string {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const start = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - 9 * 3600_000;
  return new Date(start).toISOString();
}

export function chargesLeft(entries: readonly Pick<LedgerEntry, 'kind' | 'createdAt'>[], now: Date): number {
  const start = seoulDayStartISO(now);
  const used = entries.filter((e) => e.kind === 'charge' && new Date(e.createdAt).getTime() >= new Date(start).getTime()).length;
  return Math.max(0, CHARGE_LIMITS.perDay - used);
}

/** 상한까지 남은 충전 가능 포인트 */
export function roomToCap(balance: number): number {
  return Math.max(0, CHARGE_LIMITS.maxBalance - balance);
}

interface Row {
  id: number;
  delta: number;
  kind: string;
  pack_id: string | null;
  memo: string | null;
  balance_after: number;
  created_at: string;
}

const COLUMNS = 'id,delta,kind,pack_id,memo,balance_after,created_at';
const toEntry = (r: Row): LedgerEntry => ({
  id: r.id,
  delta: r.delta,
  kind: r.kind,
  packId: r.pack_id,
  memo: r.memo ?? '',
  balanceAfter: r.balance_after,
  createdAt: r.created_at,
});

/** 본인 최근 내역(최신순). 필터는 DB 조건으로 */
export function listMyLedger(filter: LedgerFilter = 'all', limit = 60): Promise<QueryResult<LedgerEntry[]>> {
  return withClient('포인트 내역 조회', async (c) => {
    let q = c.from('point_ledger').select(COLUMNS);
    if (filter === 'charge') q = q.eq('kind', 'charge');
    else if (filter === 'use') q = q.lt('delta', 0);
    else if (filter === 'earn') q = q.gt('delta', 0).neq('kind', 'charge');
    const { data, error } = await q.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(toEntry);
  });
}

/** 오늘(한국 날짜) 충전 기록 — 남은 횟수 표시용 */
export function listTodayCharges(now = new Date()): Promise<QueryResult<LedgerEntry[]>> {
  return withClient('오늘 충전 조회', async (c) => {
    const { data, error } = await c
      .from('point_ledger')
      .select(COLUMNS)
      .eq('kind', 'charge')
      .gte('created_at', seoulDayStartISO(now));
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(toEntry);
  });
}

/** 제작자 활동 보상 내역(판매 적립·첫 승인·무료 팩) */
export function listCreatorRewards(limit = 60): Promise<QueryResult<LedgerEntry[]>> {
  return withClient('제작자 적립 조회', async (c) => {
    const { data, error } = await c
      .from('point_ledger')
      .select(COLUMNS)
      .in('kind', [...CREATOR_KINDS])
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(toEntry);
  });
}
