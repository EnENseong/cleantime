// 12-I 기본 제공 팩 대표 그림(정적 파일). 제작자가 올린 이미지가 있으면 그것을 먼저 쓴다.
// SVG는 brand/pack-art.mjs로 다시 만든다. 화장실은 랜딩 3D 욕실 렌더를 그대로 쓴다.

export interface PackArt {
  src: string;
  /** 그림이 보여 주는 것(낭독용, 팩 이름과 겹치지 않게) */
  alt: string;
  /** 4:3 칸에 맞출 때 남길 위치(object-position) */
  focus?: string;
}

export const PACK_ART: Readonly<Record<string, PackArt>> = {
  'bathroom-corners': {
    src: '/landing/scenes/again.webp',
    alt: '세면대 기둥 뒤 구석에 먼지가 모여 있고 닦을 자리가 노랗게 표시된 그림',
    focus: '50% 72%',
  },
  'washer-drum': { src: '/packs/art/washer-drum.svg', alt: '문을 연 드럼 세탁기의 고무패킹 아래 주름에 먼지가 끼어 있는 그림' },
  'washer-top': { src: '/packs/art/washer-top.svg', alt: '뚜껑을 연 통돌이 세탁기와, 세탁통 안 거름망에 먼지가 붙은 모습을 확대한 그림' },
  'bedding-long': { src: '/packs/art/bedding-long.svg', alt: '개어 둔 이불과 베개, 큰 세탁망, 베개 틈의 먼지 그림' },
  'drain-deep': { src: '/packs/art/drain-deep.svg', alt: '주방 싱크볼 바닥의 배수구 거름망과 그 위 찌꺼기 먼지, 옆에 칫솔이 놓인 그림' },
  'bundle-first-weekend': { src: '/packs/art/bundle-first-weekend.svg', alt: '세탁기, 베개, 배수구 거름망을 한 쟁반에 모은 주말 청소 묶음 그림' },
};

/** 화면에 쓸 대표 그림: 제작자 업로드(서명 주소) → 기본 제공 그림 → 없음 */
export function packArt(pack: { id: string; title: string; imageUrl: string | null }): PackArt | null {
  if (pack.imageUrl) return { src: pack.imageUrl, alt: `${pack.title} 대표 이미지` };
  return PACK_ART[pack.id] ?? null;
}
