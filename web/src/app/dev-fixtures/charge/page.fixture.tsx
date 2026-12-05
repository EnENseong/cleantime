import { connection } from 'next/server';
import { Suspense } from 'react';
import { ChargeFlow } from '@/components/points/ChargeFlow';
import ui from '@/components/ui.module.css';
import { fixtureCharge } from '@/fixtures/charge/actions';
import { chargeWorld } from '@/fixtures/charge/world';
import { chargeReturn } from '@/lib/member/return-fill';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** 11-3B 충전 대체 처리기 화면: ?case=ok|slow|lost|fail&left=5 (초기화: DELETE /dev-fixtures/charge/log?balance=300)&need=200&next=/packs/…/apply */
export default function ChargeFixture({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <main className={ui.main}>
      <h1 className={ui.h1}>포인트 충전 (대체 처리기)</h1>
      <Suspense>{searchParams.then((sp) => <Fixture sp={sp} />)}</Suspense>
    </main>
  );
}

async function Fixture({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  await connection();
  const w = chargeWorld();
  const used = Object.keys(w.done).length;
  const left = one(sp.left) ? Number(one(sp.left)) : Math.max(0, 5 - used);
  return (
    <ChargeFlow
      balance={w.balance}
      left={left}
      need={Number(one(sp.need)) || 0}
      next={chargeReturn(one(sp.next))}
      walletHref="/dev-fixtures/charge/log"
      run={fixtureCharge.bind(null, one(sp.case) || 'ok')}
    />
  );
}
