import { Suspense } from 'react';
import { WalletBody } from '@/components/points/WalletView';
import { SalesBody } from '@/components/studio/SalesView';
import ui from '@/components/ui.module.css';
import { matchesFilter, parseLedgerFilter, type LedgerEntry } from '@/lib/member/ledger';
import type { Sale } from '@/lib/member/purchases';

/** 11-3B 지갑·제작자 적립 화면을 예시 데이터로(원격 읽기·쓰기 0). ?view=wallet|sales&f=all|earn|use|charge&empty=1 */
const E = (id: number, delta: number, kind: string, after: number, at: string, packId: string | null = null, memo = ''): LedgerEntry => ({
  id, delta, kind, packId, memo, balanceAfter: after, createdAt: at,
});
const ENTRIES: LedgerEntry[] = [
  E(9, 3000, 'charge', 7900, '2026-12-06T05:20:00Z', null, '모의 충전'),
  E(8, 400, 'sale', 4900, '2026-12-06T04:10:00Z', 'creator-85afbdb3-0fc3-4cd7-bc5c-6a4df816465f', 'LG 드럼세탁기 월간 통살균·고무패킹 관리'),
  E(7, 20, 'free_complete', 4500, '2026-12-06T03:00:00Z', 'creator-a9a45ef6-ee87-4173-b56e-819d9a0c89ec', '드럼 세탁기 고무패킹 관리'),
  E(6, 10, 'free_add', 4480, '2026-12-06T02:00:00Z', 'creator-a9a45ef6-ee87-4173-b56e-819d9a0c89ec', '드럼 세탁기 고무패킹 관리'),
  E(5, 100, 'first_approval', 4470, '2026-12-06T01:00:00Z', 'creator-a9a45ef6-ee87-4173-b56e-819d9a0c89ec', '드럼 세탁기 고무패킹 관리'),
  E(4, -500, 'purchase', 4370, '2026-12-06T00:30:00Z', 'bundle-first-weekend', '첫 자취 주말 청소 팩'),
  E(3, 500, 'signup_bonus', 4870, '2026-12-06T00:00:00Z', null, '가입 환영 포인트'),
];
const SALES: Sale[] = [
  { purchaseId: 's2', packId: 'p', packTitle: 'LG 드럼세탁기 월간 통살균·고무패킹 관리', soldAt: '2026-12-06T04:10:00Z', pricePoints: 500, feePoints: 100, creatorPoints: 400, creditedPoints: 400 },
  { purchaseId: 's1', packId: 'b', packTitle: '첫 자취 주말 청소 팩', soldAt: '2026-12-03T04:10:00Z', pricePoints: 2500, feePoints: 500, creatorPoints: 2000, creditedPoints: 0 },
];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default function PointsFixture({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense>
      {searchParams.then((sp) => {
        const empty = one(sp.empty) === '1';
        if (one(sp.view) === 'sales') {
          const rewards = ENTRIES.filter((e) => ['sale', 'first_approval', 'free_add', 'free_complete'].includes(e.kind));
          return (
            <main className={ui.main}>
              <h1 className={ui.h1}>판매·적립 (대체 화면)</h1>
              <SalesBody sales={empty ? [] : SALES} rewards={empty ? [] : rewards} earned={empty ? 0 : rewards.reduce((s, e) => s + e.delta, 0)} />
            </main>
          );
        }
        const filter = parseLedgerFilter(sp.f);
        return (
          <WalletBody
            filter={filter}
            balance={empty ? 0 : 7900}
            entries={one(sp.error) === '1' ? null : empty ? [] : ENTRIES.filter((e) => matchesFilter(e, filter))}
            base="/dev-fixtures/points"
          />
        );
      })}
    </Suspense>
  );
}
