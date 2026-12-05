import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SWITCH_GUIDE, termsClauses } from './terms';

describe('약관 원문 → 조항', () => {
  it('‘N. 제목: 내용’ 줄을 나누고 형식이 다른 줄은 그대로 둔다', () => {
    expect(termsClauses('1. 판매와 정산: 80% · 20%\n\n2. 지급: 현금 없음\n그 밖의 안내')).toEqual([
      { heading: '판매와 정산', text: '80% · 20%' },
      { heading: '지급', text: '현금 없음' },
      { heading: null, text: '그 밖의 안내' },
    ]);
  });
});

/** 화면 안내와 DB 약관 v2(마이그레이션 원문)가 같은 숫자를 말해야 한다 */
describe('제작자 전환 안내 (A04)', () => {
  const v2 = readFileSync(join(__dirname, '../../../supabase/migrations/20261206120000_creator_self_switch.sql'), 'utf8');
  const guide = SWITCH_GUIDE.map((g) => g.text).join(' ');

  it('포인트 규칙(80%·10P·20P·100P)과 출금 불가·심사 공개를 안내한다', () => {
    for (const word of ['80%', '10P', '20P', '100P', '출금할 수 없어요', '운영자 심사', '무료']) {
      expect(guide).toContain(word);
      expect(v2).toContain(word.replace('출금할 수 없어요', '출금할 수 없'));
    }
  });

  it('약관 v2에는 운영자 승인·정산 같은 이전 정책 문구가 없다', () => {
    const body = v2.slice(v2.indexOf("'v2'"), v2.indexOf('2026-12-06 12:00'));
    expect(body).not.toMatch(/정산|제작자 승인|현금 지급/);
    expect(termsClauses(body.replace(/E'|'\s*\|\||\\n|'/g, '\n')).length).toBeGreaterThan(0);
  });
});
