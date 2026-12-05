import Link from 'next/link';
import { listPendingReviews, type PendingReview } from '@/lib/admin/reviews';
import { requireAdmin } from '@/lib/auth/role';
import { priceLabel } from '@/lib/catalog/labels';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { AdminTabs } from './AdminTabs';

/** M01 심사 대기: 팩명·적용 조건·가격·신청일(차수). 처리된 신청은 목록에서 빠진다. 빈 목록과 조회 실패 구분 */
export async function ReviewList() {
  await requireAdmin('/admin/reviews');
  const result = await listPendingReviews();
  return (
    <main className={ui.main}>
      <AdminTabs current="packs" />
      <h1 className={ui.h1}>심사 대기</h1>
      <p className={studio.lead}>먼저 신청한 순서예요. 열어서 원문·준비물·순서·출처를 읽고 승인하거나 반려해요.</p>
      {!result.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>심사 목록을 불러오지 못했어요. 신청은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/admin/reviews" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : result.data.length === 0 ? (
        <p className={ui.dashedBox}>지금 심사를 기다리는 신청이 없어요.</p>
      ) : (
        <ul className={studio.list} aria-label="심사 대기 목록">
          {result.data.map((r) => (
            <Row key={r.id} review={r} />
          ))}
        </ul>
      )}
    </main>
  );
}

function Row({ review }: { review: PendingReview }) {
  const paid = (review.pricePoints ?? 0) > 0;
  return (
    <li>
      <Link href={`/admin/reviews/${review.id}`} className={studio.row} prefetch={false}>
        <span className={studio.rowTitle}>{review.title}</span>
        <span className={studio.badge} data-status="in_review">
          {review.revision}차
        </span>
        <span className={studio.rowMeta}>
          {review.conditionLabel || '조건 없음'} · {review.pricePoints === null ? '가격 없음' : priceLabel(review.pricePoints)}
          {paid && ' (유료)'} · 신청 {review.submittedAt ? whenKst(review.submittedAt) : '—'}
        </span>
      </Link>
    </li>
  );
}
