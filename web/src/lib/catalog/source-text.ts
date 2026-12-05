import { safeShopUrl } from './rows';

export type SourcePart = { kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

/** 단어 경계의 https 주소. 끝의 마침표·괄호는 주소에서 뺀다 */
const URL_RE = /https:\/\/[^\s<>"']+[^\s<>"'.,)」』]/g;

/**
 * 12-I: 출처 문장 안의 https 주소를 링크 조각으로 나눈다(순수).
 * https가 아닌 주소·형식이 깨진 주소는 글자로 남긴다(safeShopUrl과 같은 기준).
 */
export function splitSource(source: string): SourcePart[] {
  const parts: SourcePart[] = [];
  let last = 0;
  for (const m of source.matchAll(URL_RE)) {
    const href = safeShopUrl(m[0]);
    if (!href) continue;
    const at = m.index ?? 0;
    if (at > last) parts.push({ kind: 'text', text: source.slice(last, at) });
    parts.push({ kind: 'link', text: m[0], href });
    last = at + m[0].length;
  }
  if (last < source.length) parts.push({ kind: 'text', text: source.slice(last) });
  return parts;
}
