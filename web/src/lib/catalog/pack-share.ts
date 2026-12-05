import { cacheLife } from 'next/cache';
import { getPackShareSummary } from './catalog';
import type { PackSummary } from './types';

/**
 * 팩 상세 메타데이터용 공개 요약. 서버에서 1분 동안 재사용한다(공개 값이라 누구에게나 같다).
 * - 팩이 있으면 요약, 공개되지 않았거나 없으면 null
 * - 조회 실패는 던진다: 실패를 캐시하지 않고, 호출한 쪽이 ‘없는 팩’과 구별한다
 */
export async function getCachedPackShare(id: string): Promise<PackSummary | null> {
  'use cache';
  cacheLife('minutes');
  const result = await getPackShareSummary(id);
  if (!result.ok) throw new Error(result.message);
  return result.data;
}
