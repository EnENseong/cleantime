import Link from 'next/link';
import { requireCreator } from '@/lib/auth/role';
import { pointsText } from '@/lib/member/apply';
import { listMySales, summarizeSales, type Sale } from '@/lib/member/purchases';
import ui from '../ui.module.css';
import { whenKst } from './format';
import styles from './studio.module.css';

/**
 * C04 판매 내역: 위에 본인 누적(건수·총판매액·수수료·순수익), 아래에 거래별 팩·판매일·세 금액(최신순).
 * 금액은 구매 당시 기록(가격·수수료 20%·수익 80%)을 그대로 읽는다. 구매자 정보는 받지도 보여 주지도 않는다.
 */
export async function SalesView() {
  await requireCreator('/studio/sales');
  const result = await listMySales();

  return (
    <main className={ui.main}>
      <Link href="/studio" className={ui.back}>
        ← 내 팩
      </Link>
      <h1 className={ui.h1}>판매 내역</h1>
      <p className={styles.lead}>모의 포인트 거래예요. 판매액의 20%는 플랫폼 수수료, 80%가 내 수익이에요.</p>
      {!result.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>판매 내역을 불러오지 못했어요. 거래 기록은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
          <Link className={ui.button} href="/studio/sales" prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : (
        <SalesBody sales={result.data} />
      )}
    </main>
  );
}

function SalesBody({ sales }: { sales: Sale[] }) {
  const total = summarizeSales(sales);
  return (
    <>
      <section className={styles.card} aria-labelledby="sales-total">
        <p className={styles.band} id="sales-total">
          누적
        </p>
        <dl className={styles.totals}>
          <div>
            <dt>판매</dt>
            <dd>{total.count}건</dd>
          </div>
          <div>
            <dt>총판매액</dt>
            <dd>{pointsText(total.price)}</dd>
          </div>
          <div>
            <dt>수수료 20%</dt>
            <dd>{pointsText(total.fee)}</dd>
          </div>
          <div>
            <dt>내 수익</dt>
            <dd>{pointsText(total.earning)}</dd>
          </div>
        </dl>
      </section>
      {sales.length === 0 ? (
        <section className={ui.dashedBox} aria-labelledby="sales-empty" style={{ marginTop: 'var(--s5)' }}>
          <h2 id="sales-empty">아직 판매가 없어요</h2>
          <p>유료 팩이 승인돼 전시관에 공개되고, 회원이 구매하면 여기에 거래가 쌓여요.</p>
        </section>
      ) : (
        <section aria-labelledby="sales-list" style={{ marginTop: 'var(--s5)' }}>
          <h2 className={ui.sectionTitle} id="sales-list">
            거래 <span>{sales.length}건 · 최신순</span>
          </h2>
          <ul className={styles.list}>
            {sales.map((s) => (
              <li key={s.purchaseId} className={styles.sale}>
                <span className={styles.rowTitle}>{s.packTitle}</span>
                <span className={styles.rowMeta}>판매 {whenKst(s.soldAt)}</span>
                <span className={styles.saleAmounts}>
                  판매액 {pointsText(s.pricePoints)} · 수수료 {pointsText(s.feePoints)} · 내 수익 <b>{pointsText(s.creatorPoints)}</b>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
