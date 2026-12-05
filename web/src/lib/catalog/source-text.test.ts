import { describe, expect, it } from 'vitest';
import { splitSource } from './source-text';

describe('splitSource (12-I 출처 링크)', () => {
  it('주소가 없으면 글자 하나', () => {
    expect(splitSource('청소때 기본 가이드')).toEqual([{ kind: 'text', text: '청소때 기본 가이드' }]);
  });

  it('https 주소를 링크로 나누고 끝 문장부호는 뺀다', () => {
    const parts = splitSource('LG전자 안내 https://www.lge.co.kr/support/solutions-1436232784400. 끝');
    expect(parts).toEqual([
      { kind: 'text', text: 'LG전자 안내 ' },
      { kind: 'link', text: 'https://www.lge.co.kr/support/solutions-1436232784400', href: 'https://www.lge.co.kr/support/solutions-1436232784400' },
      { kind: 'text', text: '. 끝' },
    ]);
  });

  it('http·javascript 주소는 링크로 만들지 않는다', () => {
    expect(splitSource('http://a.example javascript:alert(1)').every((p) => p.kind === 'text')).toBe(true);
  });

  it('주소 두 개', () => {
    const links = splitSource('A https://a.example/x B https://b.example/y').filter((p) => p.kind === 'link');
    expect(links.map((l) => l.text)).toEqual(['https://a.example/x', 'https://b.example/y']);
  });
});
