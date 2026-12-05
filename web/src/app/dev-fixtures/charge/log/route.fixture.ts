import { connection } from 'next/server';
import { chargeWorld, resetChargeWorld } from '@/fixtures/charge/world';

/** 충전 대체 처리기 호출 기록(GET). CHECKOUT_FIXTURES=1 빌드에만 있다 */
export async function GET() {
  await connection();
  return Response.json(chargeWorld());
}

/** 초기화: DELETE ?balance=300 */
export async function DELETE(request: Request) {
  resetChargeWorld(Number(new URL(request.url).searchParams.get('balance')) || 300);
  return Response.json(chargeWorld());
}
