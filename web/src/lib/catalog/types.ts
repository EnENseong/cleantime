// 공개 전시관 도메인 타입 (DB 행을 검증·변환한 뒤의 모양)

export const PACK_CATEGORIES = ['washer', 'bedding', 'bathroom', 'drain'] as const;
export type PackCategory = (typeof PACK_CATEGORIES)[number];
/** 11회차: 공개 팩 분류는 청소 분류 + 운영 묶음(bundle). 제작자 작성 폼은 PACK_CATEGORIES만 쓴다 */
export const CATALOG_CATEGORIES = [...PACK_CATEGORIES, 'bundle'] as const;
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number];

/** 9회차 전시 테마 (와이어프레임: 자취 입문 · 미뤄둔 청소). 시스템 팩은 아직 테마가 없다 */
export const PACK_THEMES = ['starter', 'overdue'] as const;
export type PackTheme = (typeof PACK_THEMES)[number];

export interface ShopLink {
  url: string;
  label: string;
}

export interface Supply {
  id: string;
  name: string;
  purpose: string;
  criteria: string | null;
  shop: ShopLink | null;
}

/** 화장실 팩처럼 사용자가 직접 고르는 청소 부위 (R11) */
export interface PackArea {
  id: string;
  name: string;
  description: string;
}

/** areaId가 null이면 팩 공통, 값이 있으면 그 부위를 골랐을 때만 필요 */
export interface PackSupplyLink {
  areaId: string | null;
  supply: Supply;
}

export interface PackStep {
  areaId: string | null;
  /** pack_steps.step_no. (areaId, stepNo)가 팩 안에서 단계를 구별한다 (7회차 단계 체크 키) */
  stepNo: number;
  body: string;
}

export interface PackSummary {
  id: string;
  title: string;
  summary: string;
  category: CatalogCategory;
  conditionLabel: string;
  pricePoints: number;
  /** null이면 등록할 때 사용자가 직접 정한다 */
  cycleDays: number | null;
  areaCount: number;
  theme: PackTheme | null;
  /** 10회차 D14 구매 전 미리보기: 준비물 예시 이름(최대 2개)과 준비물·단계 개수. 누구에게나 공개 */
  previewSupplies: string[];
  supplyCount: number;
  stepCount: number;
}

/** 본문 열람: 무료 팩·구매한 유료 팩은 full, 그 밖의 유료 팩은 preview(본문·출처 없음) */
export type PackAccess = 'full' | 'preview';

export interface PackDetail extends PackSummary {
  areas: PackArea[];
  supplies: PackSupplyLink[];
  steps: PackStep[];
  /** 상세 출처. preview면 null */
  source: string | null;
  access: PackAccess;
  isDemoContent: boolean;
  /** 비공개 버킷 안의 경로(승인된 팩만 공개 읽기 허용). 화면에는 요청마다 만든 짧은 서명 주소를 쓴다 */
  imagePath: string | null;
  imageUrl: string | null;
}
