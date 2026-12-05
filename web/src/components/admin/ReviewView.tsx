import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/role';
import { listPackReviews, type PastReview } from '@/lib/admin/reviews';
import { CATEGORY_LABELS, cycleLabel, priceLabel, THEME_LABELS } from '@/lib/catalog/labels';
import { getMyPack, isPackId, type CreatorPack } from '@/lib/studio/packs';
import { STATUS_LABEL, whenKst } from '../studio/format';
import { PackContent } from '../studio/PackContent';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { FocusOnMount } from './FocusOnMount';
import styles from './admin.module.css';
import { ReviewForm } from './ReviewForm';

/**
 * M02 팩 심사(12-J): 머리(대표 이미지·가격·분류·조건·주기·제작자) → 지난 심사 → 소개·준비물·단계·출처 → 승인/반려 칸.
 * 심사 중이 아니면(처리 직후·다른 탭에서 처리됨) 현재 결과와 다음 행동을 보여 준다.
 */
export async function ReviewView({ id }: { id: string }) {
  const from = `/admin/reviews/${encodeURIComponent(id)}`;
  await requireAdmin(from);
  const [result, past] = await Promise.all([
    isPackId(id) ? getMyPack(id) : Promise.resolve({ ok: true as const, data: null }),
    isPackId(id) ? listPackReviews(id) : Promise.resolve({ ok: true as const, data: [] as PastReview[] }),
  ]);

  if (!result.ok || !result.data) {
    return (
      <main className={ui.main}>
        <BackLink />
        <h1 className={ui.h1}>{result.ok ? '신청을 찾을 수 없어요' : '신청을 불러오지 못했어요'}</h1>
        <div className={ui.dashedBox} role={result.ok ? undefined : 'alert'}>
          <p>{result.ok ? '심사 대기 목록에서 다시 골라 주세요.' : '잠시 후 다시 시도해 주세요.'}</p>
          {!result.ok && <a className={ui.button} href={from}>다시 시도</a>}
        </div>
      </main>
    );
  }

  return <ReviewBody pack={result.data} past={past.ok ? past.data : null} />;
}

export function ReviewBody({ pack, past }: { pack: CreatorPack; past: PastReview[] | null }) {
  const price = pack.pricePoints === null ? '가격 없음' : priceLabel(pack.pricePoints);
  return (
    <main className={ui.main}>
      <BackLink />
      <section className={studio.card} aria-labelledby="review-title">
        <p className={studio.band} data-status={pack.status}>
          {pack.status === 'in_review' ? '심사 대기' : STATUS_LABEL[pack.status]} · {pack.revision}차 요청 {pack.submittedAt ? whenKst(pack.submittedAt) : ''}
        </p>
        <div className={`${studio.cardBody} ${styles.summary}`}>
          {pack.imageUrl ? (
            // 비공개 버킷 서명 주소(만료 있음)
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pack.imageUrl} alt={`${pack.title} 대표 이미지`} className={styles.hero} width={320} height={240} />
          ) : (
            <span className={styles.hero} data-empty="true">대표 이미지 없음</span>
          )}
          <div className={styles.summaryText}>
            <h1 className={ui.h1} id="review-title" tabIndex={-1}>
              {pack.title}
            </h1>
            <dl className={studio.facts}>
              <dt>가격</dt>
              <dd>
                <span className={styles.price} data-paid={(pack.pricePoints ?? 0) > 0}>{price}</span>
              </dd>
              <dt>분류</dt>
              <dd>{pack.category ? CATEGORY_LABELS[pack.category] : '없음'}</dd>
              <dt>적용 조건</dt>
              <dd>{pack.conditionLabel || '없음'}</dd>
              <dt>반복 주기</dt>
              <dd>{pack.cycleDays === null ? '없음' : cycleLabel(pack.cycleDays)}</dd>
              <dt>제작자</dt>
              <dd>#{pack.ownerTag ?? '—'}</dd>
            </dl>
          </div>
        </div>
      </section>
      {past && past.length > 0 && <History past={past} />}
      <PackContent pack={pack} withFacts={false} />
      {pack.priceIsPaid && <PaidPreviewCheck pack={pack} />}
      {pack.status === 'in_review' ? (
        <ReviewForm key={pack.revision} packId={pack.id} revision={pack.revision} title={pack.title} priceText={price} />
      ) : (
        <Decided pack={pack} />
      )}
    </main>
  );
}

/** 이 팩의 지난 심사 결과 (재요청이면 직전 반려 사유를 먼저 본다) */
function History({ past }: { past: PastReview[] }) {
  return (
    <section className={styles.history} aria-labelledby="past-h">
      <h2 id="past-h">지난 심사 {past.length}건</h2>
      <ol>
        {past.map((r) => (
          <li key={r.revision}>
            <span className={studio.badge} data-status={r.decision}>
              {r.revision}차 {r.decision === 'approved' ? '승인' : '반려'}
            </span>
            <span>
              {r.decision === 'rejected' ? r.reason : `${r.theme ? THEME_LABELS[r.theme] : ''} 테마로 공개`} · {whenKst(r.decidedAt)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * 10회차 D14: 유료 팩은 승인하면 이 내용만 구매 전에 공개된다(소개·준비물 앞 두 가지·개수·단계 수).
 * 운영자가 예시 문구가 본문을 그대로 옮기지 않았는지, 결과를 정확히 설명하는지 심사 때 본다.
 */
function PaidPreviewCheck({ pack }: { pack: CreatorPack }) {
  const names = pack.supplies.slice(0, 2).map((s) => s.name);
  const rest = Math.max(pack.supplies.length - names.length, 0);
  return (
    <section className={studio.previewBox} aria-labelledby="paid-preview" style={{ marginTop: 'var(--s5)' }}>
      <p id="paid-preview">
        <b>구매 전 미리보기로 공개되는 내용 · {(pack.pricePoints ?? 0).toLocaleString('ko-KR')}P</b>
      </p>
      <p>소개: {pack.summary || '(비어 있음)'}</p>
      <p>
        준비물 예시: {names.join(', ') || '(없음)'}
        {rest > 0 && ` 외 ${rest}가지`} · 방법 {pack.steps.length}단계
      </p>
      <p className={studio.hint}>나머지 준비물의 용도·기준, 방법 원문, 출처는 구매한 회원에게만 열려요.</p>
    </section>
  );
}

/** 처리 결과와 다음 행동 (처리 직후 이 제목으로 포커스) */
function Decided({ pack }: { pack: CreatorPack }) {
  return (
    <section className={studio.next} aria-labelledby="decided-title" role="status">
      <FocusOnMount targetId="decided-title" />
      <h2 id="decided-title" tabIndex={-1} style={{ margin: '0 0 var(--s2)' }}>
        {pack.status === 'approved'
          ? `승인했어요 · ${pack.theme ? THEME_LABELS[pack.theme] : ''} 테마로 전시관에 공개 중`
          : `반려했어요 · 제작자가 고쳐 다시 요청하면 대기 목록에 다시 나타나요`}
      </h2>
      {pack.status === 'rejected' && <p className={studio.reason}>{pack.rejectReason}</p>}
      <p style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s3)', marginTop: 'var(--s3)' }}>
        {pack.status === 'approved' && pack.publicPackId && (
          <Link href={`/packs/${pack.publicPackId}`} className={ui.button}>
            전시관에서 보기
          </Link>
        )}
        {/* 목록은 요청마다 새로 읽는 서버 화면이라 처리된 행이 빠진 최신 목록이 온다 */}
        <Link href="/admin/reviews" className={ui.button} prefetch={false}>
          다음 심사로
        </Link>
      </p>
    </section>
  );
}

function BackLink() {
  return (
    <Link href="/admin/reviews" className={ui.back} prefetch={false}>
      ← 팩 심사
    </Link>
  );
}
