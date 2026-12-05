import { resetRoundWorld, roundWorld, setRoundWorld, type RoundWorld } from '@/fixtures/round/world';

/** 대체 처리기 상태 조회(GET) · 처음으로 되돌리며 시나리오 지정(POST) · 실행 중 일부만 바꾸기(PATCH) */
export async function GET() {
  return Response.json(roundWorld());
}

export async function POST(request: Request) {
  resetRoundWorld((await request.json()) as Partial<RoundWorld>);
  return Response.json(roundWorld());
}

export async function PATCH(request: Request) {
  setRoundWorld((await request.json()) as Partial<RoundWorld>);
  return Response.json(roundWorld());
}
