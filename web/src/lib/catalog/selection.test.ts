import { describe, expect, it } from 'vitest';
import { toPackDetail } from './rows';
import { seedFreePackRow } from './seed-source';
import { normalizeAreaIds, parseAreaParam, pendingSelection, previewSelection, stepKey, toggleArea } from './selection';
import type { PackDetail } from './types';

const pack = (id: string): PackDetail => {
  const row = seedFreePackRow(id);
  if (!row) throw new Error(`시드 팩 없음: ${id}`);
  return toPackDetail(row);
};
const bathroom = pack('bathroom-corners');
const names = (list: { name: string }[]) => list.map((x) => x.name);

describe('화장실 부위 선택 (R11)', () => {
  it('처음에는 아무 부위도 고르지 않은 상태로 선택을 안내해야 한다', () => {
    const preview = previewSelection(bathroom, []);
    expect(names(bathroom.areas)).toEqual(['변기 뒤', '세면대 기둥 뒤', '수전 주변', '샤워부스 유리', '거울']);
    expect(preview).toMatchObject({ selectable: true, count: 0, needsSelection: true, supplies: [], stepGroups: [] });
  });

  it('세면대 기둥 뒤 + 수전 주변: 두 부위의 준비물을 중복 없이 합쳐야 한다', () => {
    const preview = previewSelection(bathroom, ['faucet', 'sink-pedestal']);
    expect(preview.count).toBe(2);
    expect(names(preview.areas)).toEqual(['세면대 기둥 뒤', '수전 주변']); // 팩의 부위 순서
    expect(names(preview.supplies)).toEqual([
      '고무장갑', '욕실용 중성 세정제', '낡은 칫솔', '마른 걸레', '구연산', '극세사 천',
    ]);
    expect(preview.stepGroups.map((g) => g.area?.name ?? '공통')).toEqual(['공통', '세면대 기둥 뒤', '수전 주변']);
  });

  it('수전 주변을 해제하면 개수·준비물·방법이 세면대 기둥 뒤 기준으로 줄어야 한다', () => {
    const both = ['sink-pedestal', 'faucet'];
    const after = toggleArea(bathroom, both, 'faucet');
    const preview = previewSelection(bathroom, after);
    expect(after).toEqual(['sink-pedestal']);
    expect(preview.count).toBe(1);
    expect(names(preview.supplies)).toEqual(['고무장갑', '욕실용 중성 세정제', '낡은 칫솔', '마른 걸레']);
    expect(preview.stepGroups.map((g) => g.area?.name ?? '공통')).toEqual(['공통', '세면대 기둥 뒤']);
  });

  it('모두 해제하면 다시 선택 안내로 돌아가야 한다', () => {
    const none = toggleArea(bathroom, ['mirror'], 'mirror');
    expect(previewSelection(bathroom, none).needsSelection).toBe(true);
  });

  it('URL 값은 팩에 있는 부위만, 중복 없이, 팩 순서로 받아야 한다', () => {
    expect(parseAreaParam(bathroom, 'faucet,unknown,sink-pedestal,faucet')).toEqual(['sink-pedestal', 'faucet']);
    expect(parseAreaParam(bathroom, ['mirror', 'toilet-back'])).toEqual(['toilet-back', 'mirror']);
    expect(parseAreaParam(bathroom, undefined)).toEqual([]);
    expect(normalizeAreaIds(bathroom, ['<script>'])).toEqual([]);
  });

  it('5회차로 넘길 선택 정보에 팩 ID·부위 ID·돌아올 주소가 있어야 한다', () => {
    expect(pendingSelection(bathroom, ['faucet', 'sink-pedestal'])).toEqual({
      packId: 'bathroom-corners',
      areaIds: ['sink-pedestal', 'faucet'],
      returnTo: '/packs/bathroom-corners?areas=sink-pedestal,faucet',
    });
    expect(pendingSelection(bathroom, []).returnTo).toBe('/packs/bathroom-corners');
  });
});

describe('부위가 없는 팩', () => {
  it('모든 준비물과 방법을 바로 보여 줘야 한다', () => {
    const drum = pack('washer-drum');
    const preview = previewSelection(drum, []);
    expect(preview).toMatchObject({ selectable: false, needsSelection: false });
    expect(preview.supplies).toHaveLength(4);
    expect(preview.stepGroups).toHaveLength(1);
    expect(preview.supplies[0].shop?.url).toMatch(/^https:\/\/search\.shopping\.naver\.com\//);
  });
});

describe('stepKey (7회차 단계 체크 키)', () => {
  it('DB의 coalesce(area_id, \'\') || \':\' || step_no와 같은 형식', () => {
    expect(stepKey({ areaId: null, stepNo: 1 })).toBe(':1');
    expect(stepKey({ areaId: 'sink-pedestal', stepNo: 5 })).toBe('sink-pedestal:5');
  });
});

describe('U03 요약 대표 준비물·짧은 안내 (11-2C 보완)', () => {
  it('세면대 기둥 뒤·수전 주변: 각 부위 전용 준비물을 하나씩(공통 용품 제외)', async () => {
    const { getPack, resolveCatalogSource } = await import('./catalog');
    const { representativeSupplies, selectionAnnouncement } = await import('./selection');
    const r = await getPack('bathroom-corners', resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
    if (!r.ok || !r.data) throw new Error('팩 없음');
    const names = representativeSupplies(r.data, ['sink-pedestal', 'faucet']).map((s) => s.name);
    expect(names).toEqual(['욕실용 중성 세정제', '구연산']);
    expect(names).not.toContain('고무장갑');
    expect(selectionAnnouncement(r.data, ['sink-pedestal', 'faucet'])).toBe('2곳 선택, 준비물 6가지');
    expect(selectionAnnouncement(r.data, [])).toBe('선택한 곳 없음');
    // 한 곳만 고르면 그 부위 준비물 순서대로(전용이 없으면 앞에서부터)
    expect(representativeSupplies(r.data, ['mirror']).map((s) => s.name)).toEqual(['유리 세정제', '극세사 천']);
  });
});
