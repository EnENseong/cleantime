/**
 * 12-H: 모바일 스크롤 안정화의 판정(순수 함수).
 * - 그림이 스크롤을 따라가는 방식: 마우스·트랙패드는 보간 + 정착, 터치는 스크롤 위치 그대로
 * - 화면 높이 단위: 터치 기기는 주소창·앱 막대로 높이가 조금 바뀌어도 장면 길이를 다시 계산하지 않는다
 * - 캔버스 자리: 마지막 장면은 자기 구역 안의 캔버스에서 그린다
 */

/** follow = 보간 + 정착(PC 휠), direct = 실제 스크롤 위치(터치 관성 스크롤과 다투지 않게) */
export type ScrollMode = 'follow' | 'direct';

/** 진단용 덮어쓰기(?scroll=follow|direct)는 진단 화면이 켜진 빌드에서만 넘어온다 */
export function pickScrollMode(touchOnly: boolean, override?: string | null): ScrollMode {
  if (override === 'follow' || override === 'direct') return override;
  return touchOnly ? 'direct' : 'follow';
}

export interface ViewSize {
  width: number;
  /** 100svh(px) */
  height: number;
}

/** 이보다 크게 높이가 바뀌면(화면 분할·회전에 가까운 변화) 새 높이를 쓴다 */
const BIG_CHANGE = 0.25;

/**
 * 터치 기기의 높이 단위를 바꿀지. 폭이 바뀌면(회전) 바꾸고,
 * 주소창·앱 막대처럼 높이만 조금 바뀌면 그대로 둔다 — 바꾸면 장면 길이가 화면 높이의 수 배로 늘거나 줄어
 * 같은 스크롤 위치에서 문서가 수백 px 밀린다.
 */
export function shouldRelock(locked: ViewSize | null, next: ViewSize): boolean {
  if (!locked) return true;
  if (Math.abs(locked.width - next.width) >= 1) return true;
  return Math.abs(next.height - locked.height) > locked.height * BIG_CHANGE;
}

/** room = 화면 고정 캔버스(첫 장면들), again = 마지막 장면 구역 안의 캔버스 */
export type CanvasHost = 'room' | 'again';

/**
 * 캔버스를 둘 곳. 두 장면 사이(준비물 구역이 화면을 채울 때)는 그대로 두어
 * 경계를 오갈 때 캔버스를 자꾸 옮기지 않는다.
 */
export function pickHost(current: CanvasHost, { opening, again }: { opening: boolean; again: boolean }): CanvasHost {
  if (opening) return 'room'; // 첫 장면들은 구역을 넘나들며 움직이므로 화면 고정 캔버스가 맡는다
  if (again) return 'again';
  return current;
}
