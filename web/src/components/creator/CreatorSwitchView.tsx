import Link from 'next/link';
import { redirect } from 'next/navigation';
import { becomeCreatorAction } from '@/app/account/creator/actions';
import { loginHref } from '@/lib/auth/redirect';
import { getSessionRole } from '@/lib/auth/role';
import { getCurrentTerms, listMyApplications, type CreatorTerms } from '@/lib/creator/applications';
import { SWITCH_GUIDE } from '@/lib/creator/terms';
import ui from '../ui.module.css';
import { AgreeForm } from './AgreeForm';
import styles from './creator.module.css';
import { TermsText } from './TermsText';

/**
 * A04 내 청소법 공유하기(12-J). 활동 안내 → 약관 확인·동의 → 제작자로 시작하기 → 제작 공간.
 * 신청서·운영자 승인 없이 일반 회원이 바로 전환한다. 제작자는 제작 공간으로, 운영자는 내 계정으로 보낸다.
 * 예전 방식으로 대기·반려된 신청이 있어도 같은 동의로 전환할 수 있다(기록은 그대로).
 */
export async function CreatorSwitchView() {
  const session = await getSessionRole();
  if (!session) redirect(loginHref('/account/creator'));
  if (session.role === 'creator') redirect('/studio');
  if (session.role !== 'user') redirect('/account');

  const [applications, terms] = await Promise.all([listMyApplications(session.user.id), getCurrentTerms()]);
  if (!terms.ok) {
    return (
      <main className={ui.main}>
        <BackLink />
        <h1 className={ui.h1}>약관을 불러오지 못했어요</h1>
        <div className={ui.dashedBox} role="alert">
          <p>잠시 후 다시 시도해 주세요.</p>
          <a className={ui.button} href="/account/creator">
            다시 시도
          </a>
        </div>
      </main>
    );
  }
  const hadApplication = applications.ok && applications.data.some((a) => a.status !== 'approved');
  return <CreatorSwitchBody terms={terms.data} hadApplication={hadApplication} />;
}

export function CreatorSwitchBody({ terms, hadApplication }: { terms: CreatorTerms; hadApplication: boolean }) {
  return (
    <main className={ui.main}>
      <BackLink />
      <h1 className={ui.h1}>내 청소법 공유하기</h1>
      <p className={styles.lead}>제작자가 되면 지금 계정 그대로 청소 팩을 만들 수 있어요. 내 일정·구매한 팩·포인트는 그대로예요.</p>
      {hadApplication && (
        <p className={styles.oldNote} role="note">
          예전 제작자 신청은 이제 심사하지 않아요. 아래 약관에 동의하면 기다리지 않고 바로 시작할 수 있어요.
        </p>
      )}
      <div className={styles.switchGrid}>
        <section className={styles.guide} aria-labelledby="switch-guide-h">
          <h2 id="switch-guide-h">제작자가 되면</h2>
          <ul>
            {SWITCH_GUIDE.map((g) => (
              <li key={g.mark}>
                <span className={styles.mark}>{g.mark}</span>
                <span>{g.text}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.section} aria-labelledby="switch-terms-h" style={{ marginTop: 0 }}>
          <h2 id="switch-terms-h">약관 확인</h2>
          <AgreeForm
            action={becomeCreatorAction}
            termsVersion={terms.version}
            terms={<TermsText terms={terms} headingId="switch-terms-text" />}
            checkLabel="제작자 약관을 읽고 동의해요"
            submitLabel="제작자로 시작하기"
            pendingLabel="제작자로 바꾸는 중…"
            note={`동의하면 바로 첫 청소법을 작성할 수 있어요. 동의한 약관 버전(${terms.version})과 시각은 서버에 기록돼요.`}
          />
        </section>
      </div>
    </main>
  );
}

function BackLink() {
  return (
    <Link href="/account" className={ui.back}>
      ← 내 계정
    </Link>
  );
}
