import Link from 'next/link';
import type { ReactNode } from 'react';
import { entryReason, signedPoints, type LedgerEntry } from '@/lib/member/ledger';
import { whenKst } from '../studio/format';
import styles from './points.module.css';

/** 포인트 이용권: 왼쪽 절취선 + 보유 포인트(크게) + 행동 */
export function PointTicket({ balance, label = '보유 포인트', children, fine }: { balance: number | null; label?: string; children?: ReactNode; fine?: ReactNode }) {
  return (
    <section className={styles.ticket} aria-label={label}>
      <div className={styles.stub} aria-hidden="true">
        <span className={styles.stubText}>POINT</span>
      </div>
      <div className={styles.ticketBody}>
        <p className={styles.ticketLabel}>{label}</p>
        <strong className={styles.balance}>
          {balance === null ? (
            '확인하지 못했어요'
          ) : (
            <>
              {balance.toLocaleString('ko-KR')}
              <small>P</small>
            </>
          )}
        </strong>
        {children && <div className={styles.ticketActions}>{children}</div>}
        {fine && <p className={styles.fine}>{fine}</p>}
      </div>
    </section>
  );
}

/** 영수증 모양 내역: 사유(+팩 링크)·날짜 | 증감(+/−)·거래 후 잔액 */
export function LedgerReceipt({ entries, label }: { entries: LedgerEntry[]; label: string }) {
  return (
    <ul className={styles.receipt} aria-label={label}>
      {entries.map((e) => {
        const { label: reason, pack } = entryReason(e);
        return (
          <li key={e.id} className={styles.entry}>
            <span className={styles.reason}>
              {reason}
              {pack && (
                <>
                  {' · '}
                  <Link href={`/packs/${encodeURIComponent(e.packId!)}`} prefetch={false}>
                    {pack}
                  </Link>
                </>
              )}
            </span>
            <span className={styles.delta} data-sign={e.delta > 0 ? 'plus' : 'minus'}>
              <span className="sr-only">{e.delta > 0 ? '적립 ' : '사용 '}</span>
              {signedPoints(e.delta)}
            </span>
            <span className={styles.when}>{whenKst(e.createdAt)}</span>
            <span className={styles.after}>잔액 {e.balanceAfter.toLocaleString('ko-KR')}P</span>
          </li>
        );
      })}
    </ul>
  );
}

export function EmptyLedger({ children }: { children: ReactNode }) {
  return (
    <div className={styles.empty}>
      <span className={styles.dust} aria-hidden="true" />
      <p style={{ margin: 0 }}>{children}</p>
    </div>
  );
}
