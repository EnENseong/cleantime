import type { PackSummary, Supply } from './types';

/**
 * 11회차 운영 묶음(첫 자취 주말 청소 팩): 기기 선택 → 구성 루틴 → 통합 장보기·주말 작업 순서.
 * 판정·계산은 순수 함수로만 둔다(DB 함수 purchase_bundle·reapply_bundle과 같은 구성 규칙).
 */

export const DEVICES = ['drum', 'top'] as const;
export type Device = (typeof DEVICES)[number];

export const DEVICE_LABELS: Record<Device, string> = { drum: '드럼 세탁기', top: '통돌이 세탁기' };

/** 주소의 ?device= 값. 모르는 값·없음은 null(직접 고르게 한다) */
export function parseDevice(raw: string | string[] | undefined | null): Device | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (DEVICES as readonly string[]).includes(value ?? '') ? (value as Device) : null;
}

export function otherDevice(device: Device): Device {
  return device === 'drum' ? 'top' : 'drum';
}

/** 묶음 구성 한 줄: device가 null이면 공통 */
export interface BundleItem {
  routineId: string;
  device: Device | null;
  sortOrder: number;
}

export interface BundleStep {
  stepNo: number;
  day: 'sat' | 'sun';
  routineId: string | null;
  device: Device | null;
  body: string;
}

export const DAY_LABELS: Record<BundleStep['day'], string> = { sat: '토요일', sun: '일요일' };

/** 기기에 맞는 구성 루틴 ID(공통 + 그 기기), 구성 순서대로 */
export function bundleRoutineIds(items: readonly BundleItem[], device: Device): string[] {
  return [...items]
    .filter((i) => i.device === null || i.device === device)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((i) => i.routineId);
}

/** 그 기기의 작업 순서(공통 + 그 기기 단계), 단계 번호 순 */
export function bundleStepsFor(steps: readonly BundleStep[], device: Device): BundleStep[] {
  return [...steps].filter((s) => s.device === null || s.device === device).sort((a, b) => a.stepNo - b.stepNo);
}

export interface ShoppingLine {
  supply: Supply;
  /** 이 준비물을 쓰는 루틴 이름(구성 순서) */
  usedBy: string[];
}

/**
 * 통합 장보기: 선택된 루틴 전체의 준비물을 준비물 ID로 합친다(처음 나온 순서).
 * 같은 ID(예: 고무장갑)는 한 줄 + 쓰는 곳을 함께, 이름이 비슷해도 ID가 다르면(기기별 전용 세정제) 따로.
 */
export function mergeShoppingList(routines: readonly { title: string; supplies: readonly Supply[] }[]): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine>();
  for (const routine of routines) {
    for (const supply of routine.supplies) {
      const line = lines.get(supply.id);
      if (!line) lines.set(supply.id, { supply, usedBy: [routine.title] });
      else if (!line.usedBy.includes(routine.title)) lines.set(supply.id, { ...line, usedBy: [...line.usedBy, routine.title] });
    }
  }
  return [...lines.values()];
}

/** 내 일정 한 건의 요약(이미 있는 항목 표시용) */
export interface OwnedSchedule {
  id: string;
  routineId: string;
  nextDueDate: string;
  cycleDays: number;
}

export interface PlanRow {
  routine: PackSummary;
  /** 이미 내 일정에 있으면 그 일정, 아니면 null(새로 추가) */
  owned: OwnedSchedule | null;
}

export interface BundlePlan {
  device: Device;
  rows: PlanRow[];
  /** 새로 추가될 루틴 ID(구성 순서). DB에 ‘화면이 본 구성’으로 함께 보낸다 */
  newIds: string[];
  keptCount: number;
}

/** 기기 + 내 일정으로 ‘새로 추가 / 이미 있음’을 나눈다. 구성 루틴을 공개 목록에서 못 찾으면 null */
export function planBundle(
  items: readonly BundleItem[],
  device: Device,
  routines: readonly PackSummary[],
  owned: readonly OwnedSchedule[],
): BundlePlan | null {
  const rows: PlanRow[] = [];
  for (const id of bundleRoutineIds(items, device)) {
    const routine = routines.find((r) => r.id === id);
    if (!routine) return null;
    rows.push({ routine, owned: owned.find((s) => s.routineId === id) ?? null });
  }
  const newIds = rows.filter((r) => !r.owned).map((r) => r.routine.id);
  return { device, rows, newIds, keptCount: rows.length - newIds.length };
}

/** 묶음 U03 주소(기기를 주소에 남겨 로그인 왕복·새로고침에서 복원) */
export function bundleHref(packId: string, device: Device | null): string {
  return `/packs/${encodeURIComponent(packId)}${device ? `?device=${device}` : ''}`;
}

/** 묶음 U04 주소. reapply면 구매한 묶음의 무료 재적용 */
export function bundleApplyHref(packId: string, device: Device | null, reapply = false): string {
  const q = new URLSearchParams();
  if (device) q.set('device', device);
  if (reapply) q.set('reapply', '1');
  const text = q.toString();
  return `/packs/${encodeURIComponent(packId)}/apply${text ? `?${text}` : ''}`;
}

/** ‘새로 추가 2개 · 이미 있는 일정 1개’ */
export function planCountText(plan: Pick<BundlePlan, 'newIds' | 'keptCount'>): string {
  const parts = [`새로 추가 ${plan.newIds.length}개`];
  if (plan.keptCount > 0) parts.push(`이미 있는 일정 ${plan.keptCount}개`);
  return parts.join(' · ');
}
