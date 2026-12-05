import { diffDays, isISODate, type ISODate } from '../date';
import { CYCLE_MAX, CYCLE_MIN, DATE_RANGE_DAYS } from './apply';
import type { BundleItemInput } from './purchases';

/**
 * 11회차 묶음 U04 입력: 새로 추가할 루틴마다 첫 예정일·주기(1–365). 화면과 서버가 같은 규칙으로 검증하고
 * DB 함수(bundle_check_items)가 한 번 더 확인한다. 이미 있는 일정은 읽기 전용이라 입력이 없다.
 */

export interface RowValues {
  firstDue: string;
  cycle: string;
}

/** 루틴 ID → 입력. 화면은 구성 전체(이미 있는 항목 포함)의 값을 들고 있어 구성이 바뀌어도 입력이 남는다 */
export type BundleValues = Record<string, RowValues>;

export type RowField = 'firstDue' | 'cycle';
/** 키: `${routineId}:${field}` */
export type BundleErrors = Record<string, string>;

export const errorKey = (routineId: string, field: RowField) => `${routineId}:${field}`;

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

/** 폼에서 각 루틴의 입력을 읽는다(due:{ID}, cycle:{ID}) */
export function bundleValuesFrom(formData: FormData, routineIds: readonly string[]): BundleValues {
  return Object.fromEntries(
    routineIds.map((id) => [id, { firstDue: text(formData.get(`due:${id}`)), cycle: text(formData.get(`cycle:${id}`)) }]),
  );
}

/** 쉼표로 이은 루틴 ID 목록(형식이 맞는 것만, 순서 유지, 중복 제거) */
export function parseIdList(raw: string): string[] {
  return [...new Set(raw.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,64}$/.test(s)))];
}

export type ParsedBundle = { ok: true; items: BundleItemInput[] } | { ok: false; errors: BundleErrors };

/** 새로 추가할 루틴(newIds) 각각의 날짜·주기를 검증 */
export function parseBundleApply(newIds: readonly string[], values: BundleValues, today: ISODate): ParsedBundle {
  const errors: BundleErrors = {};
  const items: BundleItemInput[] = [];
  for (const id of newIds) {
    const v = values[id] ?? { firstDue: '', cycle: '' };
    const firstDue = v.firstDue.trim();
    const dateOk = isISODate(firstDue) && Math.abs(diffDays(today, firstDue)) <= DATE_RANGE_DAYS;
    if (!dateOk) errors[errorKey(id, 'firstDue')] = '첫 예정일을 오늘 기준 1년 안의 날짜로 골라 주세요.';
    const cycleText = v.cycle.trim();
    const cycle = /^\d{1,3}$/.test(cycleText) ? Number(cycleText) : NaN;
    const cycleOk = cycle >= CYCLE_MIN && cycle <= CYCLE_MAX;
    if (!cycleOk) errors[errorKey(id, 'cycle')] = `반복 주기는 ${CYCLE_MIN}–${CYCLE_MAX}일 사이의 숫자로 적어 주세요.`;
    if (dateOk && cycleOk) items.push({ routineId: id, firstDue, cycleDays: cycle });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, items };
}

/** 화면 위→아래(루틴 순서, 날짜 → 주기)로 첫 오류 키 */
export function firstBundleError(errors: BundleErrors | undefined, newIds: readonly string[]): string | null {
  if (!errors) return null;
  for (const id of newIds) {
    for (const field of ['firstDue', 'cycle'] as const) {
      if (errors[errorKey(id, field)]) return errorKey(id, field);
    }
  }
  return null;
}
