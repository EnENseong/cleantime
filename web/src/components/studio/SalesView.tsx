import Link from 'next/link';
import { requireCreator } from '@/lib/auth/role';
import { pointsText } from '@/lib/member/apply';
import { listCreatorRewards, type LedgerEntry } from '@/lib/member/ledger';
import { listMySales, summarizeSales, type Sale } from '@/lib/member/purchases';
import { WALLET_PATH } from '@/lib/member/return-fill';
import { EmptyLedger, LedgerReceipt } from '../points/PointParts';
import points from '../points/points.module.css';
import ui from '../ui.module.css';
import { whenKst } from './format';
import styles from './studio.module.css';

/**
 * C04 판매·적립(11-3B): 판매 건수와 실제로 내 포인트에 들어온 적립을 나눠 보여 준다.
 * 적립 = 원장의 제작자 활동(판매 80%·첫 승인 100P·무료 팩 10P/20P). 개편 전 판매는 기록만 있고 적립이 없어 따로 표시한다.
 * 포인트는 구매에만 쓰고 현금으로 바꾸지 않는다. 구매자 정보는 받지도 보여 주지도 않는다.
 */
export async function SalesView() {
  await requireCreator('/studio/sales');
  const [sales, rewards] = await Promise.all([listMySales(), listCreatorRewards()]);

  return (
    <main className={ui.main}>
      <Link href="/studio" className={ui.back}>
        ← 내가 만든 청소법
      </Link>
      <h1 className={ui.h1}>판매·적립</h1>
      <p className={points.lead}>
        유료 팩이 팔리면 가격의 80%, 무료 팩을 다른 회원이 처음 담고 완료하면 10P·20P가 내 포인트로 들어와요. 포인트는 팩 구매에 쓰고, 현금으로 바꿀 수 없어요.
      </p>
      {!sales.ok || !rewards.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>판매·적립 내역을 불러오지 못했어요. 기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/studio/sales" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : (
        <SalesBody sales={sales.data} earned={rewards.data.reduce((sum, e) => sum + e.delta, 0)} rewards={rewards.data} />
      )}
    </main>
  );
}

export function SalesBody({ sales, earned, rewards }: { sales: Sale[]; earned: number; rewards: LedgerEntry[] }) {
  const total = summarizeSales(sales);
  const legacy = sales.filter((s) => s.creditedPoints === 0).length;
  return (
    <>
      <dl className={points.totals}>
        <div>
          <dt>판매</dt>
          <dd>{total.count}건</dd>
        </div>
        <div className={points.credited}>
          <dt>적립된 포인트</dt>
          <dd>{pointsText(earned)}</dd>
        </div>
      </dl>

      <section className={points.section} aria-labelledby="rewards-title">
        <h2 className={ui.sectionTitle} id="rewards-title">
          적립 내역 <span>판매·승인·무료 팩</span>
        </h2>
        {rewards.length === 0 ? (
          <EmptyLedger>아직 적립이 없어요. 팩이 승인되거나 팔리면 여기에 쌓여요.</EmptyLedger>
        ) : (
          <LedgerReceipt entries={rewards} label="제작자 적립 내역" />
        )}
        <p className={points.fine}>
          받은 포인트 전체는 <Link href={WALLET_PATH}>포인트 내역</Link>에서 볼 수 있어요.
        </p>
      </section>

      <section aria-labelledby="sales-list">
        <h2 className={ui.sectionTitle} id="sales-list">
          판매 기록 <span>{sales.length}건 · 최신순</span>
        </h2>
        {sales.length === 0 ? (
          <EmptyLedger>아직 판매가 없어요. 유료 팩이 승인돼 전시관에 공개되고 회원이 구매하면 여기에 남아요.</EmptyLedger>
        ) : (
          <>
            <ul className={styles.list}>
              {sales.map((s) => (
                <li key={s.purchaseId} className={styles.sale}>
                  <span className={styles.rowTitle}>
                    {s.packTitle}
                    {s.creditedPoints === 0 && <span className={points.tag}>정책 변경 전</span>}
                  </span>
                  <span className={styles.rowMeta}>판매 {whenKst(s.soldAt)}</span>
                  <span className={styles.saleAmounts}>
                    판매가 {pointsText(s.pricePoints)} ·{' '}
                    {s.creditedPoints > 0 ? (
                      <>
                        적립 <b>+{pointsText(s.creditedPoints)}</b>
                      </>
                    ) : (
                      '기록만 남은 판매 · 적립 없음'
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {legacy > 0 && (
              <p className={points.fine}>
                ‘정책 변경 전’ 판매 {legacy}건은 포인트 개편(2026년 12월 6일) 이전 거래라 기록만 남고 포인트로 적립되지 않았어요.
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
