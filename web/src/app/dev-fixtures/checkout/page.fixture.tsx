import { connection } from 'next/server';
import { Suspense } from 'react';
import { ApplyForm } from '@/components/member/ApplyForm';
import { BundleApplyForm, type BundleRow } from '@/components/member/BundleApplyForm';
import ui from '@/components/ui.module.css';
import { fixtureApply, fixtureBundle, fixtureCheck } from '@/fixtures/checkout/actions';
import { world } from '@/fixtures/checkout/log';
import { todayInSeoul } from '@/lib/date';
import { weekendShortcut } from '@/lib/member/apply';
import { readSingleFill } from '@/lib/member/return-fill';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/**
 * 11-2C-2A 로컬 대체 처리기 화면: 실제 U04 폼(무료·유료 단일·묶음 구매·묶음 0P 재적용)을 예시 값으로 그리고,
 * 저장 호출은 fixtureApply·fixtureBundle(기록만, 원격 쓰기 0)로 보낸다. ?form=free|paid|bundle|reapply&case=ok|short|changed|lost
 */
export default function CheckoutFixture({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <main className={ui.main}>
      <Suspense>{searchParams.then((sp) => <Fixture form={one(sp.form) || 'free'} scenario={one(sp.case) || 'ok'} sp={sp} />)}</Suspense>
    </main>
  );
}

async function Fixture({ form, scenario, sp }: { form: string; scenario: string; sp: Record<string, string | string[] | undefined> }) {
  await connection();
  const today = todayInSeoul();
  const weekend = weekendShortcut(today);
  const cancelHref = '/dev-fixtures/checkout';
  if (form === 'paid') {
    return (
      <ApplyForm
        packId="creator-85afbdb3-0fc3-4cd7-bc5c-6a4df816465f"
        areaIds={[]}
        title="LG 드럼세탁기 월간 통살균·고무패킹 관리"
        today={today}
        weekend={weekend}
        defaultCycle={30}
        cancelHref={cancelHref}
        price={world().singlePrice}
        balance={3000}
        prefill={readSingleFill(sp)}
        action={fixtureApply.bind(null, scenario)}
        checkAction={fixtureCheck.bind(null, scenario)}
      />
    );
  }
  if (form === 'bundle' || form === 'reapply') {
    const rows: BundleRow[] = [
      { id: 'washer-drum', title: '드럼 세탁조·고무패킹 관리', conditionLabel: '드럼 세탁기', defaultCycle: 28, owned: null },
      { id: 'bedding-long', title: '이불·베개 장기 관리', conditionLabel: '침구', defaultCycle: 90, owned: { scheduleId: 'fixture-bed', nextDueDate: '2027-02-28', cycleDays: 90 } },
      { id: 'drain-deep', title: '배수구 심층 세척', conditionLabel: '싱크대', defaultCycle: 21, owned: null },
    ];
    const reapply = form === 'reapply';
    return (
      <BundleApplyForm
        packId="bundle-first-weekend"
        title="첫 자취 주말 청소 팩"
        device="drum"
        mode={reapply ? 'reapply' : 'buy'}
        rows={
          reapply || !world().bundleNew.includes('drain-deep')
            ? rows.map((r) => (r.id === 'washer-drum' ? r : { ...r, owned: r.owned ?? { scheduleId: 'fixture-drain', nextDueDate: '2026-12-20', cycleDays: 21 } }))
            : rows
        }
        newIds={reapply ? ['washer-drum'] : world().bundleNew}
        today={today}
        weekend={weekend}
        price={reapply ? 0 : world().bundlePrice}
        balance={reapply ? null : 3000}
        cancelHref={cancelHref}
        action={fixtureBundle.bind(null, scenario)}
        checkAction={fixtureCheck.bind(null, scenario)}
      />
    );
  }
  return (
    <ApplyForm
      packId="bathroom-corners"
      areaIds={['sink-pedestal', 'faucet']}
      title="화장실 구석 청소 · 2곳"
      today={today}
      weekend={weekend}
      defaultCycle={null}
      areaNames={['세면대 기둥 뒤', '수전 주변']}
      cancelHref={cancelHref}
      price={0}
      balance={null}
      action={fixtureApply.bind(null, scenario)}
      checkAction={fixtureCheck.bind(null, scenario)}
    />
  );
}
