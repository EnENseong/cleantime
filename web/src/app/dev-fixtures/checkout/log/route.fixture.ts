import { listCalls, resetCalls } from '@/fixtures/checkout/log';

/** 대체 처리기 호출 기록 조회(GET)·초기화(DELETE). CHECKOUT_FIXTURES=1 빌드에만 있다 */
export async function GET() {
  return Response.json(listCalls());
}

export async function DELETE() {
  resetCalls();
  return Response.json([]);
}
