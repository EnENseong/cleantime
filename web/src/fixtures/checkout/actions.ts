'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ApplyState } from '@/app/packs/[id]/apply/actions';
import type { BundleState } from '@/app/packs/[id]/apply/bundle-actions';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { todayInSeoul } from '@/lib/date';
import { applyValuesFrom, parseApply } from '@/lib/member/apply';
import { bundleValuesFrom, parseBundleApply, parseIdList } from '@/lib/member/bundle-apply';
import { priceChangedMessage, type CheckoutCheckInput, type CheckoutStatus } from '@/lib/member/checkout-status';
import { listCalls, recordCall, setWorld, world } from './log';

/**
 * 11-2C-2A 로컬 대체 처리기: 실제 액션과 같은 입력 검증을 하고, DB 대신 호출을 기록한다(원격 쓰기 0).
 * scenario
 * - ok: 처리 → 완료 화면 · short: 잔액 부족 · changed: 묶음 구성 변경(배수구가 그사이 생김)
 * - price: 확인 뒤 가격 변경(단일 500→700P, 묶음 2,500→3,000P, DB의 price_changed와 같은 안내 + 화면 다시 읽기)
 * - lost: 처리한 뒤 응답 유실 · lost-none: 처리 전 유실 · lost-unknown: 처리 뒤 유실 + 첫 조회 실패
 */
export async function fixtureApply(scenario: string, _prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const values = applyValuesFrom(formData);
  const pack = await getPack(String(formData.get('packId') ?? ''), resolveCatalogSource({ CATALOG_SOURCE: 'seed' }));
  const areaIds = formData.getAll('areaIds').map(String);
  if (pack.ok && pack.data) {
    const parsed = parseApply(pack.data, areaIds, values, todayInSeoul());
    if (!parsed.ok) return { values, errors: parsed.errors };
  }
  if (scenario === 'lost-none') throw new Error('대체 처리기: 처리 전 응답 유실');
  const expected = Number(formData.get('expectedPrice'));
  if (scenario === 'price' && world().singlePrice === 500) {
    setWorld({ singlePrice: 700 });
    refresh();
    return { values, formError: priceChangedMessage(expected, 700) };
  }
  const n = recordCall(Number.isFinite(expected) && expected > 0 ? 'single' : 'free', scenario, formData);
  if (scenario.startsWith('lost')) throw new Error('대체 처리기: 처리 뒤 응답 유실');
  if (scenario === 'short') return { values, balance: 200, formError: '300P가 부족해서 구매하지 않았어요. 차감도 없어요.' };
  redirect(`/dev-fixtures/checkout/done?kind=single&n=${n}`);
}

export async function fixtureBundle(scenario: string, _prev: BundleState, formData: FormData): Promise<BundleState> {
  const values = bundleValuesFrom(formData, parseIdList(String(formData.get('routines') ?? '')));
  const expected = parseIdList(String(formData.get('expected') ?? ''));
  const parsed = parseBundleApply(expected, values, todayInSeoul());
  if (!parsed.ok) return { values, errors: parsed.errors };
  const mode = String(formData.get('mode') ?? 'buy');
  if (scenario === 'lost-none') throw new Error('대체 처리기: 처리 전 응답 유실');
  const price = Number(formData.get('expectedPrice'));
  if (scenario === 'price' && mode === 'buy' && world().bundlePrice === 2500) {
    setWorld({ bundlePrice: 3000 });
    refresh();
    return { values, formError: priceChangedMessage(price, 3000) };
  }
  if (scenario === 'changed' && world().bundleNew.length === 2) {
    setWorld({ bundleNew: ['washer-drum'] });
    refresh();
    return { values, formError: '그사이 내 일정이 바뀌어 새로 추가할 일정이 달라졌어요. 바뀐 구성을 확인하고 다시 눌러 주세요. 차감하지 않았어요.' };
  }
  const n = recordCall(mode, scenario, formData);
  if (scenario.startsWith('lost')) throw new Error('대체 처리기: 처리 뒤 응답 유실');
  if (scenario === 'short') return { values, balance: 1000, formError: '1,500P가 부족해서 구매하지 않았어요. 차감도 없어요.' };
  redirect(`/dev-fixtures/checkout/done?kind=${mode}&n=${n}`);
}

/** 처리 여부 조회 대체: 기록에 그 종류의 처리가 있으면 done. lost-unknown은 첫 조회를 실패시킨다 */
export async function fixtureCheck(scenario: string, input: CheckoutCheckInput): Promise<CheckoutStatus> {
  const checks = world().checks;
  setWorld({ checks: checks + 1 });
  if (scenario === 'lost-unknown' && checks === 0) return { status: 'unknown' };
  const kind = input.kind === 'bundle' ? 'buy' : input.kind;
  const done = listCalls().some((c) => c.kind === kind);
  return done ? { status: 'done', href: `/dev-fixtures/checkout/done?kind=${kind}&checked=1` } : { status: 'not_found' };
}
