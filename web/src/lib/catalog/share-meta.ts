import { cycleLabel, priceLabel } from './labels';
import type { PackSummary } from './types';

/** 공유·검색에 쓰는 팩 정보. 유료 팩도 구매 전 미리보기에 이미 공개된 값만 받는다 */
export type PackShareSource = Pick<PackSummary, 'title' | 'summary' | 'pricePoints' | 'cycleDays'>;

export interface PackShareText {
  /** 탭 제목(틀이 ‘ | 청소때’를 붙인다) */
  title: string;
  /** 공유 카드 제목 */
  shareTitle: string;
  description: string;
}

/**
 * 12-G-2: 팩 상세의 공유 문구. 이름과 공개 소개, 가격·주기만 쓴다.
 * 준비물 전체·방법·출처·이미지 서명 주소와 사용자가 고른 부위(?areas=)는 받지도 않는다.
 */
export function packShareText(pack: PackShareSource): PackShareText {
  const title = pack.title.trim();
  const facts = `${priceLabel(pack.pricePoints)} · ${cycleLabel(pack.cycleDays)}`;
  const summary = pack.summary.trim();
  return {
    title,
    shareTitle: `${title} | 청소때`,
    description: summary ? `${summary} (${facts})` : facts,
  };
}
