import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/role';
import { getApplicationWithHistory, type CreatorApplication } from '@/lib/creator/applications';
import styles from '../creator/creator.module.css';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { ApplicationDecisionForm } from './ApplicationDecisionForm';
import { FocusOnMount } from './FocusOnMount';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_TEXT = { pending: '검토 중', approved: '승인', rejected: '반려' } as const;

/**
 * M04 제작자 신청 검토. 신청 문장 → 차수·신청일·동의 약관 → 같은 회원의 지난 차수(문장·반려 사유)를 먼저 읽고 아래에서 결정한다.
 * 대기가 아니면(처리 직후·다른 탭에서 처리됨) 결과와 다음 행동을 보여 준다. 같은 회원의 새 차수가 있으면 그쪽으로 안내한다.
 */
export async function ApplicationView({ id, already }: { id: string; already: boolean }) {
  const from = `/admin/creators/${encodeURIComponent(id)}`;
  await requireAdmin(from);
  const result = UUID.test(id) ? await getApplicationWithHistory(id) : { ok: true as const, data: null };

  if (!result.ok || !result.data) {
    return (
      <main className={ui.main}>
        <BackLink />
        <h1 className={ui.h1}>{result.ok ? '신청을 찾을 수 없어요' : '신청을 불러오지 못했어요'}</h1>
        <div className={ui.dashedBox} role={result.ok ? undefined : 'alert'}>
          <p>{result.ok ? '제작자 신청 목록에서 다시 골라 주세요.' : '잠시 후 다시 시도해 주세요.'}</p>
          {!result.ok && (
            <a className={ui.button} href={from}>
              다시 시도
            </a>
          )}
        </div>
      </main>
    );
  }

  const { application: a, history } = result.data;
  const past = history.filter((h) => h.revision < a.revision);
  // 같은 회원의 최신 차수가 이 신청보다 뒤면 그쪽으로 안내한다
  const newer = history[0] && history[0].revision > a.revision ? history[0] : null;
  return (
    <main className={ui.main}>
      <BackLink />
      <section className={studio.card} aria-labelledby="application-title">
        <p className={studio.band} data-status={a.status === 'pending' ? 'in_review' : a.status}>
          {STATUS_TEXT[a.status]} · {a.revision}차 신청 {whenKst(a.submittedAt)}
        </p>
        <div className={studio.cardBody}>
          <p className={styles.quoteLabel}>어떤 청소 팩을 만들고 싶나요?</p>
          <h1 className={ui.h1} id="application-title" tabIndex={-1} style={{ fontSize: 22 }}>
            {a.pitch}
          </h1>
          <dl className={studio.facts}>
            <dt>신청 차수</dt>
            <dd>{a.revision}차</dd>
            <dt>신청일</dt>
            <dd>{whenKst(a.submittedAt)}</dd>
            <dt>동의한 약관</dt>
            <dd>
              {a.termsVersion} · {whenKst(a.agreedAt)} 동의
            </dd>
            <dt>신청자</dt>
            <dd>회원 {a.userId.slice(0, 8)}</dd>
          </dl>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="history-h" style={{ maxWidth: 760 }}>
        <h2 id="history-h">이전 신청 {past.length}건</h2>
        {past.length === 0 ? (
          <p className={styles.meta}>첫 신청이에요.</p>
        ) : (
          <ul className={styles.history}>
            {past.map((h) => (
              <PastItem key={h.id} item={h} />
            ))}
          </ul>
        )}
      </section>

      {a.status === 'pending' ? (
        <ApplicationDecisionForm key={a.id} applicationId={a.id} revision={a.revision} />
      ) : (
        <Decided application={a} newer={newer} already={already} />
      )}
    </main>
  );
}

function PastItem({ item: h }: { item: CreatorApplication }) {
  return (
    <li>
      <span className={styles.meta}>
        {h.revision}차 · {STATUS_TEXT[h.status]} · 신청 {whenKst(h.submittedAt)}
        {h.decidedAt && ` · 처리 ${whenKst(h.decidedAt)}`}
      </span>
      <b>{h.pitch}</b>
      {h.rejectReason && <span>반려 사유: {h.rejectReason}</span>}
    </li>
  );
}

/** 처리 결과와 다음 행동 (처리 직후 이 제목으로 포커스) */
function Decided({ application: a, newer, already }: { application: CreatorApplication; newer: CreatorApplication | null; already: boolean }) {
  return (
    <section className={studio.next} aria-labelledby="decided-title" role="status">
      <FocusOnMount targetId="decided-title" />
      {already && <p style={{ fontWeight: 700, marginBottom: 'var(--s2)' }}>방금 누른 결정은 적용하지 않았어요. 이미 처리된 신청이에요.</p>}
      <h2 id="decided-title" tabIndex={-1} style={{ margin: '0 0 var(--s2)' }}>
        {a.status === 'approved' ? `승인했어요 · 이 회원은 같은 계정으로 제작자예요` : `반려했어요 · 회원이 고쳐 다시 신청하면 목록에 다시 나타나요`}
      </h2>
      <p>
        {a.revision}차 · 처리 {a.decidedAt ? whenKst(a.decidedAt) : '—'}
      </p>
      {a.status === 'rejected' && <p className={studio.reason}>{a.rejectReason}</p>}
      {newer && (
        <p style={{ marginTop: 'var(--s2)' }}>
          이 회원은 {newer.revision}차로 다시 신청했어요({STATUS_TEXT[newer.status]}).{' '}
          <Link href={`/admin/creators/${newer.id}`} prefetch={false}>
            {newer.revision}차 신청 열기
          </Link>
        </p>
      )}
      <p style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s3)', marginTop: 'var(--s3)' }}>
        <Link href="/admin/creators" className={ui.button} prefetch={false}>
          제작자 신청 목록으로
        </Link>
      </p>
    </section>
  );
}

function BackLink() {
  return (
    <Link href="/admin/creators" className={ui.back} prefetch={false}>
      ← 제작자 신청
    </Link>
  );
}
