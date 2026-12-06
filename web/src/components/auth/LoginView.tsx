import { getPack } from '@/lib/catalog/catalog';
import Link from 'next/link';
import { PRIVACY_PATH } from '@/lib/privacy';
import { parseAreaParam } from '@/lib/catalog/selection';
import { parseAuthMode } from '@/lib/auth/form';
import { nextIntent, safeNextPath } from '@/lib/auth/redirect';
import { AUTH_NOTICE_TEXT, parseAuthNotice } from '@/lib/auth/oauth';
import ui from '../ui.module.css';
import styles from './auth.module.css';
import { AuthForm } from './AuthForm';
import { GoogleSignIn } from './GoogleSignIn';

type Param = string | string[] | undefined;
const first = (raw: Param) => (Array.isArray(raw) ? raw[0] : raw);
const COUNT = ['', '한', '두', '세', '네', '다섯'];

interface Reason {
  title: string;
  detail?: string;
}

/** 지금 로그인하는 이유: 팩에서 왔으면 고른 곳, 보호 화면에서 왔으면 보던 화면 */
async function reasonFor(next: string | null): Promise<Reason | null> {
  const intent = nextIntent(next);
  if (!intent) return null;
  if (intent.kind === 'page') return { title: '로그인하면 보던 화면으로 돌아가요.' };
  const result = await getPack(intent.packId);
  const pack = result.ok ? result.data : null;
  if (!pack) return { title: '로그인하면 보던 팩으로 돌아가요.' };
  const ids = parseAreaParam(pack, intent.areaIds.join(','));
  if (ids.length === 0) return { title: '로그인하면 보던 팩으로 돌아가요.', detail: pack.title };
  const names = pack.areas.filter((a) => ids.includes(a.id)).map((a) => a.name);
  return {
    title: `로그인하면 고른 ${COUNT[ids.length] ?? ids.length} 곳으로 돌아가요.`,
    detail: `${pack.title} · ${names.join(', ')}`,
  };
}

/** A01 로그인·가입 */
export async function LoginView({ next: rawNext, mode: rawMode, error, notice: rawNotice }: { next: Param; mode: Param; error: Param; notice?: Param }) {
  const next = safeNextPath(first(rawNext));
  const mode = parseAuthMode(rawMode);
  const reason = await reasonFor(next);
  const isSignup = mode === 'signup';
  const notice = parseAuthNotice(error);
  // 12-L: 비밀번호 재설정을 마치고 온 경우(성공 안내라 오류 상자와 다른 모양)
  const passwordChanged = !isSignup && first(rawNotice) === 'password_changed';

  return (
    <main className={ui.main}>
      <div className={styles.wrap}>
        <section className={styles.card} aria-labelledby="auth-title">
          <p className={styles.band}>{isSignup ? '처음이라면 일반 사용자로 가입해요' : '청소때 계정'}</p>
          <div className={styles.body}>
            <h1 className={ui.h1} id="auth-title">
              {isSignup ? '회원가입' : '로그인'}
            </h1>
            {reason && (
              <p className={styles.reason}>
                {reason.title}
                {reason.detail && <span>{reason.detail}</span>}
              </p>
            )}
            {passwordChanged && (
              <p className={styles.success} role="status">
                비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.
              </p>
            )}
            {notice && (
              <p className={styles.info} role="alert">
                {AUTH_NOTICE_TEXT[notice]}
              </p>
            )}
            {/* 복귀 안내는 두 방식 공통. Google은 이메일 입력과 무관한 별도 폼 */}
            <GoogleSignIn next={next} />
            <p className={styles.divider}>
              <span>또는 이메일로</span>
            </p>
            <AuthForm key={mode} mode={mode} next={next} />
          </div>
        </section>
        <p className={styles.policy}>
          {isSignup ? '가입하면' : '로그인하면'} <Link href={PRIVACY_PATH}>개인정보처리방침</Link>에 따라 정보를 처리해요.
        </p>
      </div>
    </main>
  );
}
