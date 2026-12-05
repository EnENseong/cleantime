import { moveWorld, resetMoveWorld, setMoveWorld, type MoveWorld } from '@/fixtures/move/world';

/** 대체 처리기 상태 조회(GET) · 처음으로 되돌리며 시나리오 지정(POST) · 실행 중 일부만 바꾸기(PATCH) */
export async function GET() {
  return Response.json(moveWorld());
}

export async function POST(request: Request) {
  resetMoveWorld((await request.json()) as Partial<MoveWorld>);
  return Response.json(moveWorld());
}

export async function PATCH(request: Request) {
  setMoveWorld((await request.json()) as Partial<MoveWorld>);
  return Response.json(moveWorld());
}
