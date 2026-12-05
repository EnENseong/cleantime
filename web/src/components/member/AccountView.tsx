import { redirect } from 'next/navigation';
import Link from 'next/link';
import { PRIVACY_PATH } from '@/lib/privacy';
import { signOutAction } from '@/app/account/actions';
import { loginHref } from '@/lib/auth/redirect';
import { pointsText } from '@/lib/member/apply';
import { getMyBalance } from '@/lib/member/purchases';
import type { Role } from '@/lib/auth/role';
import { listMyApplications } from '@/lib/creator/applications';
import { createServerSupabase } from '@/lib/supabase/server';
import { CreatorSection } from '../creator/CreatorSection';
import ui from '../ui.module.css';
import styles from './member.module.css';

const ROLE_LABEL: Record<string, string> = { user: '일반 사용자', creator: '제작자', admin: '운영자' };
const PROVIDER_LABEL: Record<string, string> = { email: '이메일', google: 'Google' };

const dateTime = (iso: string | undefined | null) =>
  iso
    ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
    : '—';

const ROLES: readonly Role[] = ['user', 'creator', 'admin'];

/**
 * A02 내 계정: Auth 서버·profiles에서 확인한 값과 본인 모의 잔액(10회차, 지갑 행이 없으면 0P).
 * 11-1회차: 역할 아래에 ‘제작자’ 구역(신청 전·검토 중·반려·제작자). 역할은 요청마다 DB에서 다시 읽어
 * 승인 직후 같은 세션에서 새로고침하면 바로 ‘제작자’가 된다.
 */
export async function AccountView({ applied = false }: { applied?: boolean }) {
  const supabase = await createServerSupabase();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const user = data.user;
  if (!user) redirect(loginHref('/account'));
  const [{ data: profile }, balance, applications] = await Promise.all([
    supabase!.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    getMyBalance(),
    listMyApplications(user.id),
  ]);
  const role = ROLES.includes(profile?.role as Role) ? (profile!.role as Role) : null;
  const providers = [...new Set((user.identities ?? []).map((i) => i.provider))]
    .map((p) => PROVIDER_LABEL[p] ?? p)
    .join(', ');

  return (
    <main className={ui.main}>
      <h1 className={ui.h1}>내 계정</h1>
      <section className={styles.card} aria-label="계정 정보">
        <dl className={styles.facts}>
          <div>
            <dt>이메일</dt>
            <dd data-private="true">{user.email ?? '—'}</dd>
          </div>
          <div>
            <dt>역할</dt>
            <dd>{profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role) : '확인 중'}</dd>
          </div>
          <div>
            <dt>로그인 방식</dt>
            <dd>{providers || '—'}</dd>
          </div>
          <div>
            <dt>모의 포인트</dt>
            <dd>{balance.ok ? pointsText(balance.data) : '확인하지 못했어요'}</dd>
          </div>
          <div>
            <dt>가입일</dt>
            <dd>{dateTime(user.created_at)}</dd>
          </div>
          <div>
            <dt>최근 로그인</dt>
            <dd>{dateTime(user.last_sign_in_at)}</dd>
          </div>
        </dl>
        <p className={styles.note}>모의 포인트는 실제 돈이 아니에요. 시연 계정에만 한 번 지급되고, 충전 화면은 없어요.</p>
      </section>
      {role && <CreatorSection role={role} applications={applications.ok ? applications.data : null} justApplied={applied} />}
      <form action={signOutAction} className={styles.actions}>
        <button type="submit" className={ui.button}>
          로그아웃
        </button>
      </form>
      <p className={styles.policyLink}>
        <Link href={PRIVACY_PATH}>개인정보처리방침</Link> · 정보 삭제 요청 방법
      </p>
    </main>
  );
}
