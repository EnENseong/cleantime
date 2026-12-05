import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { getSessionRole } from '@/lib/auth/role';
import { getCurrentTerms, listMyApplications } from '@/lib/creator/applications';
import { whenKst } from '../studio/format';
import ui from '../ui.module.css';
import { CreatorApplyForm } from './CreatorApplyForm';
import styles from './creator.module.css';
import { TermsText } from './TermsText';

/**
 * A04 제작자 신청 (/account/creator). 일반 사용자만 폼을 본다.
 * - 처음: 빈 문장 + 약관 전문 + 비어 있는 동의 → ‘제작자 신청하기’
 * - 반려 뒤: 반려 사유·지난 문장을 위에 두고, 지난 문장을 채운 폼 + 현재 약관에 다시 동의 → ‘고쳐서 다시 신청’
 * - 대기 중·제작자·운영자: 폼 없이 내 계정으로 안내
 */
export async function CreatorApplyView() {
  const session = await getSessionRole();
  if (!session) redirect(loginHref('/account/creator'));
  if (session.role !== 'user') redirect('/account');

  const [applications, terms] = await Promise.all([listMyApplications(session.user.id), getCurrentTerms()]);
  if (!applications.ok || !terms.ok) {
    return (
      <main className={ui.main}>
        <BackLink />
        <h1 className={ui.h1}>제작자 신청 화면을 불러오지 못했어요</h1>
        <div className={ui.dashedBox} role="alert">
          <p>잠시 후 다시 시도해 주세요. 이미 보낸 신청은 그대로 있어요.</p>
          <a className={ui.button} href="/account/creator">
            다시 시도
          </a>
        </div>
      </main>
    );
  }

  const latest = applications.data[0] ?? null;
  if (latest?.status === 'pending') redirect('/account');
  const rejected = latest?.status === 'rejected' ? latest : null;

  return (
    <main className={ui.main}>
      <BackLink />
      <h1 className={ui.h1}>{rejected ? `제작자 신청 고쳐서 다시 보내기 · ${rejected.revision + 1}차` : '제작자 신청'}</h1>
      {rejected ? (
        <section className={styles.section} aria-labelledby="rejected-h" style={{ marginTop: 0, marginBottom: 'var(--s5)' }}>
          <span className={styles.status} data-status="rejected">
            {rejected.revision}차 반려 · {rejected.decidedAt ? whenKst(rejected.decidedAt) : ''}
          </span>
          <h2 id="rejected-h">운영자가 남긴 반려 사유</h2>
          <p className={styles.quote} style={{ borderLeftColor: 'var(--c-overdue)' }}>
            {rejected.rejectReason}
          </p>
          <p className={styles.quoteLabel}>지난 신청 문장 · 아래 칸에 채워 두었어요</p>
          <p className={styles.quote}>{rejected.pitch}</p>
        </section>
      ) : (
        <p className={styles.meta} style={{ margin: 'var(--s2) 0 var(--s5)', maxWidth: 640 }}>
          두 가지만 받아요: 만들고 싶은 팩 한 문장과 제작자 약관 동의. 운영자가 청소 주제인지, 어떤 공간·부위를 다루는지 보고 승인해요.
        </p>
      )}
      <CreatorApplyForm
        key={latest?.id ?? 'first'}
        termsVersion={terms.data.version}
        basedOn={latest?.revision ?? 0}
        initialPitch={rejected?.pitch ?? ''}
        terms={<TermsText terms={terms.data} headingId="apply-terms-h" />}
        submitLabel={rejected ? '고쳐서 다시 신청' : '제작자 신청하기'}
      />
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
