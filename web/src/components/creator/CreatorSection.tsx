import Link from 'next/link';
import type { Role } from '@/lib/auth/role';
import type { CreatorApplication } from '@/lib/creator/applications';
import { FocusOnMount } from '../admin/FocusOnMount';
import { whenKst } from '../studio/format';
import ui from '../ui.module.css';
import styles from './creator.module.css';

interface Props {
  role: Role;
  /** 내 신청, 최신 차수부터. null = 불러오지 못함 */
  applications: CreatorApplication[] | null;
  /** 방금 신청을 접수했으면 상태 제목으로 포커스 */
  justApplied: boolean;
}

/**
 * A02 역할 아래 ‘제작자’ 구역. 일반 사용자: 신청 전 / 검토 중 / 반려(사유·지난 문장·고쳐서 다시 신청).
 * 제작자: ‘제작 공간으로’. 운영자에게는 신청 동작을 두지 않는다.
 */
export function CreatorSection({ role, applications, justApplied }: Props) {
  if (role === 'admin') return null;
  const latest = applications?.[0] ?? null;

  if (role === 'creator') {
    return (
      <section className={styles.section} aria-labelledby="creator-h">
        <h2 id="creator-h">제작자</h2>
        <p>
          {latest?.status === 'approved'
            ? `${latest.revision}차 제작자 신청이 ${latest.decidedAt ? whenKst(latest.decidedAt) : ''}에 승인됐어요.`
            : '이 계정은 제작자예요.'}{' '}
          내 일정과 구매한 팩은 그대로 쓸 수 있어요.
        </p>
        <div className={styles.buttons}>
          <Link href="/studio" className={ui.button}>
            제작 공간으로
          </Link>
        </div>
      </section>
    );
  }

  if (applications === null) {
    return (
      <section className={styles.section} aria-labelledby="creator-h" role="alert">
        <h2 id="creator-h">제작자 신청</h2>
        <p>신청 상태를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      </section>
    );
  }

  if (latest?.status === 'pending') {
    return (
      <section className={styles.section} aria-labelledby="creator-h">
        {justApplied && <FocusOnMount targetId="creator-h" />}
        <span className={styles.status} data-status="pending">
          검토 중 · {latest.revision}차
        </span>
        <h2 id="creator-h" tabIndex={-1} role="status">
          제작자 신청을 검토하고 있어요
        </h2>
        <p className={styles.meta}>신청 {whenKst(latest.submittedAt)} · 약관 {latest.termsVersion} 동의</p>
        <p className={styles.quoteLabel}>보낸 문장</p>
        <p className={styles.quote}>{latest.pitch}</p>
        <p>검토하는 동안에도 내 일정과 구매한 팩은 그대로 쓸 수 있어요. 결과는 이 화면에서 알려 드려요.</p>
      </section>
    );
  }

  if (latest?.status === 'rejected') {
    return (
      <section className={styles.section} aria-labelledby="creator-h">
        <span className={styles.status} data-status="rejected">
          반려 · {latest.revision}차
        </span>
        <h2 id="creator-h">제작자 신청이 반려됐어요</h2>
        <p className={styles.quoteLabel}>반려 사유</p>
        <p className={styles.quote} style={{ borderLeftColor: 'var(--c-overdue)' }}>
          {latest.rejectReason}
        </p>
        <p className={styles.quoteLabel}>지난 신청 문장 ({whenKst(latest.submittedAt)})</p>
        <p className={styles.quote}>{latest.pitch}</p>
        <div className={styles.buttons}>
          <Link href="/account/creator" className={ui.button}>
            고쳐서 다시 신청
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="creator-h">
      <h2 id="creator-h">제작자 신청</h2>
      <p>내 청소 방법을 팩으로 만들어 전시관에 올리고 싶다면 신청해요. 만들고 싶은 팩 한 문장과 제작자 약관 동의만 받아요.</p>
      <p className={styles.meta}>승인되면 지금 계정 그대로 제작자가 되고, 일정·구매한 팩은 그대로예요.</p>
      <div className={styles.buttons}>
        <Link href="/account/creator" className={ui.button}>
          제작자 신청하기
        </Link>
      </div>
    </section>
  );
}
