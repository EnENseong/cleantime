import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { getMyBalance } from '@/lib/member/purchases';
import { LEDGER_FILTER_LABELS, LEDGER_FILTERS, listMyLedger, type LedgerEntry, type LedgerFilter } from '@/lib/member/ledger';
import { CHARGE_LIMITS } from '@/lib/member/points';
import { CHARGE_PATH, WALLET_PATH } from '@/lib/member/return-fill';
import { getSessionUser } from '@/lib/supabase/server';
import ui from '../ui.module.css';
import { EmptyLedger, LedgerReceipt, PointTicket } from './PointParts';
import styles from './points.module.css';

const EMPTY_TEXT: Record<LedgerFilter, string> = {
  all: '아직 포인트가 오간 기록이 없어요.',
  earn: '적립 기록이 없어요. 가입·제작자 활동으로 받은 포인트가 여기에 쌓여요.',
  use: '사용 기록이 없어요. 유료 팩을 사면 여기에 남아요.',
  charge: '충전 기록이 없어요.',
};

/**
 * 11-3B 포인트 지갑(A05 /account/points): 이용권(보유·충전) · 내역(필터, 영수증) · 얻는 방법 · 이용 안내.
 * 넓은 화면은 왼쪽 이용권·안내 | 오른쪽 내역, 휴대폰은 이용권 → 내역 → 안내 순.
 */
export async function WalletView({ filter }: { filter: LedgerFilter }) {
  const user = await getSessionUser();
  if (!user) redirect(loginHref(WALLET_PATH));
  const [balance, ledger] = await Promise.all([getMyBalance(), listMyLedger(filter)]);
  return <WalletBody filter={filter} balance={balance.ok ? balance.data : null} entries={ledger.ok ? ledger.data : null} />;
}

/** 지갑 화면(데이터를 받아 그리기만, 대체 화면에서도 쓴다) */
export function WalletBody({ filter, balance, entries, base = WALLET_PATH }: { filter: LedgerFilter; balance: number | null; entries: LedgerEntry[] | null; base?: string }) {
  return (
    <main className={ui.main}>
      <Link href="/account" className={ui.back}>
        ← 내 계정
      </Link>
      <h1 className={ui.h1}>포인트</h1>
      <div className={styles.layout}>
        <div className={styles.side}>
          <PointTicket balance={balance} fine="유효기간 없음 · 현금으로 바꿀 수 없어요">
            <Link href={CHARGE_PATH} className={ui.button}>
              충전하기
            </Link>
          </PointTicket>
          <div className={styles.waysBlock}>
            <Ways />
          </div>
        </div>
        <section aria-labelledby="ledger-title" className={styles.history}>
          <h2 className={ui.sectionTitle} id="ledger-title">
            내역 <span>최근 {entries?.length ?? 0}건 · 최신순</span>
          </h2>
          <nav aria-label="내역 종류" className={styles.filters}>
            {LEDGER_FILTERS.map((f) => (
              <Link
                key={f}
                href={f === 'all' ? base : `${base}?f=${f}`}
                className={styles.filter}
                aria-current={f === filter ? 'page' : undefined}
                scroll={false}
                prefetch={false}
              >
                {LEDGER_FILTER_LABELS[f]}
              </Link>
            ))}
          </nav>
          {!entries ? (
            <div className={ui.dashedBox} role="alert">
              <p>내역을 불러오지 못했어요. 포인트와 기록은 그대로예요.</p>
              <Link className={ui.button} href={filter === 'all' ? base : `${base}?f=${filter}`} prefetch={false}>
                다시 시도
              </Link>
            </div>
          ) : entries.length === 0 ? (
            <EmptyLedger>{EMPTY_TEXT[filter]}</EmptyLedger>
          ) : (
            <LedgerReceipt entries={entries} label={`${LEDGER_FILTER_LABELS[filter]} 내역`} />
          )}
        </section>
      </div>
    </main>
  );
}

/** 포인트를 얻는 방법과 이용 안내(정책 값은 DB 함수와 같다) */
function Ways() {
  return (
    <>
      <section aria-labelledby="ways-title">
        <h2 className={ui.sectionTitle} id="ways-title">
          포인트를 얻는 방법
        </h2>
        <ul className={styles.ways}>
          <li>
            <span>
              가입 환영<small>새로 가입하면 한 번</small>
            </span>
            <b>+500P</b>
          </li>
          <li>
            <span>
              모의 충전<small>하루 {CHARGE_LIMITS.perDay}회 · 잔액 {CHARGE_LIMITS.maxBalance.toLocaleString('ko-KR')}P까지</small>
            </span>
            <b>1,000–5,000P</b>
          </li>
          <li>
            <span>
              제작자 첫 팩 승인<small>제작자 계정마다 한 번</small>
            </span>
            <b>+100P</b>
          </li>
          <li>
            <span>
              내 무료 팩을 다른 회원이 담음<small>회원마다 처음 등록 10P · 처음 완료 20P</small>
            </span>
            <b>+10P · +20P</b>
          </li>
          <li>
            <span>
              내 유료 팩 판매<small>판매 가격의 80%</small>
            </span>
            <b>80%</b>
          </li>
        </ul>
      </section>
      <section aria-labelledby="policy-title">
        <h2 className={ui.sectionTitle} id="policy-title">
          이용 안내
        </h2>
        <ul className={styles.policy}>
          <li>시연용 모의 포인트예요. 충전할 때 실제 결제가 일어나지 않아요.</li>
          <li>유효기간이 없고, 현금으로 출금하거나 환불할 수 없어요.</li>
          <li>유료 팩 구매에 써요. 같은 팩은 한 번만 사요.</li>
          <li>충전 한도는 충전에만 적용돼요. 제작자 활동 적립은 한도와 관계없이 쌓여요.</li>
        </ul>
      </section>
    </>
  );
}
