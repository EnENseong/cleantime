import Link from 'next/link';
import { requireCreator } from '@/lib/auth/role';
import { listMyPacks, type CreatorPackSummary } from '@/lib/studio/packs';
import { studioTermsGate } from '../creator/studioGate';
import ui from '../ui.module.css';
import { STATUS_LABEL, whenKst } from './format';
import styles from './studio.module.css';

/**
 * C01 내 팩: 새 팩 작성 + 본인 팩 이름·상태. 빈 목록과 조회 실패를 구분한다.
 * 11-1회차: 현재 제작자 약관에 동의하지 않은 기존 제작자는 맨 위에서 한 번 동의를 받는다(목록·판매 내역은 그대로 열람).
 */
export async function StudioHome() {
  const session = await requireCreator('/studio');
  const [result, gate] = await Promise.all([listMyPacks(), studioTermsGate(session.user.id, 'home')]);

  return (
    <main className={ui.main}>
      <div className={styles.head}>
        <h1 className={ui.h1}>내 팩</h1>
        <div className={styles.headActions}>
          <Link href="/studio/sales" className={`${styles.tool} ${styles.secondary} ${styles.linkButton}`}>
            판매 내역
          </Link>
          <Link href="/studio/packs/edit" className={ui.button}>
            새 팩 작성
          </Link>
        </div>
      </div>
      {gate}
      <p className={styles.lead}>초안은 나만 볼 수 있어요. 전시를 신청하면 운영자 심사가 끝날 때까지 수정할 수 없어요.</p>
      {!result.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>내 팩 목록을 불러오지 못했어요. 저장한 팩은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/studio" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : result.data.length === 0 ? (
        <section className={ui.dashedBox} aria-labelledby="studio-empty">
          <h2 id="studio-empty">아직 만든 팩이 없어요</h2>
          <p>이름만 적어도 초안으로 저장해 두고, 나중에 이어서 쓸 수 있어요.</p>
          <Link href="/studio/packs/edit" className={ui.button}>
            첫 팩 만들기
          </Link>
        </section>
      ) : (
        <ul className={styles.list} aria-label="내 팩 목록">
          {result.data.map((pack) => (
            <PackRow key={pack.id} pack={pack} />
          ))}
        </ul>
      )}
    </main>
  );
}

function PackRow({ pack }: { pack: CreatorPackSummary }) {
  const meta =
    pack.status === 'draft'
      ? `마지막 저장 ${whenKst(pack.updatedAt)}`
      : pack.status === 'rejected'
        ? `${pack.revision}차 반려 · 사유를 확인하고 고쳐 다시 신청할 수 있어요`
        : pack.status === 'approved'
          ? `승인 · 전시관에 공개 중`
          : `${pack.revision}차 신청 ${whenKst(pack.submittedAt ?? pack.updatedAt)}`;
  return (
    <li>
      <Link href={`/studio/packs/${pack.id}`} className={styles.row}>
        <span className={styles.rowTitle}>{pack.title}</span>
        <span className={styles.badge} data-status={pack.status}>
          {STATUS_LABEL[pack.status]}
        </span>
        <span className={styles.rowMeta}>{meta}</span>
      </Link>
    </li>
  );
}
