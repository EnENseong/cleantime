import { safeNextPath } from '../auth/redirect';
import { isISODate } from '../date';
import type { BundleValues } from './bundle-apply';

/**
 * 11-3B 잔액 부족 → 충전 → 구매 화면 복귀. 입력값은 서버·쿠키에 두지 않고 복귀 주소에 싣는다(선택 부위와 같은 원칙).
 * 복귀 화면은 값을 다시 검증하고, 저장·구매는 사용자가 다시 확정할 때만 일어난다(자동 구매 없음).
 */

export const CHARGE_PATH = '/account/points/charge';
export const WALLET_PATH = '/account/points';

const CYCLE = /^\d{1,3}$/;
const MODES = ['auto', 'manual', 'calc'] as const;

export interface SingleFill {
  firstDue: string;
  cycle: string;
  lastDone: string;
  dueMode?: string;
}

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** 단일 팩 입력 → 주소 질의(due·cycle·last·how). 빈 값은 싣지 않는다 */
export function singleFillQuery(values: SingleFill): Record<string, string> {
  const q: Record<string, string> = {};
  if (isISODate(values.firstDue)) q.due = values.firstDue;
  if (CYCLE.test(values.cycle)) q.cycle = values.cycle;
  if (isISODate(values.lastDone)) q.last = values.lastDone;
  if ((MODES as readonly string[]).includes(values.dueMode ?? '')) q.how = values.dueMode!;
  return q;
}

/** 주소 → 단일 팩 입력(모양이 틀린 값은 버린다). 날짜가 없으면 null(처음 진입과 같다) */
export function readSingleFill(sp: Record<string, string | string[] | undefined>): SingleFill | null {
  const due = pick(sp.due);
  if (!isISODate(due)) return null;
  const cycle = pick(sp.cycle);
  const last = pick(sp.last);
  const how = pick(sp.how);
  return {
    firstDue: due,
    cycle: CYCLE.test(cycle) ? cycle : '',
    lastDone: isISODate(last) ? last : '',
    dueMode: (MODES as readonly string[]).includes(how) ? how : 'manual',
  };
}

/** 묶음 입력 → fill=루틴~날짜~주기,… (루틴 ID는 영문·숫자·하이픈) */
export function bundleFillParam(values: BundleValues, ids: readonly string[]): string {
  return ids
    .filter((id) => /^[a-z0-9-]+$/.test(id) && values[id] && isISODate(values[id].firstDue))
    .map((id) => `${id}~${values[id].firstDue}~${CYCLE.test(values[id].cycle) ? values[id].cycle : ''}`)
    .join(',');
}

export function readBundleFill(raw: string | string[] | undefined): BundleValues {
  const out: BundleValues = {};
  for (const part of pick(raw).split(',').slice(0, 10)) {
    const [id, due, cycle = ''] = part.split('~');
    if (!id || !/^[a-z0-9-]+$/.test(id) || !isISODate(due ?? '')) continue;
    out[id] = { firstDue: due, cycle: CYCLE.test(cycle) ? cycle : '' };
  }
  return out;
}

/** 주소에 질의 값을 더한다(기존 값은 덮어씀) */
export function withQuery(path: string, add: Record<string, string>): string {
  const [base, query = ''] = path.split('?');
  const q = new URLSearchParams(query);
  for (const [k, v] of Object.entries(add)) q.set(k, v);
  const text = q.toString().replaceAll('%2C', ',').replaceAll('%7E', '~');
  return text ? `${base}?${text}` : base;
}

/** 충전 화면 주소. 복귀 주소는 앱 내부 경로만(열린 리디렉션 방지), need는 부족한 포인트 */
export function chargeHref(next?: string | null, need?: number): string {
  const q = new URLSearchParams();
  const safe = next ? safeNextPath(next) : null;
  if (safe) q.set('next', safe);
  if (need && Number.isInteger(need) && need > 0) q.set('need', String(need));
  const text = q.toString();
  return text ? `${CHARGE_PATH}?${text}` : CHARGE_PATH;
}

/** 복귀 주소는 구매 화면(/packs/…/apply)만 받는다. 그 밖이면 지갑으로 */
export function chargeReturn(raw: unknown): string | null {
  const safe = safeNextPath(raw);
  return safe && /^\/packs\/[^/]+\/apply(\?|$)/.test(safe) ? safe : null;
}
