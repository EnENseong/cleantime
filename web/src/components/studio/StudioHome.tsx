import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireCreator } from '@/lib/auth/role';
import { pointsText } from '@/lib/member/apply';
import { listCreatorRewards } from '@/lib/member/ledger';
import { listMySales } from '@/lib/member/purchases';
import { BOARD_ACTION, BOARD_TITLE, groupPacks, packHref } from '@/lib/studio/board';
import { listMyPacks, type CreatorPackSummary } from '@/lib/studio/packs';
import { RestoreNotice } from '../catalog/RestoreNotice';
import { studioTermsGate } from '../creator/studioGate';
import ui from '../ui.module.css';
import { whenKst } from './format';
import styles from './studio.module.css';

/** 판매 건수와 실제로 내 포인트에 들어온 제작자 적립(판매 80%·첫 승인·무료 팩 보상). null = 불러오지 못함 */
export interface StudioEarnings {
  sales: number;
  earned: number;
}

/**
 * C01 내가 만든 청소법(12-J 제작 공간 → 12-K 이름·행동 정리). 제목·새 청소법 작성하기 → 판매·적립 한 줄 →
 * 할 일 순서의 묶음(상태별 개수는 묶음 제목에만). 줄마다 행동 하나: 작성 중 ‘이어서 작성’, 심사 중 ‘제출 내용 보기’,
 * 반려 ‘사유 확인·수정’, 공개 중 ‘전시관에서 보기’. 팩이 없으면 첫 청소법 안내만.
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
  const hasEarnings = !!earnings && (earnings.sales > 0 || earnings.earned > 0);
  return (
    <main className={ui.main}>
      <div className={styles.head}>
        <h1 className={ui.h1}>내가 만든 청소법</h1>
        {/* 팩이 없으면 아래 첫 팩 안내의 버튼 하나만 둔다 */}
        {packs?.length !== 0 && (
          <Link href="/studio/packs/edit" className={`${ui.button} ${ui.key}`}>
            + 새 청소법 작성하기
          </Link>
        )}
      </div>
      {welcome && (
        <RestoreNotice message="제작자가 됐어요. 첫 청소법을 작성해 심사를 요청해 보세요." cleanHref="/studio" />
      )}
      {gate}
      {/* 작성한 청소법도 판매·적립도 없으면 첫 청소법 안내만 둔다(판매·적립은 내 계정에서도 열린다) */}
      {(packs?.length !== 0 || hasEarnings) && (
        <div className={styles.strip}>
          <Link href="/studio/sales" className={styles.earnings}>
            {earnings && hasEarnings ? (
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
      )}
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

/** 작성한 청소법이 없는 제작자: 무엇을 하면 공개되는지 세 걸음 + 바로 시작 */
function FirstPack() {
  return (
    <section className={styles.first} aria-labelledby="studio-first">
      <h2 id="studio-first">내가 쓰는 청소법을 나눠 볼까요?</h2>
      <ol>
        <li>
          <b>이름부터 저장</b> 이름만 적어도 임시 저장되고, 나중에 이어서 써요.
        </li>
        <li>
          <b>준비물·순서·출처 채우기</b> 예시를 보며 칸을 채우고 공개될 모습을 미리 봐요.
        </li>
        <li>
          <b>심사 요청</b> 운영자가 승인하면 전시관에 공개되고, 처음 공개되면 100P를 받아요.
        </li>
      </ol>
      <Link href="/studio/packs/edit" className={`${ui.button} ${ui.key}`}>
        첫 청소법 작성하기
      </Link>
    </section>
  );
}

function rowMeta(pack: CreatorPackSummary): string {
  if (pack.status === 'draft') return `마지막 저장 ${whenKst(pack.updatedAt)}`;
  if (pack.status === 'in_review') return `${pack.revision}차 요청 ${whenKst(pack.submittedAt ?? pack.updatedAt)} · 심사 중에는 고칠 수 없어요`;
  if (pack.status === 'approved') return `${pack.priceIsPaid ? '유료' : '무료'} · 공개 ${whenKst(pack.updatedAt)}`;
  return `${pack.revision}차 반려 ${whenKst(pack.updatedAt)}`;
}

function PackRow({ pack }: { pack: CreatorPackSummary }) {
  return (
    <li>
      <Link href={packHref(pack)} className={styles.row} data-status={pack.status}>
        <span className={styles.rowTitle}>{pack.title}</span>
        <span className={styles.rowAction}>{BOARD_ACTION[pack.status]} →</span>
        <span className={styles.rowMeta}>{rowMeta(pack)}</span>
        {pack.status === 'rejected' && pack.rejectReason && <span className={styles.rowReason}>반려 사유 · {pack.rejectReason}</span>}
      </Link>
    </li>
  );
}
