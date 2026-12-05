import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/role';
import { getApplicationWithHistory, type CreatorApplication } from '@/lib/creator/applications';
import styles from '../creator/creator.module.css';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_TEXT = { pending: '처리되지 않음', approved: '승인', rejected: '반려' } as const;

/**
 * M04 지난 제작자 신청 기록(읽기 전용, 12-J). 신청·승인 방식이 폐지되어 결정 폼은 없다.
 * 문장·차수·동의 약관·처리 결과와 같은 회원의 다른 차수를 보여 준다. 대기로 남은 신청은 ‘처리되지 않음’으로,
 * 그 회원은 내 계정에서 약관 동의로 직접 제작자가 될 수 있다.
 */
export async function ApplicationView({ id }: { id: string }) {
  const from = `/admin/creators/${encodeURIComponent(id)}`;
  await requireAdmin(from);
  const result = UUID.test(id) ? await getApplicationWithHistory(id) : { ok: true as const, data: null };

  if (!result.ok || !result.data) {
    return (
      <main className={ui.main}>
        <BackLink />
        <h1 className={ui.h1}>{result.ok ? '신청을 찾을 수 없어요' : '신청을 불러오지 못했어요'}</h1>
        <div className={ui.dashedBox} role={result.ok ? undefined : 'alert'}>
          <p>{result.ok ? '지난 제작자 신청 목록에서 다시 골라 주세요.' : '잠시 후 다시 시도해 주세요.'}</p>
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
        <h2 id="history-h">이 회원의 다른 신청 {past.length + (newer ? 1 : 0)}건</h2>
        {newer && (
          <p>
            <Link href={`/admin/creators/${newer.id}`} prefetch={false}>
              최근 {newer.revision}차 신청 열기
            </Link>
          </p>
        )}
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

      <p className={styles.oldNote} role="note" style={{ marginTop: 'var(--s5)' }}>
        {a.status === 'pending'
          ? '신청 방식이 폐지되어 이 신청은 처리하지 않아요. 회원은 내 계정 ‘내 청소법 공유하기’에서 약관에 동의하면 바로 제작자가 돼요.'
          : `${a.revision}차 · 처리 ${a.decidedAt ? whenKst(a.decidedAt) : '—'}${a.rejectReason ? ` · 반려 사유: ${a.rejectReason}` : ''}`}
      </p>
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

function BackLink() {
  return (
    <Link href="/admin/creators" className={ui.back} prefetch={false}>
      ← 지난 제작자 신청
    </Link>
  );
}
