import type { CreatorPackSummary, PackStatus } from './packs';

/**
 * C01 내가 만든 청소법 묶음(12-J, 12-K 이름 변경, 순수). 할 일이 있는 것부터: 반려(고칠 것) → 작성 중 → 심사 중 → 공개 중.
 * 빈 묶음은 빼고, 묶음 안은 최근 변경 순.
 */
export const BOARD_ORDER: readonly PackStatus[] = ['rejected', 'draft', 'in_review', 'approved'];

export const BOARD_TITLE: Record<PackStatus, string> = {
  rejected: '반려됨',
  draft: '작성 중',
  in_review: '심사 중',
  approved: '공개 중',
};

/** 12-K: 상태마다 다음 행동 하나(줄 오른쪽 글자) */
export const BOARD_ACTION: Record<PackStatus, string> = {
  draft: '이어서 작성',
  in_review: '제출 내용 보기',
  rejected: '사유 확인·수정',
  approved: '전시관에서 보기',
};

export interface BoardGroup {
  status: PackStatus;
  packs: CreatorPackSummary[];
}

export function groupPacks(packs: readonly CreatorPackSummary[]): BoardGroup[] {
  return BOARD_ORDER.map((status) => ({
    status,
    packs: packs.filter((p) => p.status === status).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  })).filter((g) => g.packs.length > 0);
}

/**
 * 줄을 눌렀을 때 갈 곳: 작성 중·반려는 편집기(반려 사유가 폼 위에 보인다), 심사 중은 읽기 전용 제출 내용,
 * 공개 중은 전시관 상세(12-K). 공개 ID를 못 읽었으면 내역으로.
 */
export function packHref(p: Pick<CreatorPackSummary, 'id' | 'status' | 'publicPackId'>): string {
  if (p.status === 'draft' || p.status === 'rejected') return `/studio/packs/edit?id=${p.id}`;
  if (p.status === 'approved' && p.publicPackId) return `/packs/${p.publicPackId}`;
  return `/studio/packs/${p.id}`;
}
