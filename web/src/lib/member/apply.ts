import { addDays, isISODate, weekdayKo, type ISODate } from '../date';
import { normalizeAreaIds, selectionHref } from '../catalog/selection';
import type { PackDetail } from '../catalog/types';

/** U04 입력 범위 (DB 함수 add_member_schedule과 같은 값) */
export const CYCLE_MIN = 1;
export const CYCLE_MAX = 365;
export const DATE_RANGE_DAYS = 365;

/** 주말 단축 버튼: 평일이면 다가오는 토요일, 토·일요일이면 오늘 (한국 날짜 기준) */
export function weekendShortcut(today: ISODate): ISODate {
  const day = weekdayKo(today);
  if (day === '토' || day === '일') return today;
  const order = ['일', '월', '화', '수', '목', '금', '토'];
  return addDays(today, 6 - order.indexOf(day));
}

/** 마지막 청소일 + 주기 = 제안하는 첫 예정일 */
export function suggestFromLastDone(lastDone: ISODate, cycleDays: number): ISODate {
  return addDays(lastDone, cycleDays);
}

/** 화장실처럼 기본 주기가 없는 팩은 사용자가 직접 정한다(빈 값) */
export function defaultCycle(pack: PackDetail): number | null {
  return pack.cycleDays;
}

export interface ApplyValues {
  firstDue: string;
  cycle: string;
  lastDone: string;
  /**
   * 11-2C 날짜 저장: 오류 뒤 입력 방식을 되살리는 폼 전용 값(‘calc’ | ‘manual’ | ‘auto’, 직접 입력란 열림 ‘1’).
   * 서버는 저장에 쓰지 않고 그대로 돌려준다. 없으면 처음 진입으로 본다.
   */
  dueMode?: string;
  dueCustom?: string;
  /** 첫 예정일을 건드렸는지 ‘1’/‘0’(자정 뒤 기본값만 새 오늘로 옮길 때 쓴다) */
  dueTouched?: string;
}

const formText = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

/** 폼 입력값 (서버 액션과, 연결이 끊겼을 때 입력을 남기는 클라이언트가 함께 쓴다) */
export function applyValuesFrom(formData: FormData): ApplyValues {
  return {
    firstDue: formText(formData.get('firstDue')),
    cycle: formText(formData.get('cycle')),
    lastDone: formText(formData.get('lastDone')),
    dueMode: formText(formData.get('dueMode')),
    dueCustom: formText(formData.get('dueCustom')),
    dueTouched: formText(formData.get('dueTouched')),
  };
}

/** ‘2026년 12월 2일’ (허용 경계 안내용) */
export function fullDate(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 한국 오늘 기준 허용 범위(양 끝 포함): 마지막 청소일 오늘−365일~오늘, 첫 예정일 오늘−365일~오늘+365일 */
export function dateBounds(today: ISODate): { min: ISODate; max: ISODate } {
  return { min: addDays(today, -DATE_RANGE_DAYS), max: addDays(today, DATE_RANGE_DAYS) };
}

/** 마지막 청소일 문제(없으면 null). 빈 값은 선택 사항이라 문제 아님 — 화면과 서버가 같은 문구 */
export function lastDoneProblem(raw: string, today: ISODate): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (!isISODate(v)) return '마지막 청소일을 날짜로 골라 주세요.';
  const { min } = dateBounds(today);
  if (v > today) return `마지막 청소일은 오늘(${fullDate(today)})까지 고를 수 있어요.`;
  if (v < min) return `마지막 청소일은 ${fullDate(min)}부터 고를 수 있어요.`;
  return null;
}

/** 첫 예정일 문제(없으면 null) */
export function firstDueProblem(raw: string, today: ISODate): string | null {
  const v = raw.trim();
  if (!v) return '첫 예정일을 골라 주세요.';
  if (!isISODate(v)) return '첫 예정일을 날짜로 골라 주세요.';
  const { min, max } = dateBounds(today);
  if (v < min || v > max) return `첫 예정일은 ${fullDate(min)}부터 ${fullDate(max)}까지 고를 수 있어요.`;
  return null;
}

export type ApplyField = 'firstDue' | 'cycle' | 'lastDone' | 'areas';
export type ApplyErrors = Partial<Record<ApplyField, string>>;

/** 화면 위→아래 순서. 부위 오류는 입력칸이 없어 폼 상단 알림으로만 보여 준다 */
const FIELD_ORDER = ['firstDue', 'cycle', 'lastDone'] as const;

/** 저장 실패 뒤 포커스를 옮길 첫 오류 칸 (없으면 null) */
export function firstErrorField(errors: ApplyErrors | undefined): (typeof FIELD_ORDER)[number] | null {
  return FIELD_ORDER.find((field) => Boolean(errors?.[field])) ?? null;
}

export interface ApplyInput {
  routineId: string;
  areaIds: string[];
  firstDue: ISODate;
  cycleDays: number;
}

export type ParsedApply = { ok: true; input: ApplyInput } | { ok: false; errors: ApplyErrors };

function parseCycle(raw: string): number | null {
  if (!/^\d{1,3}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= CYCLE_MIN && n <= CYCLE_MAX ? n : null;
}

/**
 * 서버에서 다시 하는 U04 검증 (화면 검증과 같은 규칙, DB 함수가 한 번 더 확인).
 * 부위는 팩에 실제로 있는 것만 남기고, 부위를 고르는 팩은 1곳 이상이어야 한다.
 */
export function parseApply(pack: PackDetail, areaIds: readonly string[], values: ApplyValues, today: ISODate): ParsedApply {
  const ids = normalizeAreaIds(pack, areaIds);
  const errors: ApplyErrors = fieldErrors(values, today);
  if (pack.areas.length > 0 && ids.length === 0) errors.areas = '청소할 곳을 한 곳 이상 골라 주세요.';
  const cycle = parseCycle(values.cycle);
  if (Object.keys(errors).length > 0 || cycle === null) return { ok: false, errors };
  return { ok: true, input: { routineId: pack.id, areaIds: ids, firstDue: values.firstDue.trim(), cycleDays: cycle } };
}

/**
 * 날짜·주기·마지막 청소일 검증(부위 제외). 서버(parseApply)와 화면의 ‘구매 내용 확인’ 전 검사가 같은 함수를 쓴다(11-2C-2A).
 */
export function fieldErrors(values: Pick<ApplyValues, 'firstDue' | 'cycle' | 'lastDone'>, today: ISODate): ApplyErrors {
  const errors: ApplyErrors = {};
  if (parseCycle(values.cycle) === null) errors.cycle = `반복 주기는 ${CYCLE_MIN}–${CYCLE_MAX}일 사이의 숫자로 적어 주세요.`;
  const lastDoneError = lastDoneProblem(values.lastDone, today);
  if (lastDoneError) errors.lastDone = lastDoneError;
  const firstDueError = firstDueProblem(values.firstDue, today);
  if (firstDueError) errors.firstDue = firstDueError;
  return errors;
}

/** ‘1,500P’ (모의 포인트) */
export function pointsText(points: number): string {
  return `${points.toLocaleString('ko-KR')}P`;
}

/** 'M월 D일' */
export function monthDay(date: ISODate): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** U04 확정 요약 한 줄: ‘화장실 구석 청소 · 2곳’ */
export function applyTitle(pack: PackDetail, areaCount: number): string {
  return pack.areas.length > 0 ? `${pack.title} · ${areaCount}곳` : pack.title;
}

/** U04 주소: /packs/{id}/apply?areas=… (U03의 선택을 그대로 넘긴다) */
export function applyHref(packId: string, areaIds: readonly string[]): string {
  const [path, query] = selectionHref(packId, areaIds).split('?');
  return query ? `${path}/apply?${query}` : `${path}/apply`;
}
