import type { PackArea, PackDetail, PackStep, Supply } from './types';

export interface GroupStep {
  /** 회차 단계 체크 키 (DB member_round_checks.step_key와 같은 형식) */
  key: string;
  body: string;
}

export interface StepGroup {
  /** null이면 고른 부위와 상관없이 함께 하는 공통 단계 */
  area: PackArea | null;
  steps: GroupStep[];
}

/** '<부위 ID 또는 빈 문자열>:<단계 번호>' — DB의 coalesce(area_id, '') || ':' || step_no와 같다 */
export function stepKey(step: Pick<PackStep, 'areaId' | 'stepNo'>): string {
  return `${step.areaId ?? ''}:${step.stepNo}`;
}

const toGroupStep = (s: PackStep): GroupStep => ({ key: stepKey(s), body: s.body });

export interface SelectionPreview {
  /** 부위를 고르는 팩인지 */
  selectable: boolean;
  areas: PackArea[];
  count: number;
  /** 같은 준비물은 한 번만 (처음 나온 순서 유지) */
  supplies: Supply[];
  stepGroups: StepGroup[];
  /** 부위를 고르는 팩인데 0곳이면 true */
  needsSelection: boolean;
}

/** 팩에 실제로 있는 부위만, 팩의 부위 순서대로, 중복 없이 남긴다 */
export function normalizeAreaIds(pack: PackDetail, ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  return pack.areas.filter((a) => wanted.has(a.id)).map((a) => a.id);
}

/** URL의 ?areas=a,b 값을 검증해 부위 ID 목록으로 바꾼다 */
export function parseAreaParam(pack: PackDetail, raw: string | string[] | undefined): string[] {
  const text = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  return normalizeAreaIds(pack, text.split(',').map((s) => s.trim()).filter(Boolean));
}

export function toggleArea(pack: PackDetail, current: readonly string[], areaId: string): string[] {
  const next = current.includes(areaId) ? current.filter((id) => id !== areaId) : [...current, areaId];
  return normalizeAreaIds(pack, next);
}

function dedupeSupplies(list: Supply[]): Supply[] {
  const seen = new Set<string>();
  return list.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
}

function groupSteps(steps: PackStep[], areas: PackArea[]): StepGroup[] {
  const common = steps.filter((s) => s.areaId === null).map(toGroupStep);
  const groups = areas
    .map((area) => ({ area, steps: steps.filter((s) => s.areaId === area.id).map(toGroupStep) }))
    .filter((g) => g.steps.length > 0);
  return common.length ? [{ area: null, steps: common }, ...groups] : groups;
}

/**
 * R11: 고른 부위의 이름·수·준비물·방법을 계산한다.
 * 부위를 고르는 팩에서 0곳이면 준비물과 방법을 보여 주지 않고 선택을 안내한다.
 */
export function previewSelection(pack: PackDetail, selectedIds: readonly string[]): SelectionPreview {
  const selectable = pack.areas.length > 0;
  const ids = normalizeAreaIds(pack, selectedIds);
  const areas = pack.areas.filter((a) => ids.includes(a.id));
  if (selectable && areas.length === 0) {
    return { selectable, areas, count: 0, supplies: [], stepGroups: [], needsSelection: true };
  }
  const inScope = (areaId: string | null) => areaId === null || ids.includes(areaId);
  const supplies = dedupeSupplies(pack.supplies.filter((l) => inScope(l.areaId)).map((l) => l.supply));
  const steps = pack.steps.filter((s) => inScope(s.areaId));
  return { selectable, areas, count: areas.length, supplies, stepGroups: groupSteps(steps, areas), needsSelection: false };
}

/** 5회차 로그인 후 복원·6회차 일정 저장에 넘길 선택 정보 */
export interface PendingSelection {
  packId: string;
  areaIds: string[];
  /** 로그인 뒤 돌아올 주소 (선택 포함) */
  returnTo: string;
}

export function selectionHref(packId: string, areaIds: readonly string[]): string {
  const base = `/packs/${encodeURIComponent(packId)}`;
  return areaIds.length ? `${base}?areas=${areaIds.map(encodeURIComponent).join(',')}` : base;
}

/**
 * 상세 조회에 실패해 팩 정보를 모를 때 ‘다시 시도’ 주소.
 * 부위 ID 형식만 거르고 순서를 지켜 보존한다. 실제로 있는 부위인지는 다시 받은 상세에서 parseAreaParam이 확인한다.
 */
export function retryHref(packId: string, raw: string | string[] | undefined): string {
  const text = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  const ids = [...new Set(text.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,64}$/.test(s)))];
  return selectionHref(packId, ids);
}

export function pendingSelection(pack: PackDetail, selectedIds: readonly string[]): PendingSelection {
  const areaIds = normalizeAreaIds(pack, selectedIds);
  return { packId: pack.id, areaIds, returnTo: selectionHref(pack.id, areaIds) };
}

/**
 * 11-2C 보완 · U03 요약의 대표 준비물(최대 n개). 고른 준비물 안에서 고르되, 고른 부위 중 한 곳에서만 쓰는 준비물을 먼저
 * (부위 순서대로 번갈아) 보여 줘 ‘고무장갑’ 같은 공통 용품만 보이는 일을 줄인다.
 */
export function representativeSupplies(pack: PackDetail, selectedIds: readonly string[], max = 2): Supply[] {
  const preview = previewSelection(pack, selectedIds);
  const ids = preview.areas.map((a) => a.id);
  const usedBy = (supplyId: string) => new Set(pack.supplies.filter((l) => l.supply.id === supplyId && (l.areaId === null || ids.includes(l.areaId))).map((l) => l.areaId));
  const specific = ids.map((areaId) =>
    preview.supplies.filter((s) => {
      const users = usedBy(s.id);
      return users.size === 1 && users.has(areaId);
    }),
  );
  const picked: Supply[] = [];
  for (let round = 0; picked.length < max && specific.some((list) => list.length > round); round += 1) {
    for (const list of specific) {
      if (list[round] && picked.length < max) picked.push(list[round]);
    }
  }
  for (const s of preview.supplies) {
    if (picked.length >= max) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return picked;
}

/** 짧은 자동 안내: ‘2곳 선택, 준비물 6가지’ */
export function selectionAnnouncement(pack: PackDetail, selectedIds: readonly string[]): string {
  const preview = previewSelection(pack, selectedIds);
  return preview.needsSelection ? '선택한 곳 없음' : `${preview.count}곳 선택, 준비물 ${preview.supplies.length}가지`;
}
