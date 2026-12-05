import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/role';
import { listAllApplications, type CreatorApplication } from '@/lib/creator/applications';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';

const STATUS_TEXT = { pending: '처리 안 됨', approved: '승인', rejected: '반려' } as const;
const BADGE = { pending: 'draft', approved: 'approved', rejected: 'rejected' } as const;

/**
 * M03 지난 제작자 신청 기록(읽기 전용, 12-J). 제작자 전환은 이제 회원이 약관 동의로 직접 하므로
 * 운영자는 결정하지 않는다. 기록은 지우지 않고 최신 신청부터 보여 준다(운영 메뉴에는 두지 않고 심사 목록 아래에서 연다).
 */
export async function ApplicationList() {
  await requireAdmin('/admin/creators');
  const result = await listAllApplications();
  return (
    <main className={ui.main}>
      <Link href="/admin/reviews" className={ui.back} prefetch={false}>
        ← 팩 심사
      </Link>
      <h1 className={ui.h1}>지난 제작자 신청</h1>
      <p className={studio.lead}>
        읽기 전용 기록이에요. 12월 6일부터 회원이 약관에 동의하면 바로 제작자가 되고, 운영자는 팩 공개 심사만 해요.
      </p>
      {!result.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/admin/creators" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : result.data.length === 0 ? (
        <p className={ui.dashedBox}>남아 있는 제작자 신청 기록이 없어요.</p>
      ) : (
        <ul className={studio.list} aria-label="지난 제작자 신청 목록">
          {result.data.map((a) => (
            <Row key={a.id} application={a} />
          ))}
        </ul>
      )}
    </main>
  );
}

function Row({ application: a }: { application: CreatorApplication }) {
  return (
    <li>
      <Link href={`/admin/creators/${a.id}`} className={studio.row} prefetch={false}>
        <span className={studio.rowTitle}>{a.pitch}</span>
        <span className={studio.badge} data-status={BADGE[a.status]}>
          {STATUS_TEXT[a.status]}
        </span>
        <span className={studio.rowMeta}>
          {a.revision}차 · 신청 {whenKst(a.submittedAt)} · 약관 {a.termsVersion}
          {a.decidedAt ? ` · 처리 ${whenKst(a.decidedAt)}` : ''}
        </span>
      </Link>
    </li>
  );
}
