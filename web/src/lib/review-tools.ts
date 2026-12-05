/**
 * 12-B: 화면 아래 검토 도구(DemoPanel)를 그릴지 정한다.
 * 개발 서버(next dev)에서는 항상 보이고, 운영 빌드(배포·next start)에서는 숨긴다.
 * 운영 빌드로 검토할 때만 NEXT_PUBLIC_REVIEW_TOOLS=1로 빌드해 다시 켠다.
 * 시연 경로(/demo/schedule, /demo/agenda) 자체는 그대로 열린다.
 */
export function showReviewTools(nodeEnv: string | undefined, flag: string | undefined): boolean {
  return nodeEnv === 'development' || flag === '1';
}

/** 이 빌드에서 검토용 표시를 그릴지(화면 컴포넌트는 이 값만 본다) */
export const REVIEW_TOOLS_VISIBLE = showReviewTools(process.env.NODE_ENV, process.env.NEXT_PUBLIC_REVIEW_TOOLS);
