import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireCreator } from '@/lib/auth/role';
import { emptyForm, type PackFormValues } from '@/lib/studio/pack-form';
import { getMyPack, isEditable, isPackId, type CreatorPack } from '@/lib/studio/packs';
import { studioTermsGate } from '../creator/studioGate';
import ui from '../ui.module.css';
import { PackEditor } from './PackEditor';

/** 저장된 팩 → 폼 값 (준비물·단계가 비어 있으면 빈 줄 하나로 시작) */
export function toFormValues(pack: CreatorPack): PackFormValues {
  return {
    title: pack.title,
    summary: pack.summary,
    category: pack.category ?? '',
    conditionLabel: pack.conditionLabel,
    price: pack.pricePoints === null ? '' : String(pack.pricePoints),
    cycle: pack.cycleDays === null ? '' : String(pack.cycleDays),
    supplies: pack.supplies.length ? pack.supplies : emptyForm().supplies,
    steps: pack.steps.length ? pack.steps : emptyForm().steps,
    sourceNote: pack.sourceNote,
  };
}

/**
 * C02 진입. ?id=가 없으면 새 팩(서버가 정한 UUID로 첫 저장부터 같은 ID),
 * 있으면 본인 초안을 불러온다. 초안이 아니면(심사 중) 읽기 전용 C03으로 보낸다.
 */
export async function PackEditView({ id }: { id: string | undefined }) {
  const from = id ? `/studio/packs/edit?id=${encodeURIComponent(id)}` : '/studio/packs/edit';
  const session = await requireCreator(from);

  // 11-1회차: 편집 주소로 바로 들어와도 현재 약관 동의 전이면 편집기 대신 동의 안내(동의하면 같은 주소에서 편집기가 열린다)
  const gate = await studioTermsGate(session.user.id, 'edit');
  if (gate) return <Shell title={id ? '청소법 고치기' : '새 청소법 작성'}>{gate}</Shell>;

  if (!id) {
    const newId = crypto.randomUUID();
    return (
      <Shell title="새 청소법 작성">
        <PackEditor key={newId} packId={newId} initial={emptyForm()} imageUrl={null} isNew />
      </Shell>
    );
  }

  const result = isPackId(id) ? await getMyPack(id) : { ok: true as const, data: null };
  if (!result.ok) {
    return (
      <Shell title="팩을 불러오지 못했어요">
        <div className={ui.dashedBox} role="alert">
          <p>잠시 후 다시 시도해 주세요. 저장한 초안은 그대로 있어요.</p>
          <a className={ui.button} href={from}>다시 시도</a>
        </div>
      </Shell>
    );
  }
  if (!result.data) {
    return (
      <Shell title="팩을 찾을 수 없어요">
        <p className={ui.dashedBox}>내가 만든 청소법에서 다시 골라 주세요.</p>
      </Shell>
    );
  }
  // 심사 중·승인은 읽기 전용 C03. 초안과 반려본만 편집한다
  if (!isEditable(result.data.status)) redirect(`/studio/packs/${result.data.id}`);

  return (
    <Shell title={result.data.status === 'rejected' ? '반려된 청소법 고치기' : '청소법 이어서 작성'}>
      {result.data.status === 'rejected' && <RejectNotice reason={result.data.rejectReason} revision={result.data.revision} />}
      {/* 숨겨 둔 이전 화면(React Activity)의 입력 상태를 다른 팩·더 새로 저장된 내용에 재사용하지 않게 key로 새로 만든다 */}
      <PackEditor
        key={`${result.data.id}:${result.data.updatedAt}`}
        packId={result.data.id}
        initial={toFormValues(result.data)}
        imageUrl={result.data.imageUrl}
        isNew={false}
      />
    </Shell>
  );
}

/** 반려본을 고칠 때 사유를 폼 위에 계속 보여 준다 */
function RejectNotice({ reason, revision }: { reason: string | null; revision: number }) {
  return (
    <div className={ui.dashedBox} role="note" style={{ marginBottom: 'var(--s5)' }}>
      <p>
        <b>{revision}차 요청 반려 사유</b> · {reason ?? '사유를 불러오지 못했어요'}
      </p>
      <p>내용을 고치고 ‘심사 요청’을 누르면 {revision + 1}차로 다시 심사를 받아요. 임시 저장만 하면 반려 상태로 남아요.</p>
    </div>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={ui.main}>
      <Link href="/studio" className={ui.back}>
        ← 내가 만든 청소법
      </Link>
      <h1 className={ui.h1}>{title}</h1>
      {children}
    </main>
  );
}
