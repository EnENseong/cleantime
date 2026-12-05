import { pointsText } from './apply';

/**
 * 11-2C-2A 보완 · 응답을 받지 못한 확정의 처리 여부 판정(순수). 자동으로 다시 저장·구매하지 않고 기록만 읽는다.
 * - single(유료): 그 팩의 구매 기록이 있으면 done
 * - free(무료 단일): 그 루틴의 일정이 있으면 done(무료 폼은 일정이 없을 때만 열린다)
 * - bundle(구매): 그 묶음의 구매 기록이 있으면 done
 * - reapply(0P): 화면이 ‘새로 추가’로 본 루틴이 모두 생겼으면 done, 하나도 없으면 not_found, 일부만이면 unknown(한 트랜잭션이라 정상이면 없음)
 * 기록이 없어도(not_found) 미처리로 단정하지 않는다 — 응답이 끊긴 요청이 아직 처리 중일 수 있다.
 */
export type CheckoutKind = 'single' | 'free' | 'bundle' | 'reapply';

export interface CheckoutCheckInput {
  kind: CheckoutKind;
  packId: string;
  device?: string;
  /** reapply: 화면이 새로 추가로 본 루틴 */
  expected?: string[];
}

/**
 * done: 처리 기록이 있음 · not_found: 지금은 기록이 없음(앞선 요청이 아직 처리 중일 수 있어 ‘미처리’로 단정하지 않는다)
 * unknown: 기록을 읽지 못했거나 일부만 있음
 */
export type CheckoutStatus = { status: 'done'; href: string } | { status: 'not_found' } | { status: 'unknown' };

export interface CheckoutFacts {
  purchase: { scheduleId: string | null } | null;
  /** 내 일정: 루틴 ID → 일정 ID */
  schedules: ReadonlyMap<string, string>;
}

export function classifyCheckout(input: CheckoutCheckInput, facts: CheckoutFacts): CheckoutStatus {
  const enc = encodeURIComponent(input.packId);
  switch (input.kind) {
    case 'single':
      return facts.purchase
        ? { status: 'done', href: facts.purchase.scheduleId ? `/schedule/${facts.purchase.scheduleId}` : '/schedule' }
        : { status: 'not_found' };
    case 'free': {
      const id = facts.schedules.get(input.packId);
      return id ? { status: 'done', href: `/schedule/${id}` } : { status: 'not_found' };
    }
    case 'bundle':
      return facts.purchase ? { status: 'done', href: `/schedule?bundle=${enc}&done=bought` } : { status: 'not_found' };
    case 'reapply': {
      const expected = input.expected ?? [];
      const present = expected.filter((r) => facts.schedules.has(r)).length;
      if (expected.length > 0 && present === expected.length) return { status: 'done', href: `/schedule?bundle=${enc}&done=reapplied` };
      return present === 0 ? { status: 'not_found' } : { status: 'unknown' };
    }
  }
}

/** 확인 뒤 가격이 바뀌어 차감하지 않았을 때 안내 */
export function priceChangedMessage(expected: number, price: number): string {
  return `확인한 가격(${pointsText(expected)})과 지금 가격(${pointsText(price)})이 달라 구매하지 않았어요. 차감도 없어요. 바뀐 가격을 확인하고 다시 확정해 주세요.`;
}
