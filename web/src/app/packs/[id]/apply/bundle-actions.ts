'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth/redirect';
import { bundleApplyHref, parseDevice } from '@/lib/catalog/bundle';
import { todayInSeoul } from '@/lib/date';
import { pointsText } from '@/lib/member/apply';
import { bundleValuesFrom, parseBundleApply, parseIdList, type BundleErrors, type BundleValues } from '@/lib/member/bundle-apply';
import { priceChangedMessage } from '@/lib/member/checkout-status';
import { submitBundle } from '@/lib/member/purchases';
import { getSessionUser } from '@/lib/supabase/server';

export interface BundleState {
  values: BundleValues;
  errors?: BundleErrors;
  formError?: string;
  /** 부족 판정 뒤 서버가 다시 읽은 잔액 */
  balance?: number;
  /** 11-2C-2A 보완: 응답을 받지 못함(화면이 처리 여부를 먼저 확인한다) */
  lost?: boolean;
}

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

const REFUSED: Record<string, string> = {
  pack_unavailable: '지금은 구매할 수 없는 묶음이에요. 차감하지 않았어요.',
  own_pack: '내가 정산받는 묶음은 구매할 수 없어요. 차감하지 않았어요.',
  invalid_device: '세탁기 종류를 다시 골라 주세요. 차감하지 않았어요.',
  invalid_cycle: '반복 주기를 다시 확인해 주세요. 차감하지 않았어요.',
  invalid_date: '첫 예정일을 다시 확인해 주세요. 차감하지 않았어요.',
  invalid_items: '새로 추가할 일정이 바뀌었어요. 화면을 다시 확인해 주세요. 차감하지 않았어요.',
  not_purchased: '구매한 묶음에서만 무료로 다시 적용할 수 있어요.',
};

const CHANGED = '그사이 내 일정이 바뀌어 새로 추가할 일정이 달라졌어요. 바뀐 구성을 확인하고 다시 눌러 주세요. 차감하지 않았어요.';

/**
 * 묶음 U04 확정: 구매(buy) 또는 구매한 묶음의 무료 재적용(reapply). 날짜·주기는 서버에서 다시 검증하고
 * DB 함수 한 번(한 트랜잭션)으로 판정·차감·구매·일정을 처리한다. 화면이 본 ‘새로 추가’ 목록(expected)을 함께 보낸다.
 */
export async function bundleApplyAction(_prev: BundleState, formData: FormData): Promise<BundleState> {
  const packId = text(formData.get('packId'));
  const device = parseDevice(text(formData.get('device')));
  const mode = text(formData.get('mode')) === 'reapply' ? 'reapply' : 'buy';
  const expected = parseIdList(text(formData.get('expected')));
  const values = bundleValuesFrom(formData, parseIdList(text(formData.get('routines'))));

  const user = await getSessionUser();
  if (!user) redirect(loginHref(bundleApplyHref(packId, device, mode === 'reapply')));
  if (!device) return { values, formError: REFUSED.invalid_device };

  const parsed = parseBundleApply(expected, values, todayInSeoul());
  if (!parsed.ok) return { values, errors: parsed.errors };

  // 11-2C-2A 보완: 구매는 화면이 확인한 가격을 함께 보낸다(다르면 DB가 차감하지 않고 price_changed)
  const expectedPrice = Number(text(formData.get('expectedPrice')));
  if (mode === 'buy' && (!Number.isInteger(expectedPrice) || expectedPrice <= 0)) {
    return { values, formError: '구매 내용을 다시 확인해 주세요. 차감하지 않았어요.' };
  }
  const result = await submitBundle(mode, packId, device, expected, parsed.items, mode === 'buy' ? expectedPrice : null);
  if (!result.ok) {
    return {
      values,
      formError: '연결이 원활하지 않아 결과를 확인하지 못했어요. 입력은 그대로예요. 다시 누르면 이미 처리됐는지 먼저 확인하고, 두 번 차감하지 않아요.',
    };
  }
  const out = result.data;
  switch (out.status) {
    case 'purchased':
      redirect(`/schedule?bundle=${encodeURIComponent(packId)}&done=bought`);
    case 'reapplied':
      redirect(`/schedule?bundle=${encodeURIComponent(packId)}&done=reapplied`);
    case 'exists':
      // 이미 산 묶음(새로고침·두 탭·응답 유실 뒤 같은 요청): 저장된 결과를 보여 주는 U04
      redirect(bundleApplyHref(packId, device));
    case 'all_exist':
      redirect(bundleApplyHref(packId, device, mode === 'reapply'));
    case 'changed':
      refresh();
      return { values, formError: CHANGED };
    case 'price_changed':
      refresh();
      return { values, formError: priceChangedMessage(expectedPrice, out.price) };
    case 'insufficient':
      return { values, balance: out.balance, formError: `${pointsText(out.shortfall)}가 부족해서 구매하지 않았어요. 차감도 없어요.` };
    case 'refused':
      if (out.reason === 'invalid_items') refresh();
      return { values, formError: REFUSED[out.reason] ?? '처리하지 못했어요. 차감하지 않았어요.' };
  }
}
