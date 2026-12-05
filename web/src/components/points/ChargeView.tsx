import Link from 'next/link';
import { redirect } from 'next/navigation';
import { chargeAction } from '@/app/account/points/actions';
import { loginHref } from '@/lib/auth/redirect';
import { chargesLeft, listTodayCharges } from '@/lib/member/ledger';
import { getMyBalance } from '@/lib/member/purchases';
import { chargeHref, chargeReturn, WALLET_PATH } from '@/lib/member/return-fill';
import { getSessionUser } from '@/lib/supabase/server';
import ui from '../ui.module.css';
import { ChargeFlow } from './ChargeFlow';

/**
 * 11-3B 모의 충전(A06 /account/points/charge). 잔액·오늘 충전 횟수는 요청마다 다시 읽는다.
 * next: 잔액 부족으로 온 구매 화면(입력값이 주소에 실려 있다). need: 부족한 포인트.
 */
export async function ChargeView({ nextParam, needParam }: { nextParam: unknown; needParam: unknown }) {
  const next = chargeReturn(Array.isArray(nextParam) ? nextParam[0] : nextParam);
  const rawNeed = Number(Array.isArray(needParam) ? needParam[0] : needParam);
  const need = Number.isInteger(rawNeed) && rawNeed > 0 && rawNeed <= 100000 ? rawNeed : 0;
  const user = await getSessionUser();
  if (!user) redirect(loginHref(chargeHref(next, need)));
  const [balance, today] = await Promise.all([getMyBalance(), listTodayCharges()]);

  return (
    <main className={ui.main}>
      <Link href={next ?? WALLET_PATH} className={ui.back}>
        {next ? '← 구매 화면' : '← 포인트'}
      </Link>
      <h1 className={ui.h1}>포인트 충전</h1>
      {!balance.ok || !today.ok ? (
        <div className={ui.dashedBox} role="alert">
          <p>잔액을 확인하지 못해 충전 화면을 열지 않았어요. 포인트는 그대로예요.</p>
          <Link className={ui.button} href={chargeHref(next, need)} prefetch={false}>
            다시 시도
          </Link>
        </div>
      ) : (
        <ChargeFlow
          balance={balance.data}
          left={chargesLeft(today.data, new Date())}
          need={need}
          next={next}
          walletHref={WALLET_PATH}
          run={chargeAction}
        />
      )}
    </main>
  );
}
