import Link from 'next/link';
import { requireCreator } from '@/lib/auth/role';
import { THEME_LABELS } from '@/lib/catalog/labels';
import { getMyPack, isPackId, type CreatorPack } from '@/lib/studio/packs';
import { RestoreNotice } from '../catalog/RestoreNotice';
import ui from '../ui.module.css';
import { STATUS_LABEL, whenKst } from './format';
import { PackContent } from './PackContent';
import styles from './studio.module.css';

/**
 * C03 신청 내역: 상태·신청일·제출한 내용(읽기 전용)과 가능한 다음 행동.
 * 초안 → ‘이어서 수정’, 심사 중 → 수정 없음. 반려 사유·재신청은 9회차 운영자 심사와 연결한다.
 */
export async function PackStatusView({ id, submitted }: { id: string; submitted: boolean }) {
  const from = `/studio/packs/${encodeURIComponent(id)}`;
  await requireCreator(from);
  const result = isPackId(id) ? await getMyPack(id) : { ok: true as const, data: null };

  if (!result.ok || !result.data) {
    return (
      <main className={ui.main}>
        <Link href="/studio" className={ui.back}>← 내가 만든 청소법</Link>
        <h1 className={ui.h1}>{result.ok ? '팩을 찾을 수 없어요' : '신청 내역을 불러오지 못했어요'}</h1>
        <div className={ui.dashedBox} role={result.ok ? undefined : 'alert'}>
          <p>{result.ok ? '내가 만든 청소법에서 다시 골라 주세요.' : '잠시 후 다시 시도해 주세요.'}</p>
          {!result.ok && <a className={ui.button} href={from}>다시 시도</a>}
        </div>
      </main>
    );
  }

  return <PackStatusBody pack={result.data} submitted={submitted} from={from} />;
}

export function PackStatusBody({ pack, submitted, from }: { pack: CreatorPack; submitted: boolean; from: string }) {
  return (
    <main className={ui.main}>
      <Link href="/studio" className={ui.back}>← 내가 만든 청소법</Link>
      {submitted && pack.status === 'in_review' && (
        <RestoreNotice message={pack.revision > 1 ? `${pack.revision}차로 다시 심사를 요청했어요. 결과는 ‘내가 만든 청소법’에서 확인해요.` : '심사를 요청했어요. 승인되면 전시관에 공개되고, 결과는 ‘내가 만든 청소법’에서 확인해요.'} cleanHref={from} />
      )}
      <StatusCard pack={pack} />
      <PackContent pack={pack} />
      <p className={styles.next}>{NEXT_TEXT[pack.status]}</p>
    </main>
  );
}

const NEXT_TEXT: Record<CreatorPack['status'], string> = {
  draft: '심사 요청 전이라 나만 볼 수 있어요. 필수 칸을 채우면 작성 화면에서 심사를 요청할 수 있어요.',
  in_review: '운영자가 승인하면 전시관에 공개되고, 반려하면 사유와 함께 다시 고칠 수 있어요.',
  rejected: '반려된 팩은 나만 볼 수 있어요. 사유에 맞춰 고친 뒤 다시 요청하면 새 차수로 심사를 받아요.',
  approved: '승인된 내용 그대로 전시관에 공개됐어요. 공개 뒤에는 내용을 고칠 수 없어요.',
};

function bandText(pack: CreatorPack): string {
  const when = whenKst(pack.submittedAt ?? pack.updatedAt);
  if (pack.status === 'in_review') return `심사 중 · ${pack.revision}차 요청 ${when}`;
  if (pack.status === 'rejected') return `반려 · ${pack.revision}차 요청 ${when}`;
  if (pack.status === 'approved') return `공개 중 · ${pack.theme ? THEME_LABELS[pack.theme] : ''} 테마`;
  return '작성 중 · 아직 심사를 요청하지 않았어요';
}

/** 상태 카드: 상태별 다음 행동 — 초안 ‘이어서 수정’, 반려 사유 + ‘수정하고 다시 신청’, 승인 ‘전시관에서 보기’ */
function StatusCard({ pack }: { pack: CreatorPack }) {
  return (
    <section className={styles.card} aria-labelledby="pack-title">
      <p className={styles.band} data-status={pack.status}>
        {bandText(pack)}
      </p>
      <div className={styles.cardBody}>
        <h1 className={ui.h1} id="pack-title">
          {pack.title}
        </h1>
        {pack.status === 'rejected' && (
          <>
            <p className={styles.label}>반려 사유</p>
            <p className={styles.reason}>{pack.rejectReason ?? '사유를 불러오지 못했어요'}</p>
          </>
        )}
        <dl className={styles.facts}>
          <dt>상태</dt>
          <dd>{pack.status === 'in_review' ? '심사 중 · 운영자 검토 전까지 수정할 수 없어요' : STATUS_LABEL[pack.status]}</dd>
          {pack.status === 'approved' && pack.theme && (
            <>
              <dt>전시 테마</dt>
              <dd>{THEME_LABELS[pack.theme]}</dd>
            </>
          )}
          {/* 신청·반려·승인도 updated_at을 바꾸므로 초안이 아니면 ‘변경’으로 부른다 */}
          <dt>{pack.status === 'draft' ? '마지막 저장' : '마지막 변경'}</dt>
          <dd>{whenKst(pack.updatedAt)}</dd>
        </dl>
        {pack.status === 'draft' && (
          <Link href={`/studio/packs/edit?id=${pack.id}`} className={ui.button}>
            이어서 작성
          </Link>
        )}
        {pack.status === 'rejected' && (
          <Link href={`/studio/packs/edit?id=${pack.id}`} className={ui.button}>
            고쳐서 다시 요청
          </Link>
        )}
        {pack.status === 'approved' && pack.publicPackId && (
          <Link href={`/packs/${pack.publicPackId}`} className={ui.button}>
            전시관에서 보기
          </Link>
        )}
      </div>
    </section>
  );
}
