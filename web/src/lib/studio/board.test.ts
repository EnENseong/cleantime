import { describe, expect, it } from 'vitest';
import { BOARD_ACTION, groupPacks, packHref } from './board';
import type { CreatorPackSummary } from './packs';

const pack = (id: string, status: CreatorPackSummary['status'], updatedAt: string): CreatorPackSummary => ({
  id, title: id, status, updatedAt, submittedAt: null, revision: 1, rejectReason: null, theme: null, publicPackId: null, priceIsPaid: false,
});

describe('내가 만든 청소법 묶음 (C01)', () => {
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

  it('팩이 없으면 묶음도 없다', () => {
    expect(groupPacks([])).toEqual([]);
  });

  it('작성 중·반려는 편집기로, 심사 중은 제출 내용으로, 공개 중은 전시관으로', () => {
    const at = (status: CreatorPackSummary['status'], publicPackId: string | null = null) => packHref({ id: 'x', status, publicPackId });
    expect(at('draft')).toBe('/studio/packs/edit?id=x');
    expect(at('rejected')).toBe('/studio/packs/edit?id=x');
    expect(at('in_review')).toBe('/studio/packs/x');
    expect(at('approved', 'creator-x')).toBe('/packs/creator-x');
  });

  it('공개 ID를 못 읽은 공개 중 팩은 내역으로', () => {
    expect(packHref({ id: 'x', status: 'approved', publicPackId: null })).toBe('/studio/packs/x');
  });

  it('상태마다 행동 문구가 있다', () => {
    expect(BOARD_ACTION).toEqual({ draft: '이어서 작성', in_review: '제출 내용 보기', rejected: '사유 확인·수정', approved: '전시관에서 보기' });
  });
});
