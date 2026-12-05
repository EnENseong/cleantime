import { cacheLife } from 'next/cache';
import { getPack } from './catalog';
import { LANDING_PACK_ID, toLandingGuide, type LandingGuide } from './landing';
import { toPackDetail } from './rows';
import { seedFreePackRow } from './seed-source';

/** 원격 DB에 넣은 시드 원본(같은 ID·이름). 조회에 실패해도 첫 화면은 열린다 */
export function seedLandingGuide(): LandingGuide {
  const row = seedFreePackRow(LANDING_PACK_ID);
  if (!row) throw new Error('대표 무료 팩 시드가 없어요');
  return toLandingGuide(toPackDetail(row));
}

/**
 * 첫 화면에 쓸 대표 무료 팩 정보. U03와 같은 조회(비회원 공개 키)를 쓰고 서버에서 1분마다만 새로 읽는다.
 * 방문·스크롤·부위 선택 때는 조회하지 않는다. 누구에게나 공개된 무료 팩만 담는다.
 */
export async function getLandingGuide(): Promise<LandingGuide> {
  'use cache';
  cacheLife('minutes');
  const result = await getPack(LANDING_PACK_ID);
  const pack = result.ok ? result.data : null;
  return pack && pack.pricePoints === 0 && pack.areas.length > 0 ? toLandingGuide(pack) : seedLandingGuide();
}
