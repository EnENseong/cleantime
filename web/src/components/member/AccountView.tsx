import { redirect } from 'next/navigation';
import Link from 'next/link';
import { PRIVACY_PATH } from '@/lib/privacy';
import { signOutAction } from '@/app/account/actions';
import { loginHref } from '@/lib/auth/redirect';
import { getMyBalance } from '@/lib/member/purchases';
import { CHARGE_PATH, WALLET_PATH } from '@/lib/member/return-fill';
import { PointTicket } from '../points/PointParts';
import points from '../points/points.module.css';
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
 * A02 내 계정: 맨 위 포인트 이용권(11-3B, 충전·내역) → 제작자 구역 → 계정 정보 → 로그아웃.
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
      <div className={points.accountTicket}>
        <PointTicket balance={balance.ok ? balance.data : null} fine="구매·충전·적립 기록은 포인트 내역에서 볼 수 있어요">
          <Link href={CHARGE_PATH} className={ui.button}>
            충전하기
          </Link>
          <Link href={WALLET_PATH} className={points.textLink}>
            포인트 내역 →
          </Link>
        </PointTicket>
      </div>
      {role && <CreatorSection role={role} applications={applications.ok ? applications.data : null} justApplied={applied} />}
      <section className={styles.card} aria-label="계정 정보" style={{ marginTop: 'var(--s5)' }}>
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
            <dt>가입일</dt>
            <dd>{dateTime(user.created_at)}</dd>
          </div>
          <div>
            <dt>최근 로그인</dt>
            <dd>{dateTime(user.last_sign_in_at)}</dd>
          </div>
        </dl>
      </section>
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
