import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireCreator } from '@/lib/auth/role';
import { pointsText } from '@/lib/member/apply';
import { listCreatorRewards } from '@/lib/member/ledger';
import { listMySales } from '@/lib/member/purchases';
import { BOARD_ORDER, BOARD_TITLE, countByStatus, groupPacks, packHref } from '@/lib/studio/board';
import { listMyPacks, type CreatorPackSummary } from '@/lib/studio/packs';
import { RestoreNotice } from '../catalog/RestoreNotice';
import { studioTermsGate } from '../creator/studioGate';
import ui from '../ui.module.css';
import { STATUS_LABEL, whenKst } from './format';
import styles from './studio.module.css';

/** 판매 건수와 실제로 내 포인트에 들어온 제작자 적립(판매 80%·첫 승인·무료 팩 보상). null = 불러오지 못함 */
export interface StudioEarnings {
  sales: number;
  earned: number;
}

/**
 * C01 제작 공간(12-J). 제목·새 청소 팩 만들기 → 상태 한 줄(반려·작성 중·심사 중·공개 중) → 판매·적립 한 줄 →
 * 할 일 순서의 묶음(반려 사유·고쳐서 다시 요청, 이어서 쓰기). 팩이 없으면 첫 팩 안내.
 * 현재 약관에 동의하지 않은 기존 제작자는 맨 위에서 한 번 동의를 받는다(목록·판매 내역은 그대로 열람).
 */
export async function StudioHome({ welcome = false }: { welcome?: boolean }) {
  const session = await requireCreator('/studio');
  const [result, gate, sales, rewards] = await Promise.all([
    listMyPacks(),
    studioTermsGate(session.user.id, 'home'),
    listMySales(),
    listCreatorRewards(),
  ]);
  const earnings =
    sales.ok && rewards.ok ? { sales: sales.data.length, earned: rewards.data.reduce((sum, e) => sum + e.delta, 0) } : null;
  return <StudioBody packs={result.ok ? result.data : null} gate={gate} earnings={earnings} welcome={welcome} />;
}

interface BodyProps {
  packs: CreatorPackSummary[] | null;
  gate: ReactNode;
  earnings: StudioEarnings | null;
  welcome?: boolean;
}

export function StudioBody({ packs, gate, earnings, welcome = false }: BodyProps) {
  const counts = packs ? countByStatus(packs) : null;
  return (
    <main className={ui.main}>
      <div className={styles.head}>
        <h1 className={ui.h1}>제작 공간</h1>
        {/* 팩이 없으면 아래 첫 팩 안내의 버튼 하나만 둔다 */}
        {packs?.length !== 0 && (
          <Link href="/studio/packs/edit" className={`${ui.button} ${ui.key}`}>
            + 새 청소 팩 만들기
          </Link>
        )}
      </div>
      {welcome && (
        <RestoreNotice message="제작자가 됐어요. 첫 청소 팩을 만들어 심사를 요청해 보세요." cleanHref="/studio" />
      )}
      {gate}
      <div className={styles.strip}>
        {counts && packs && packs.length > 0 && (
          <p className={styles.counts} aria-label="상태별 팩 수">
            {BOARD_ORDER.map((s) => (
              <span key={s} data-status={s} data-zero={counts[s] === 0}>
                {STATUS_LABEL[s]} <b>{counts[s]}</b>
              </span>
            ))}
          </p>
        )}
        <Link href="/studio/sales" className={styles.earnings}>
          {earnings && (earnings.sales > 0 || earnings.earned > 0) ? (
            <span>
              판매 <b>{earnings.sales}건</b>
              {' · '}적립 <b>{pointsText(earnings.earned)}</b>
            </span>
          ) : (
            '판매·적립 내역'
          )}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </div>
      {!packs ? (
        <div className={ui.dashedBox} role="alert">
          <p>내 팩 목록을 불러오지 못했어요. 저장한 팩은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/studio" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : packs.length === 0 ? (
        <FirstPack />
      ) : (
        groupPacks(packs).map((g) => (
          <section key={g.status} className={styles.group} aria-labelledby={`studio-${g.status}`}>
            <h2 id={`studio-${g.status}`}>
              {BOARD_TITLE[g.status]} <span>{g.packs.length}</span>
            </h2>
            <ul className={styles.list}>
              {g.packs.map((pack) => (
                <PackRow key={pack.id} pack={pack} />
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}

/** 팩이 하나도 없는 새 제작자: 무엇을 하면 공개되는지 세 걸음 + 바로 시작 */
function FirstPack() {
  return (
    <section className={styles.first} aria-labelledby="studio-first">
      <h2 id="studio-first">첫 청소 팩을 만들어 볼까요?</h2>
      <ol>
        <li>
          <b>이름부터 저장</b> 이름만 적어도 임시 저장되고, 나중에 이어서 써요.
        </li>
        <li>
          <b>준비물·순서·출처 채우기</b> 예시를 보며 칸을 채우고 공개될 모습을 미리 봐요.
        </li>
        <li>
          <b>심사 요청</b> 운영자가 승인하면 전시관에 공개되고, 첫 팩이면 100P를 받아요.
        </li>
      </ol>
      <Link href="/studio/packs/edit" className={`${ui.button} ${ui.key}`}>
        첫 팩 만들기
      </Link>
    </section>
  );
}

function rowMeta(pack: CreatorPackSummary): string {
  if (pack.status === 'draft') return `마지막 저장 ${whenKst(pack.updatedAt)}`;
  if (pack.status === 'in_review') return `${pack.revision}차 요청 ${whenKst(pack.submittedAt ?? pack.updatedAt)} · 심사 중에는 고칠 수 없어요`;
  if (pack.status === 'approved') return `${pack.priceIsPaid ? '유료' : '무료'} · 전시관에 공개 중`;
  return `${pack.revision}차 반려 ${whenKst(pack.updatedAt)}`;
}

const ACTION: Record<CreatorPackSummary['status'], string> = {
  draft: '이어서 쓰기',
  rejected: '고쳐서 다시 요청',
  in_review: '요청 내용 보기',
  approved: '내역 보기',
};

function PackRow({ pack }: { pack: CreatorPackSummary }) {
  return (
    <li>
      <Link href={packHref(pack)} className={styles.row} data-status={pack.status}>
        <span className={styles.rowTitle}>{pack.title}</span>
        <span className={styles.rowAction}>{ACTION[pack.status]} →</span>
        <span className={styles.rowMeta}>{rowMeta(pack)}</span>
        {pack.status === 'rejected' && pack.rejectReason && <span className={styles.rowReason}>반려 사유 · {pack.rejectReason}</span>}
      </Link>
    </li>
  );
}
