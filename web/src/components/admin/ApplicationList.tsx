import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/role';
import { listPendingApplications, type PendingApplication } from '@/lib/creator/applications';
import { whenKst } from '../studio/format';
import studio from '../studio/studio.module.css';
import ui from '../ui.module.css';
import { AdminTabs } from './AdminTabs';

/** M03 제작자 신청 대기: 문장·차수·신청일·동의 약관·이전 반려 여부. 처리한 신청은 빠진다. 빈 목록과 조회 실패 구분 */
export async function ApplicationList() {
  await requireAdmin('/admin/creators');
  const result = await listPendingApplications();
  return (
    <main className={ui.main}>
      <AdminTabs current="creators" />
      <h1 className={ui.h1}>제작자 신청</h1>
      <p className={studio.lead}>먼저 신청한 순서예요. 청소 주제인지, 만들 팩의 대상이나 부위를 이해할 수 있는지 보고 결정해요. 팩 하나하나의 전시 심사와는 따로예요.</p>
      {!result.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>제작자 신청 목록을 불러오지 못했어요. 신청은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/admin/creators" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : result.data.length === 0 ? (
        <p className={ui.dashedBox}>지금 검토할 제작자 신청이 없어요.</p>
      ) : (
        <ul className={studio.list} aria-label="제작자 신청 대기 목록">
          {result.data.map((a) => (
            <Row key={a.id} application={a} />
          ))}
        </ul>
      )}
    </main>
  );
}

function Row({ application: a }: { application: PendingApplication }) {
  return (
    <li>
      <Link href={`/admin/creators/${a.id}`} className={studio.row} prefetch={false}>
        <span className={studio.rowTitle}>{a.pitch}</span>
        <span className={studio.badge} data-status="in_review">
          {a.revision}차
        </span>
        <span className={studio.rowMeta}>
          신청 {whenKst(a.submittedAt)} · 약관 {a.termsVersion} 동의{a.previousReason ? ' · 이전 반려 있음' : ''}
        </span>
      </Link>
    </li>
  );
}
