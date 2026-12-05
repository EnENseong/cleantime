import { NextResponse, type NextRequest } from 'next/server';
import { callbackOutcome, failureNotice, loginWithNotice } from '@/lib/auth/oauth';
import { withRestoreMarker } from '@/lib/auth/redirect';
import { createServerSupabase } from '@/lib/supabase/server';

/**
 * 이메일 확인 링크와 Google 로그인이 함께 돌아오는 곳.
 * 같은 브라우저면 code를 세션으로 바꿔 복귀 주소(같은 팩·선택)로 보낸다.
 * 취소·만료·다른 브라우저 등으로 실패하면 같은 복귀 주소를 들고 로그인 화면으로, 흐름에 맞는 안내와 함께.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const outcome = callbackOutcome(searchParams);
  if (outcome.type === 'login') return NextResponse.redirect(new URL(outcome.to, origin));

  const supabase = await createServerSupabase();
  const result = supabase ? await supabase.auth.exchangeCodeForSession(outcome.code) : null;
  if (result && !result.error) {
    return NextResponse.redirect(new URL(withRestoreMarker(outcome.next), origin));
  }
  console.error('[auth] 콜백 세션 교환 실패:', result?.error?.code ?? result?.error?.message ?? '설정 없음');
  const notice = failureNotice(new URLSearchParams({ flow: searchParams.get('flow') ?? '', error: 'exchange_failed' }));
  return NextResponse.redirect(new URL(loginWithNotice(outcome.next, notice), origin));
}
