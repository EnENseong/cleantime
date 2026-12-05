/**
 * 11-2E-3B: ‘방금 이 화면에서 처음 완료했다’는 표시. 완료 연출을 한 번만 재생하는 데 쓴다.
 * 메모리에만 두므로 새로고침하거나 다른 탭에서 열면 없다.
 */
let fresh: { scheduleId: string; roundNo: number } | null = null;

export function markCompleted(scheduleId: string, roundNo: number): void {
  fresh = { scheduleId, roundNo };
}

/** 같은 일정의 같은 회차면 true. 맞지 않아도 지워서 다른 일정에 남지 않게 한다 */
export function takeCompleted(scheduleId: string, roundNo: number): boolean {
  const hit = fresh?.scheduleId === scheduleId && fresh.roundNo === roundNo;
  fresh = null;
  return hit;
}

export function forgetCompleted(): void {
  fresh = null;
}
