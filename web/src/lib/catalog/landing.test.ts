import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getPack, resolveCatalogSource } from './catalog';
import { seedLandingGuide } from './landing-guide';
import {
  LANDING_PACK_ID,
  AREA_VISUALS,
  landingHref,
  landingHero,
  landingPackHref,
  landingStatus,
  landingSupplies,
  parseLandingAreas,
  toggleLandingArea,
} from './landing';
import { parseAreaParam, previewSelection } from './selection';
import { arrangeShelf, bundleComposition, bundleLines, bundlePriceNote, placeCounts, priceCounts, showsBundlePromo } from './shelf';
import type { PackSummary } from './types';

const GUIDE = seedLandingGuide();
const AREAS = GUIDE.areas;

describe('첫 화면 부위 고르기 (11-2A)', () => {
  it('대표 팩의 실제 부위 다섯 곳을 팩 순서대로 써야 한다', async () => {
    const result = await getPack(LANDING_PACK_ID, resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
    if (!result.ok || !result.data) throw new Error('대표 팩 없음');
    expect(AREAS.map((a) => a.id)).toEqual(result.data.areas.map((a) => a.id));
    expect(AREAS.map((a) => a.name)).toEqual(['변기 뒤', '세면대 기둥 뒤', '수전 주변', '샤워부스 유리', '거울']);
  });

  it('다섯 부위 모두 카드 이미지·대체 글·닦는 자리가 있어야 한다', () => {
    for (const area of AREAS) {
      const v = AREA_VISUALS[area.id];
      expect(v, area.id).toBeDefined();
      expect(v.src).toMatch(/^\/landing\/areas\/[a-z-]+\.(svg|jpg|webp)$/);
      expect(v.alt.length).toBeGreaterThan(10);
      expect(v.spot.length).toBeGreaterThan(0);
    }
    // 핵심 두 곳은 ‘틈’이 보이는 그림이어야 한다(촬영본으로 바꿀 때도 같은 기준)
    expect(AREA_VISUALS['sink-pedestal'].alt).toContain('기둥과 벽 사이 틈');
    expect(AREA_VISUALS['toilet-back'].alt).toContain('벽 사이 바닥의 틈');
    expect(Object.keys(AREA_VISUALS).sort()).toEqual(AREAS.map((a) => a.id).sort());
    // 실제 파일이 있어야 한다(public/ 기준)
    for (const v of Object.values(AREA_VISUALS)) expect(existsSync(join(process.cwd(), 'public', v.src)), v.src).toBe(true);
  });

  it('고르고 해제하면 팩 순서대로 남아야 한다 (사진·글자 공용 상태)', () => {
    const one = toggleLandingArea(AREAS, [], 'faucet');
    const two = toggleLandingArea(AREAS, one, 'sink-pedestal');
    expect(two).toEqual(['sink-pedestal', 'faucet']);
    expect(toggleLandingArea(AREAS, two, 'faucet')).toEqual(['sink-pedestal']);
    expect(toggleLandingArea(AREAS, ['sink-pedestal'], 'sink-pedestal')).toEqual([]);
  });

  it('주소 값은 모르는 부위·중복을 버려야 한다', () => {
    expect(parseLandingAreas(AREAS, 'faucet,nope,faucet,sink-pedestal')).toEqual(['sink-pedestal', 'faucet']);
    expect(parseLandingAreas(AREAS, ['faucet', 'mirror'])).toEqual(['faucet', 'mirror']);
    expect(parseLandingAreas(AREAS, undefined)).toEqual([]);
    expect(parseLandingAreas(AREAS, '<script>')).toEqual([]);
  });

  it('고른 두 곳이 U03 선택 주소로 그대로 이어져야 한다', () => {
    const ids = ['sink-pedestal', 'faucet'];
    expect(landingHref(ids)).toBe('/?areas=sink-pedestal,faucet');
    expect(landingHref([])).toBe('/');
    expect(landingPackHref(ids)).toBe('/packs/bathroom-corners?areas=sink-pedestal,faucet');
    expect(landingPackHref([])).toBe('/packs/bathroom-corners');
  });

  it('U03가 같은 주소에서 같은 두 곳을 복원해야 한다', async () => {
    const result = await getPack(LANDING_PACK_ID, resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
    if (!result.ok || !result.data) throw new Error('대표 팩 없음');
    const query = new URL(landingPackHref(['faucet', 'sink-pedestal']), 'http://x').searchParams.get('areas') ?? '';
    expect(parseAreaParam(result.data, query)).toEqual(['sink-pedestal', 'faucet']);
  });

  it('상태 문구는 고른 수와 준비물 수를 함께 보여야 한다', () => {
    expect(landingStatus(GUIDE, [])).toBe('아직 고른 곳이 없어요');
    expect(landingStatus(GUIDE, ['sink-pedestal', 'faucet'])).toBe('고른 2곳 · 준비물 6가지');
  });

  it('고를 수 있는 모든 조합에서 준비물이 U03 상세와 같아야 한다', async () => {
    const result = await getPack(LANDING_PACK_ID, resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
    if (!result.ok || !result.data) throw new Error('대표 팩 없음');
    const pack = result.data;
    for (let bits = 1; bits < 2 ** AREAS.length; bits += 1) {
      const ids = AREAS.filter((_, i) => bits & (1 << i)).map((a) => a.id);
      expect(landingSupplies(GUIDE, ids), ids.join()).toEqual(previewSelection(pack, ids).supplies.map((s) => s.id));
    }
  });

  it('첫 방법은 팩에 적힌 그 부위의 첫 단계여야 한다', () => {
    expect(GUIDE.areas.find((a) => a.id === 'sink-pedestal')?.firstStep).toBe('기둥 뒤 바닥과 벽 사이의 먼지를 마른 걸레로 걷어내요.');
    expect(GUIDE.areas.every((a) => a.firstStep.length > 0)).toBe(true);
  });

  it('청소 장면은 고른 곳을 따라가고, 기둥 뒤를 먼저 보여야 한다', () => {
    expect(landingHero([])).toBe('sink-pedestal');
    expect(landingHero(['toilet-back', 'sink-pedestal'])).toBe('sink-pedestal');
    expect(landingHero(['shower-glass', 'mirror'])).toBe('shower-glass');
  });
});

const pack = (id: string, category: PackSummary['category'], pricePoints = 0): PackSummary => ({
  id,
  title: id,
  summary: '',
  category,
  conditionLabel: '',
  pricePoints,
  cycleDays: 30,
  areaCount: 0,
  theme: null,
  previewSupplies: [],
  supplyCount: 0,
  stepCount: 0,
});

describe('전시관 배치 (11-2A)', () => {
  const list = [
    pack('bundle-first-weekend', 'bundle', 2500),
    pack('bathroom-corners', 'bathroom'),
    pack('washer-drum', 'washer'),
    pack('washer-top', 'washer'),
    pack('bedding-long', 'bedding'),
    pack('drain-deep', 'drain'),
    pack('creator-lg', 'washer', 500),
  ];

  it('묶음은 따로, 개별 팩은 처음 나온 분류 순으로 묶어야 한다', () => {
    const shelf = arrangeShelf(list);
    expect(shelf.bundles.map((p) => p.id)).toEqual(['bundle-first-weekend']);
    expect(shelf.groups.map((g) => g.label)).toEqual(['화장실', '세탁조', '침구', '배수구']);
    expect(shelf.groups[1].packs.map((p) => p.id)).toEqual(['washer-drum', 'washer-top', 'creator-lg']);
  });

  it('묶음만·단일만·0건도 처리해야 한다', () => {
    expect(arrangeShelf([list[0]])).toEqual({ bundles: [list[0]], groups: [] });
    expect(arrangeShelf(list.slice(1)).bundles).toEqual([]);
    expect(arrangeShelf([])).toEqual({ bundles: [], groups: [] });
  });

  it('무료·유료 개수를 세야 한다', () => {
    expect(priceCounts(list)).toEqual({ free: 5, paid: 2 });
  });

  it('묶음 구성은 공통 루틴 이름과 기기별 선택지 한 줄로 만들어야 한다', () => {
    const items = [
      { routineId: 'washer-drum', device: 'drum' as const, sortOrder: 1 },
      { routineId: 'washer-top', device: 'top' as const, sortOrder: 2 },
      { routineId: 'bedding-long', device: null, sortOrder: 3 },
      { routineId: 'drain-deep', device: null, sortOrder: 4 },
    ];
    const lines = bundleLines(items, list);
    expect(lines).toHaveLength(3);
    expect(lines[0].choices).toEqual([
      { device: 'drum', title: 'washer-drum' },
      { device: 'top', title: 'washer-top' },
    ]);
    expect(lines.slice(1).map((l) => l.title)).toEqual(['bedding-long', 'drain-deep']);
    // 목록에 없는(비공개) 루틴은 건너뛴다
    expect(bundleLines([{ routineId: 'hidden', device: null, sortOrder: 1 }], list)).toEqual([]);
    expect(lines.map((l) => l.category)).toEqual(['washer', 'bedding', 'drain']);
    expect(bundleComposition(lines)).toBe('세탁기·침구·주방 배수구 루틴 3개 구성 · 없는 일정만 추가');
  });

  it('구성을 확인하지 못하면 개수를 단정하지 않아야 한다', () => {
    expect(bundleComposition([])).toBeNull();
  });

  it('가격 조건은 개별 가이드 무료·일부 보유 시 같은 가격을 말해야 한다', () => {
    expect(bundlePriceNote()).toBe('이 묶음의 개별 가이드는 무료예요. 일부 루틴을 이미 담아도 묶음 가격은 같아요.');
  });

  it('장소 숫자는 공개 데이터에서 계산하고 전체에만 묶음을 넣어야 한다', () => {
    const counts = placeCounts(list, null);
    expect(counts.all).toBe(7);
    expect(counts.byPlace).toEqual({ washer: 3, bedding: 1, bathroom: 1, drain: 1 });
    // 테마가 걸리면 그 테마 안에서 센다
    const themed = [{ ...list[0], theme: 'starter' as const }, { ...list[6], theme: 'starter' as const }, ...list.slice(1, 6)];
    expect(placeCounts(themed, 'starter')).toEqual({ all: 2, byPlace: { washer: 1, bedding: 0, bathroom: 0, drain: 0 } });
  });

  it('묶음 홍보 면은 기본 전체 목록에서만 보여야 한다', () => {
    expect(showsBundlePromo({ category: null, theme: null })).toBe(true);
    expect(showsBundlePromo({ category: 'washer', theme: null })).toBe(false);
    expect(showsBundlePromo({ category: null, theme: 'starter' })).toBe(false);
  });
});
