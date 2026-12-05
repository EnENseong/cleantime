import { redirect } from 'next/navigation';
import { moveDueAction, readDueAction } from '@/app/schedule/move-actions';
import { loginHref } from '@/lib/auth/redirect';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { todayInSeoul } from '@/lib/date';
import { getMyScheduleRound } from '@/lib/member/schedules';
import { createServerSupabase, getSessionUser } from '@/lib/supabase/server';
import ui from '../ui.module.css';
import { BackLink, MemberScheduleScreen } from './MemberScheduleScreen';

/**
 * 회원의 U05: 본인의 저장된 일정만 연다(RLS — 다른 회원의 ID는 ‘찾을 수 없음’).
 * 오늘(한국 날짜) 완료한 이력이 있으면 완료 결과, 아니면 현재 회차의 준비물·단계 체크·완료 바.
 * 결과 여부는 일시적인 알림이 아니라 저장된 이력으로 정한다 — 홈에 다녀오거나 다시 로그인해도 같다.
 */
export async function MemberScheduleDetail({ id, from }: { id: string; from: string }) {
  const user = await getSessionUser();
  if (!user) redirect(loginHref(from));
  const result = await getMyScheduleRound(id);
  if (!result.ok) return <DetailMessage title="일정을 불러오지 못했어요" body="잠시 후 다시 시도해 주세요." retry={from} />;
  if (!result.data) return <DetailMessage title="일정을 찾을 수 없어요" body="내 일정에서 다시 골라 주세요." />;

  // 10회차: 세션으로 읽는다 — 구매한 유료 팩은 본문이, 일정만 있고 구매 기록이 없으면 미리보기(본문 없음)가 온다
  const pack = await getPack(result.data.schedule.routineId, resolveCatalogSource(), await createServerSupabase());
  return (
    <MemberScheduleScreen
      {...result.data}
      pack={pack.ok ? pack.data : null}
      today={todayInSeoul()}
      homeHref="/schedule"
      moves={{ move: moveDueAction, read: readDueAction }}
    />
  );
}

function DetailMessage({ title, body, retry }: { title: string; body: string; retry?: string }) {
  return (
    <main className={ui.main}>
      <BackLink href="/schedule" />
      <h1 className={ui.h1}>{title}</h1>
      <div className={ui.dashedBox} role={retry ? 'alert' : undefined}>
        <p>{body}</p>
        {retry && (
          <a className={ui.button} href={retry}>
            다시 시도
          </a>
        )}
      </div>
    </main>
  );
}
