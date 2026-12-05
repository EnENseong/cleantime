import { selectionHref } from './selection';
import type { PackArea, PackDetail } from './types';

/**
 * 비회원 첫 화면(/): 대표 무료 팩 ‘화장실 구석 청소’의 부위를 먼저 고르게 한다.
 * 고른 결과는 기존 U03 선택 주소(selectionHref)로 넘긴다.
 * 이 파일은 화면에서도 쓰는 순수 함수만 둔다. 팩 데이터는 서버가 만들어 넘긴다(landing-guide.ts).
 */
export const LANDING_PACK_ID = 'bathroom-corners';

/** 첫 화면에 필요한 최소 정보(11-2D-2). 실제 무료 팩에서 계산해 한 번만 넘긴다 */
export interface LandingGuide {
  title: string;
  areas: (PackArea & { firstStep: string })[];
  /** 준비물 이름 [ID, 이름] */
  supplyNames: Record<string, string>;
  /** [부위 ID 또는 null(공통), 준비물 ID] — 팩 순서 */
  supplies: [string | null, string][];
}

export function toLandingGuide(pack: Pick<PackDetail, 'title' | 'areas' | 'supplies' | 'steps'>): LandingGuide {
  return {
    title: pack.title,
    areas: pack.areas.map(({ id, name, description }) => ({ id, name, description, firstStep: pack.steps.find((s) => s.areaId === id)?.body ?? '' })),
    supplyNames: Object.fromEntries(pack.supplies.map(({ supply }) => [supply.id, supply.name])),
    supplies: pack.supplies.map(({ areaId, supply }) => [areaId, supply.id]),
  };
}

/** 고른 부위의 준비물 ID(같은 준비물은 한 번만). U03 previewSelection과 같은 결과여야 한다 */
export function landingSupplies(guide: LandingGuide, areaIds: readonly string[]): string[] {
  return [...new Set(guide.supplies.filter(([areaId]) => areaId === null || areaIds.includes(areaId)).map(([, id]) => id))];
}

/** 아직 고르지 않았을 때 예로 보여 줄 부위. 첫 화면의 발견 장면과 같은 곳 */
export const EXAMPLE_AREA = 'sink-pedestal';

/** 청소 장면과 첫 방법에서 보여 줄 한 곳: 기둥 뒤를 골랐거나 아무것도 안 골랐으면 기둥 뒤, 아니면 첫 번째로 고른 곳 */
export function landingHero(areaIds: readonly string[]): string {
  return areaIds.length === 0 || areaIds.includes(EXAMPLE_AREA) ? EXAMPLE_AREA : areaIds[0];
}

/**
 * 부위별 위치 설명. 3D 그림을 못 쓰는 기기에서는 목록 옆에 이 그림을 보여 준다.
 * kind: 'illustration' = 위치 설명 그림, 'photo' = 직접 촬영, 'ai' = AI 생성(화면에 ‘AI 생성 예시’ 표시)
 */
export type AreaVisualKind = 'illustration' | 'photo' | 'ai';

export interface AreaVisual {
  src: string;
  kind: AreaVisualKind;
  /** 무엇을 닦는지 그림만 보고 알 수 있게 쓰는 대체 글 */
  alt: string;
  /** 목록에서 이름 옆 한 마디: 실제로 닦는 자리 */
  spot: string;
}

export const AREA_VISUALS: Readonly<Record<string, AreaVisual>> = {
  'toilet-back': {
    src: '/landing/areas/toilet-back.svg',
    kind: 'illustration',
    alt: '변기 옆모습 그림. 변기 뒷면과 벽 사이 바닥의 틈이 노랗게 칠해져 있다',
    spot: '벽 사이 바닥',
  },
  'sink-pedestal': {
    src: '/landing/areas/sink-pedestal.svg',
    kind: 'illustration',
    alt: '세면대 옆모습 그림. 세면대 기둥과 벽 사이 틈이 노랗게 칠해져 있다',
    spot: '기둥과 벽 사이',
  },
  faucet: {
    src: '/landing/areas/faucet.svg',
    kind: 'illustration',
    alt: '수전 그림. 수전 밑동이 세면대에 닿는 고리 모양 접합부가 노랗게 칠해져 있다',
    spot: '밑동 물때',
  },
  'shower-glass': {
    src: '/landing/areas/shower-glass.svg',
    kind: 'illustration',
    alt: '샤워부스 유리 그림. 유리 아래 틀이 노랗게 칠해져 있다',
    spot: '유리와 아래 틀',
  },
  mirror: {
    src: '/landing/areas/mirror.svg',
    kind: 'illustration',
    alt: '거울 그림. 거울 아래쪽 물자국이 노랗게 칠해져 있다',
    spot: '아래쪽 물자국',
  },
};

/** 대표 팩에 있는 부위만, 팩 순서대로, 중복 없이 */
export function normalizeLandingAreas(areas: readonly PackArea[], ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  return areas.filter((a) => wanted.has(a.id)).map((a) => a.id);
}

/** /?areas=a,b 값을 검증한다(모르는 값은 버림) */
export function parseLandingAreas(areas: readonly PackArea[], raw: string | string[] | undefined): string[] {
  const text = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  return normalizeLandingAreas(areas, text.split(',').map((s) => s.trim()).filter(Boolean));
}

export function toggleLandingArea(areas: readonly PackArea[], current: readonly string[], areaId: string): string[] {
  const next = current.includes(areaId) ? current.filter((id) => id !== areaId) : [...current, areaId];
  return normalizeLandingAreas(areas, next);
}

/** 첫 화면 주소에 선택을 남겨 뒤로 가기·새로 고침에도 유지한다 */
export function landingHref(areaIds: readonly string[]): string {
  return areaIds.length ? `/?areas=${areaIds.map(encodeURIComponent).join(',')}` : '/';
}

/** 고른 부위를 그대로 U03 화장실 팩으로 넘긴다(로그인 왕복은 U03의 기존 복원 경로를 쓴다) */
export function landingPackHref(areaIds: readonly string[]): string {
  return selectionHref(LANDING_PACK_ID, areaIds);
}

/** 상태 문구: 0곳이면 안내, 아니면 ‘고른 2곳 · 준비물 6가지’ */
export function landingStatus(guide: LandingGuide, areaIds: readonly string[]): string {
  return areaIds.length ? `고른 ${areaIds.length}곳 · 준비물 ${landingSupplies(guide, areaIds).length}가지` : '아직 고른 곳이 없어요';
}
