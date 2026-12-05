import type { CreatorPackSummary, PackStatus } from './packs';

/**
 * C01 제작 공간 묶음(12-J, 순수). 할 일이 있는 것부터: 반려(고칠 것) → 작성 중 → 심사 중 → 공개 중.
 * 빈 묶음은 빼고, 묶음 안은 최근 변경 순.
 */
export const BOARD_ORDER: readonly PackStatus[] = ['rejected', 'draft', 'in_review', 'approved'];

export const BOARD_TITLE: Record<PackStatus, string> = {
  rejected: '반려 · 고쳐서 다시 요청',
  draft: '작성 중',
  in_review: '심사 중',
  approved: '공개 중',
};

export interface BoardGroup {
  status: PackStatus;
  packs: CreatorPackSummary[];
}

export function countByStatus(packs: readonly CreatorPackSummary[]): Record<PackStatus, number> {
  return BOARD_ORDER.reduce(
    (acc, s) => ({ ...acc, [s]: packs.filter((p) => p.status === s).length }),
    {} as Record<PackStatus, number>,
  );
}

export function groupPacks(packs: readonly CreatorPackSummary[]): BoardGroup[] {
  return BOARD_ORDER.map((status) => ({
    status,
    packs: packs.filter((p) => p.status === status).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  })).filter((g) => g.packs.length > 0);
}

/** 줄을 눌렀을 때 갈 곳: 작성 중·반려는 바로 편집기, 심사 중·공개 중은 읽기 전용 내역 */
export function packHref(p: Pick<CreatorPackSummary, 'id' | 'status'>): string {
  return p.status === 'draft' || p.status === 'rejected' ? `/studio/packs/edit?id=${p.id}` : `/studio/packs/${p.id}`;
}
