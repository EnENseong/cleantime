'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { getPack, resolveCatalogSource } from '@/lib/catalog/catalog';
import { todayInSeoul } from '@/lib/date';
import { loginHref } from '@/lib/auth/redirect';
import { applyHref, applyValuesFrom, parseApply, pointsText, type ApplyErrors, type ApplyValues } from '@/lib/member/apply';
import { priceChangedMessage } from '@/lib/member/checkout-status';
import { purchasePack } from '@/lib/member/purchases';
import { addMySchedule } from '@/lib/member/schedules';
import { createServerSupabase, getSessionUser } from '@/lib/supabase/server';

export interface ApplyState {
  values: ApplyValues;
  errors?: ApplyErrors;
  /** 저장 실패 등 폼 전체 안내 (입력은 그대로 남긴다) */
  formError?: string;
  /** 유료: 서버가 다시 읽은 잔액(부족 판정 뒤 화면 금액을 맞춘다) */
  balance?: number;
  /** 11-2C-2A 보완: 응답을 받지 못함(화면이 처리 여부를 먼저 확인한다) */
  lost?: boolean;
}

const REFUSED: Record<string, string> = {
  pack_unavailable: '지금은 구매할 수 없는 팩이에요. 차감하지 않았어요.',
  own_pack: '내가 만든 팩은 구매할 수 없어요. 차감하지 않았어요.',
  invalid_cycle: '반복 주기를 다시 확인해 주세요. 차감하지 않았어요.',
  invalid_date: '첫 예정일을 다시 확인해 주세요. 차감하지 않았어요.',
};

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

/**
 * U04 확정(무료 등록 또는 10회차 유료 구매). 소유자는 서버 세션으로 정하고, 입력은 서버에서 다시 검증한 뒤 DB 함수 한 번으로 저장한다.
 * - 새로 만들었으면 U01으로 (추가 안내 한 번)
 * - 이미 담은 루틴이면(이중 클릭·두 탭·재시도 포함) 저장된 구성을 보여 주는 U04로
 * - 실패하면 입력을 남긴 채 같은 화면에 안내
 */
export async function applyScheduleAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const packId = text(formData.get('packId'));
  const areaIds = formData.getAll('areaIds').map(text);
  const values = applyValuesFrom(formData);

  const user = await getSessionUser();
  if (!user) redirect(loginHref(applyHref(packId, areaIds)));

  const packResult = await getPack(packId, resolveCatalogSource(), await createServerSupabase());
  if (!packResult.ok || !packResult.data) {
    return { values, formError: '팩 정보를 확인하지 못해 저장하지 않았어요. 입력은 그대로예요. 잠시 후 다시 눌러 주세요.' };
  }
  const parsed = parseApply(packResult.data, areaIds, values, todayInSeoul());
  if (!parsed.ok) return { values, errors: parsed.errors };

  // 10회차 유료: 구매를 확정하는 서버 경로에서만 첫 일정을 만든다(무료 등록 함수는 유료를 거절)
  if (packResult.data.pricePoints > 0) {
    // 11-2C-2A 보완: 화면이 확인한 가격을 함께 보낸다(다르면 DB가 차감하지 않고 price_changed)
    const expectedPrice = Number(text(formData.get('expectedPrice')));
    if (!Number.isInteger(expectedPrice) || expectedPrice <= 0) {
      return { values, formError: '구매 내용을 다시 확인해 주세요. 차감하지 않았어요.' };
    }
    const bought = await purchasePack(packId, parsed.input.firstDue, parsed.input.cycleDays, expectedPrice);
    if (!bought.ok) {
      return { values, formError: '연결이 원활하지 않아 구매 결과를 확인하지 못했어요. 입력은 그대로예요. 다시 누르면 이미 처리됐는지 먼저 확인하고, 두 번 차감하지 않아요.' };
    }
    const out = bought.data;
    if (out.status === 'refused') return { values, formError: REFUSED[out.reason] };
    if (out.status === 'price_changed') {
      refresh();
      return { values, formError: priceChangedMessage(expectedPrice, out.price) };
    }
    if (out.status === 'insufficient') {
      return { values, balance: out.balance, formError: `${pointsText(out.shortfall)}가 부족해서 구매하지 않았어요. 차감도 없어요.` };
    }
    if (out.status === 'purchased') redirect(`/schedule?added=${out.scheduleId}&bought=1`);
    // exists(이미 산 팩: 두 탭·응답 유실 뒤 재시도) · schedule_exists → 저장된 구성을 보여 주는 U04
    redirect(applyHref(packId, []));
  }

  const saved = await addMySchedule(parsed.input);
  if (!saved.ok) {
    return { values, formError: '저장하지 못했어요. 입력은 그대로예요. 잠시 후 다시 눌러 주세요.' };
  }
  if (saved.data.status === 'exists') redirect(applyHref(packId, parsed.input.areaIds));
  redirect(`/schedule?added=${saved.data.id}`);
}
