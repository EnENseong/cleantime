import { describe, expect, it } from 'vitest';
import { countByStatus, groupPacks, packHref } from './board';
import type { CreatorPackSummary } from './packs';

const pack = (id: string, status: CreatorPackSummary['status'], updatedAt: string): CreatorPackSummary => ({
  id, title: id, status, updatedAt, submittedAt: null, revision: 1, rejectReason: null, theme: null, publicPackId: null, priceIsPaid: false,
});

describe('제작 공간 묶음 (C01)', () => {
  const packs = [
    pack('a', 'approved', '2026-12-01T00:00:00Z'),
    pack('d1', 'draft', '2026-12-02T00:00:00Z'),
    pack('d2', 'draft', '2026-12-05T00:00:00Z'),
    pack('r', 'rejected', '2026-12-03T00:00:00Z'),
  ];

  it('반려 → 작성 중 → 심사 중 → 공개 중 순서, 빈 묶음은 뺀다', () => {
    expect(groupPacks(packs).map((g) => g.status)).toEqual(['rejected', 'draft', 'approved']);
  });

  it('묶음 안은 최근 변경 순이고 원래 배열은 바꾸지 않는다', () => {
    const before = packs.map((p) => p.id);
    expect(groupPacks(packs)[1].packs.map((p) => p.id)).toEqual(['d2', 'd1']);
    expect(packs.map((p) => p.id)).toEqual(before);
  });

  it('상태별 건수는 0도 센다', () => {
    expect(countByStatus(packs)).toEqual({ rejected: 1, draft: 2, in_review: 0, approved: 1 });
    expect(groupPacks([])).toEqual([]);
  });

  it('작성 중·반려는 편집기로, 심사 중·공개 중은 내역으로', () => {
    expect(packHref({ id: 'x', status: 'draft' })).toBe('/studio/packs/edit?id=x');
    expect(packHref({ id: 'x', status: 'rejected' })).toBe('/studio/packs/edit?id=x');
    expect(packHref({ id: 'x', status: 'in_review' })).toBe('/studio/packs/x');
    expect(packHref({ id: 'x', status: 'approved' })).toBe('/studio/packs/x');
  });
});
