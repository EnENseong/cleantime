import Link from 'next/link';
import { listReviews, type PendingReview, type ReviewBoard, type ReviewTab } from '@/lib/admin/reviews';
import { requireAdmin } from '@/lib/auth/role';
import { CATEGORY_LABELS, priceLabel } from '@/lib/catalog/labels';
import tabs from '../creator/creator.module.css';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import styles from './admin.module.css';

const TAB_LABEL: Record<ReviewTab, string> = { in_review: '대기', approved: '승인', rejected: '반려' };

/**
 * M01 팩 심사(12-J). 운영자의 핵심 업무 = 제작자가 공개를 요청한 팩 심사.
 * 위 탭(대기·승인·반려, 건수) → 줄마다 대표 이미지·이름·분류·조건·가격·작성자·요청일. 대기는 먼저 요청한 순.
 * 제작자 신청 심사는 폐지되어 운영 동선에서 뺐고, 지난 기록만 맨 아래 링크로 남긴다.
 */
export async function ReviewList({ tab }: { tab: ReviewTab }) {
  await requireAdmin(tab === 'in_review' ? '/admin/reviews' : `/admin/reviews?status=${tab}`);
  const result = await listReviews(tab);
  return <ReviewListBody board={result.ok ? result.data : null} tab={tab} />;
}

export function ReviewListBody({ board, tab }: { board: ReviewBoard | null; tab: ReviewTab }) {
  const waiting = board?.counts.in_review;
  return (
    <main className={ui.main}>
      <h1 className={ui.h1}>팩 심사{waiting ? ` · 대기 ${waiting}건` : ''}</h1>
      <p className={studio.lead}>제작자가 공개를 요청한 팩이에요. 열어서 준비물·순서·출처를 읽고 승인하거나 반려해요.</p>
      <nav aria-label="심사 상태">
        <ul className={tabs.tabs}>
          {(['in_review', 'approved', 'rejected'] as const).map((t) => (
            <li key={t}>
              <Link href={t === 'in_review' ? '/admin/reviews' : `/admin/reviews?status=${t}`} prefetch={false} aria-current={t === tab ? 'page' : undefined}>
                {TAB_LABEL[t]} {board ? board.counts[t] : ''}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {!board ? (
        <div className={ui.dashedBox} role="alert">
          <p>심사 목록을 불러오지 못했어요. 요청은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/admin/reviews" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : board.rows.length === 0 ? (
        <Empty tab={tab} counts={board.counts} />
      ) : (
        <ul className={styles.list} aria-label={`${TAB_LABEL[tab]} 목록`}>
          {board.rows.map((r) => (
            <Row key={r.id} review={r} tab={tab} />
          ))}
        </ul>
      )}
      <p className={styles.archive}>
        <Link href="/admin/creators" prefetch={false}>
          지난 제작자 신청 기록 (읽기 전용) →
        </Link>
      </p>
    </main>
  );
}

function Empty({ tab, counts }: { tab: ReviewTab; counts: ReviewBoard['counts'] }) {
  if (tab !== 'in_review') return <p className={ui.dashedBox}>{TAB_LABEL[tab]}한 팩이 아직 없어요.</p>;
  return (
    <section className={`${ui.dashedBox} ${styles.empty}`} aria-labelledby="reviews-empty">
      <h2 id="reviews-empty">지금 심사할 팩이 없어요</h2>
      <p>제작자가 공개를 요청하면 먼저 요청한 순서로 여기에 쌓여요. 지금까지 승인 {counts.approved}건 · 반려 {counts.rejected}건이에요.</p>
      {counts.approved > 0 && (
        <Link href="/admin/reviews?status=approved" className={ui.button} prefetch={false}>
          승인한 팩 보기
        </Link>
      )}
    </section>
  );
}

function Row({ review: r, tab }: { review: PendingReview; tab: ReviewTab }) {
  const paid = (r.pricePoints ?? 0) > 0;
  const when = tab === 'in_review' ? `요청 ${r.submittedAt ? whenKst(r.submittedAt) : '—'}` : `처리 ${whenKst(r.updatedAt)}`;
  return (
    <li>
      <Link href={`/admin/reviews/${r.id}`} className={styles.row} prefetch={false}>
        {r.imageUrl ? (
          // 비공개 버킷 서명 주소(만료 있음)
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.imageUrl} alt="" className={styles.thumb} width={96} height={72} />
        ) : (
          <span className={styles.thumb} data-empty="true" aria-hidden="true">
            {r.category ? CATEGORY_LABELS[r.category] : '이미지 없음'}
          </span>
        )}
        <span className={styles.rowMain}>
          <span className={styles.rowTitle}>{r.title}</span>
          <span className={styles.rowFacts}>
            <span className={styles.price} data-paid={paid}>
              {r.pricePoints === null ? '가격 없음' : priceLabel(r.pricePoints)}
            </span>
            {r.category ? CATEGORY_LABELS[r.category] : '분류 없음'} · {r.conditionLabel || '조건 없음'}
          </span>
          <span className={studio.rowMeta}>
            제작자 #{r.ownerTag} · {r.revision}차 · {when}
          </span>
          {tab === 'rejected' && r.rejectReason && <span className={styles.rowReason}>반려 사유: {r.rejectReason}</span>}
        </span>
        <span className={styles.go}>{tab === 'in_review' ? '심사하기' : '열기'} →</span>
      </Link>
    </li>
  );
}
