import { describe, expect, it } from 'vitest';
import { getPackShareSummary, resolveCatalogSource } from './catalog';
import { packShareText } from './share-meta';
import { SEED_PACKS } from './seed';

const seed = resolveCatalogSource({ CATALOG_SOURCE: 'seed' });

describe('팩 공유 문구(12-G-2)', () => {
  it('이름·공개 소개·가격·주기만으로 만든다', () => {
    const text = packShareText({ title: '배수구 심층 세척', summary: '주방 배수구를 관리해요.', pricePoints: 0, cycleDays: 30 });
    expect(text).toEqual({
      title: '배수구 심층 세척',
      shareTitle: '배수구 심층 세척 | 청소때',
      description: '주방 배수구를 관리해요. (무료 · 30일마다)',
    });
  });

  it('유료 팩은 가격만 더하고, 소개가 비면 가격·주기만 쓴다', () => {
    expect(packShareText({ title: '유료 팩', summary: ' ', pricePoints: 500, cycleDays: null }).description).toBe('500P · 직접 설정');
  });

  it('본문·출처·이미지·고른 부위가 들어 있어도 문구에 섞이지 않는다', () => {
    const leaky = {
      title: '팩', summary: '소개', pricePoints: 500, cycleDays: 14,
      steps: [{ body: '비밀 단계' }], source: '비밀 출처', imageUrl: 'https://signed', areas: 'faucet',
    };
    const text = JSON.stringify(packShareText(leaky));
    for (const secret of ['비밀 단계', '비밀 출처', 'signed', 'faucet']) expect(text).not.toContain(secret);
  });
});

describe('공유용 팩 요약 조회', () => {
  it('공개 팩은 요약을, 없는 팩·잘못된 ID는 null을 돌려준다', async () => {
    const first = SEED_PACKS.find((p) => p.status === 'approved')!;
    const found = await getPackShareSummary(first.id, seed);
    expect(found.ok && found.data?.title).toBe(first.title);
    const missing = await getPackShareSummary('does-not-exist', seed);
    expect(missing).toMatchObject({ ok: true, data: null });
    const invalid = await getPackShareSummary('../etc', seed);
    expect(invalid).toMatchObject({ ok: true, data: null });
  });

  it('조회 실패는 없는 팩과 구별된다(ok: false)', async () => {
    const failed = await getPackShareSummary('drain-deep', resolveCatalogSource({ CATALOG_SOURCE: 'seed-error' }));
    expect(failed.ok).toBe(false);
  });
});
