import type { PackRow, SupplyRow } from './rows';
import { SEED_PACKS, SEED_SUPPLIES, type SeedPack } from './seed';

const SUPPLY_BY_ID = new Map<string, SupplyRow>(SEED_SUPPLIES.map((s) => [s.id, s]));

/** 시드 팩을 Supabase(PostgREST) 중첩 응답과 같은 모양의 행으로 바꾼다 */
export function seedToRow(pack: SeedPack): PackRow {
  const { areas, supplies, steps, ...base } = pack;
  return {
    ...base,
    pack_areas: areas.map((a, i) => ({ ...a, sort_order: i + 1 })),
    pack_supplies: supplies.map(([areaId, supplyId], i) => ({
      area_id: areaId,
      sort_order: i + 1,
      supplies: SUPPLY_BY_ID.get(supplyId) ?? null,
    })),
    pack_steps: steps.map(([areaId, body], i) => ({ area_id: areaId, step_no: i + 1, body })),
  };
}

/** RLS 정책과 같은 조건: 승인된 무료 팩만 */
const isPublicFree = (p: SeedPack) => p.status === 'approved' && p.price_points === 0;

export function seedFreePackRows(): PackRow[] {
  return SEED_PACKS.filter(isPublicFree)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(seedToRow);
}

export function seedFreePackRow(id: string): PackRow | null {
  const pack = SEED_PACKS.find((p) => p.id === id && isPublicFree(p));
  return pack ? seedToRow(pack) : null;
}
