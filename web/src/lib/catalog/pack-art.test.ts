import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACK_ART, packArt } from './pack-art';
import { SEED_PACKS } from './seed';

describe('packArt (12-I 대표 그림)', () => {
  it('제작자 업로드 이미지가 있으면 그것을 먼저 쓴다', () => {
    expect(packArt({ id: 'washer-drum', title: 'T', imageUrl: 'https://x.example/a.png' })).toEqual({
      src: 'https://x.example/a.png',
      alt: 'T 대표 이미지',
    });
  });

  it('공개된 기본 팩은 모두 그림이 있고 파일이 존재한다', () => {
    const ids = SEED_PACKS.filter((p) => p.status === 'approved').map((p) => p.id);
    for (const id of [...ids, 'bundle-first-weekend']) {
      const art = packArt({ id, title: id, imageUrl: null });
      expect(art, id).not.toBeNull();
      expect(existsSync(join(process.cwd(), 'public', art!.src)), art!.src).toBe(true);
    }
  });

  it('없는 팩·제작자 팩은 그림 없음', () => {
    expect(packArt({ id: 'creator-x', title: 'x', imageUrl: null })).toBeNull();
    expect(Object.keys(PACK_ART).some((id) => id.startsWith('creator-'))).toBe(false);
  });
});
