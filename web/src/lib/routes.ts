// 앱 경로 상수. 3회차 예시 일정은 회원의 ‘내 일정’과 분리된 검토용 시연 경로에서만 보여 준다.
export const DEMO_SCHEDULE = '/demo/schedule';
export const demoScheduleHref = (id: string) => `${DEMO_SCHEDULE}/${encodeURIComponent(id)}`;

export const MEMBER_HOME = '/schedule';
/** 11-2A: 비회원 첫 화면은 `/` 전용 랜딩(부위 고르기). 전시관은 모든 방문자가 `/packs`로 연다 */
export const PUBLIC_HOME = '/';
export const CATALOG_HOME = '/packs';
