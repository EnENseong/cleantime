import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { buildSeedSql } from '../../../scripts/generate-seed-sql.mjs';
import { getPack, listPacks, resolveCatalogSource } from './catalog';
import { cycleLabel, filterByCategory, parseCategory, priceLabel } from './labels';
import { CatalogDataError, safeShopUrl, toPackDetail, type PackRow } from './rows';
import { SEED_PACKS } from './seed';
import { seedToRow } from './seed-source';

const seed = resolveCatalogSource({ CATALOG_SOURCE: 'seed' });

describe('데이터 출처 결정', () => {
  it('환경변수가 없으면 시드, 있으면 Supabase를 써야 한다', () => {
    expect(resolveCatalogSource({}).kind).toBe('seed');
    expect(resolveCatalogSource({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' }).kind).toBe('seed');
    const sb = resolveCatalogSource({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' });
    expect(sb).toMatchObject({ kind: 'supabase', supabase: { url: 'https://abc.supabase.co', key: 'k' } });
    expect(resolveCatalogSource({ NEXT_PUBLIC_SUPABASE_URL: 'http://x', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'k' }).kind).toBe('seed');
  });
});

describe('공개 팩 조회 (시드)', () => {
  it('승인된 무료 팩 5개만 정렬해 돌려줘야 한다', async () => {
    const result = await listPacks(seed);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.map((p) => p.id)).toEqual(['bathroom-corners', 'washer-drum', 'washer-top', 'bedding-long', 'drain-deep']);
    expect(result.data[0]).toMatchObject({ cycleDays: null, areaCount: 5, pricePoints: 0 });
  });

  it('초안·없는·잘못된 주소의 팩은 null이어야 한다', async () => {
    for (const id of ['window-frame', 'nope', '../etc', 'BATHROOM']) {
      const result = await getPack(id, seed);
      expect(result.ok && result.data, id).toBeNull();
    }
  });

  it('조회 실패와 0건을 구분해야 한다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failed = await listPacks(resolveCatalogSource({ CATALOG_SOURCE: 'seed-error' }));
    expect(failed).toMatchObject({ ok: false, message: expect.stringContaining('불러오지 못했어요') });
    const empty = await listPacks(resolveCatalogSource({ CATALOG_SOURCE: 'seed-empty' }));
    expect(empty).toMatchObject({ ok: true, data: [] });
  });
});

describe('표시 문구와 필터', () => {
  it('무료·직접 설정·주기를 표시해야 한다', () => {
    expect(priceLabel(0)).toBe('무료');
    expect(priceLabel(2500)).toBe('2,500P');
    expect(cycleLabel(null)).toBe('직접 설정');
    expect(cycleLabel(30)).toBe('30일마다');
  });

  it('조건 필터는 알 수 없는 값을 전체로 처리해야 한다', async () => {
    const result = await listPacks(seed);
    if (!result.ok) throw new Error();
    expect(parseCategory('washer')).toBe('washer');
    expect(parseCategory('window')).toBeNull();
    expect(filterByCategory(result.data, 'washer').map((p) => p.id)).toEqual(['washer-drum', 'washer-top']);
    expect(filterByCategory(result.data, null)).toHaveLength(5);
  });
});

describe('행 검증', () => {
  it('구매처는 https 주소만 허용해야 한다', () => {
    expect(safeShopUrl('javascript:alert(1)')).toBeNull();
    expect(safeShopUrl('http://shop.example')).toBeNull();
    expect(safeShopUrl('not a url')).toBeNull();
    expect(safeShopUrl('https://shop.example/a?b=1')).toBe('https://shop.example/a?b=1');
  });

  it('없는 부위를 가리키거나 분류가 이상한 행은 거부해야 한다', () => {
    const row = seedToRow(SEED_PACKS[0]);
    const badArea: PackRow = { ...row, pack_steps: [{ area_id: 'nowhere', step_no: 1, body: 'x' }] };
    expect(() => toPackDetail(badArea)).toThrow(CatalogDataError);
    expect(() => toPackDetail({ ...row, category: 'kitchen' })).toThrow(CatalogDataError);
  });
});

describe('10회차 D14: 유료 팩 미리보기 변환', () => {
  const free = seedToRow(SEED_PACKS.find((p) => p.id === 'washer-drum')!);
  const paidPreview: PackRow = {
    ...free, id: 'creator-x', price_points: 500, source_note: null,
    preview_supplies: ['산소계 세탁조 클리너', '산소계 표백제'], supply_count: 5, step_count: 5,
  };

  it('출처를 받지 못한 유료 팩은 preview: 하위 행이 와도 본문·출처를 버린다', () => {
    const pack = toPackDetail(paidPreview);
    expect(pack).toMatchObject({ access: 'preview', source: null, supplies: [], steps: [], areas: [] });
    expect(pack).toMatchObject({ previewSupplies: ['산소계 세탁조 클리너', '산소계 표백제'], supplyCount: 5, stepCount: 5 });
  });

  it('출처를 받은 유료 팩(구매자)과 무료 팩은 full', () => {
    expect(toPackDetail({ ...paidPreview, source_note: '제조사 안내' })).toMatchObject({ access: 'full', source: '제조사 안내' });
    const freePack = toPackDetail(free);
    expect(freePack.access).toBe('full');
    expect(freePack.steps.length).toBeGreaterThan(0);
  });

  it('미리보기 필드가 없는 시드 행은 준비물 순서의 앞 두 이름과 개수를 쓴다', () => {
    const pack = toPackDetail(free);
    expect(pack.previewSupplies).toEqual(pack.supplies.slice(0, 2).map((s) => s.supply.name));
    expect(pack.supplyCount).toBe(pack.supplies.length);
    expect(pack.stepCount).toBe(pack.steps.length);
  });
});

describe('Supabase 시드 SQL', () => {
  it('supabase/seed.sql이 시드 원본에서 생성한 내용과 같아야 한다 (npm run db:seed-sql)', () => {
    const file = readFileSync(new URL('../../../supabase/seed.sql', import.meta.url), 'utf8');
    expect(file).toBe(buildSeedSql());
  });
});
