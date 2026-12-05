// 4회차 무료 팩 시드: supabase/seed.sql(scripts/generate-seed-sql.mjs)과 미연결 시 화면 데이터의 공통 원본.
// node로 직접 실행되므로 지워지는 타입 문법(import type, 타입 표기)만 쓴다.
import type { PackRow, SupplyRow } from './rows';

export interface SeedPack extends Omit<PackRow, 'pack_areas' | 'pack_supplies' | 'pack_steps'> {
  status: 'draft' | 'in_review' | 'approved' | 'rejected';
  areas: { id: string; name: string; description: string }[];
  /** [부위 ID 또는 null(공통), 준비물 ID] */
  supplies: [string | null, string][];
  /** [부위 ID 또는 null(공통), 방법] */
  steps: [string | null, string][];
}

// 특정 상품이 아닌 실제 판매처의 검색 결과 페이지 (제휴 링크 아님)
const naverShopping = (query: string): string =>
  `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(query)}`;
const SHOP_LABEL = '네이버쇼핑 검색 결과';

const supply = (
  id: string,
  name: string,
  purpose: string,
  criteria: string | null,
  shopQuery: string | null = null,
): SupplyRow => ({
  id,
  name,
  purpose,
  criteria,
  shop_url: shopQuery ? naverShopping(shopQuery) : null,
  shop_label: shopQuery ? SHOP_LABEL : null,
});

export const SEED_SUPPLIES: SupplyRow[] = [
  supply('rubber-gloves', '고무장갑', '세정제로부터 손 보호', '손목까지 덮는 길이', '고무장갑'),
  supply('bath-neutral-cleaner', '욕실용 중성 세정제', '바닥·도기 표면의 때 제거', '‘중성’ 표시 확인, 다른 세정제와 섞지 않기', '욕실 중성 세정제'),
  supply('old-toothbrush', '낡은 칫솔', '이음새·틈 문지르기', null),
  supply('dry-cloth', '마른 걸레', '먼지 걷어내기와 물기 마무리', null),
  supply('microfiber-cloth', '극세사 천', '물때 닦기와 광택 마무리', '보풀이 적은 것', '극세사 행주'),
  supply('citric-acid', '구연산', '수전·유리의 하얀 물때 녹이기', '염소계 표백제·곰팡이 제거제와 섞지 않기. 대리석·도금 면은 제품 설명 확인', '구연산 청소용'),
  supply('soft-sponge', '흠집 없는 스펀지', '유리 표면 문지르기', '‘흠집 방지’ 또는 비마모 표시', null),
  supply('squeegee', '스퀴지', '유리 물기 밀어내기', '고무날이 곧고 갈라지지 않은 것', '욕실 스퀴지'),
  supply('glass-cleaner', '유리 세정제', '거울 얼룩 제거', '거울·유리용 표시 확인', '유리 세정제'),
  supply('drum-tub-cleaner', '드럼 세탁기용 세탁조 클리너', '세탁조 안쪽 찌든 때 제거', '포장에 ‘드럼용’ 또는 ‘드럼 겸용’ 표시 확인', '드럼 세탁조 클리너'),
  supply('top-tub-cleaner', '통돌이 세탁기용 세탁조 클리너', '세탁조 안쪽 찌든 때 제거', '포장에 ‘일반(통돌이)용’ 표시 확인', '통돌이 세탁조 클리너'),
  supply('soft-brush', '부드러운 솔', '고무패킹·거름망 닦기', null),
  supply('mild-detergent', '중성세제', '침구 세탁', '세탁 라벨에 맞는 세제'),
  supply('large-laundry-net', '큰 세탁망', '이불 형태 유지', '이불이 들어가는 크기', '이불 세탁망'),
  supply('drain-cleaner', '배수구용 세정제', '배수구 안쪽 찌꺼기 분해', '사용 가능한 배관 재질 확인', '배수구 세정제'),
  supply('plastic-bag', '비닐봉지', '거름망 찌꺼기 버리기', null),
];

const SOURCE = '시연용 예시 콘텐츠 · 제품 표시사항과 제조사 안내 확인 전 (공개 전 출처 교체 필요)';

export const SEED_PACKS: SeedPack[] = [
  {
    id: 'bathroom-corners', title: '화장실 구석 청소', category: 'bathroom', sort_order: 1,
    summary: '변기 뒤, 세면대 기둥 뒤, 수전 주변처럼 우리 집에 있는 곳만 골라 준비물과 방법을 확인해요.',
    condition_label: '집에 있는 부위 중 직접 선택', price_points: 0, cycle_days: null,
    status: 'approved', source_note: SOURCE, is_demo_content: true,
    areas: [
      { id: 'toilet-back', name: '변기 뒤', description: '변기와 벽 사이 바닥, 이음새' },
      { id: 'sink-pedestal', name: '세면대 기둥 뒤', description: '세면대 아래 기둥과 벽 사이' },
      { id: 'faucet', name: '수전 주변', description: '수도꼭지 아래와 이음새 물때' },
      { id: 'shower-glass', name: '샤워부스 유리', description: '유리 표면과 아래 틀' },
      { id: 'mirror', name: '거울', description: '세면대 위 거울 얼룩' },
    ],
    supplies: [
      ['toilet-back', 'rubber-gloves'], ['toilet-back', 'bath-neutral-cleaner'], ['toilet-back', 'old-toothbrush'], ['toilet-back', 'dry-cloth'],
      ['sink-pedestal', 'rubber-gloves'], ['sink-pedestal', 'bath-neutral-cleaner'], ['sink-pedestal', 'old-toothbrush'], ['sink-pedestal', 'dry-cloth'],
      ['faucet', 'rubber-gloves'], ['faucet', 'citric-acid'], ['faucet', 'old-toothbrush'], ['faucet', 'microfiber-cloth'],
      ['shower-glass', 'citric-acid'], ['shower-glass', 'soft-sponge'], ['shower-glass', 'squeegee'], ['shower-glass', 'microfiber-cloth'],
      ['mirror', 'glass-cleaner'], ['mirror', 'microfiber-cloth'],
    ],
    steps: [
      [null, '창문을 열거나 환풍기를 켜고 시작해요.'],
      ['toilet-back', '변기 뒤 바닥의 먼지와 머리카락을 마른 걸레로 먼저 걷어내요.'],
      ['toilet-back', '중성 세정제를 뿌리고 제품에 적힌 시간만큼 기다린 뒤 이음새를 칫솔로 문질러요.'],
      ['toilet-back', '젖은 걸레로 닦고 마른 걸레로 물기를 없애요.'],
      ['sink-pedestal', '기둥 뒤 바닥과 벽 사이의 먼지를 마른 걸레로 걷어내요.'],
      ['sink-pedestal', '중성 세정제를 뿌리고 기둥과 바닥이 만나는 틈을 칫솔로 문질러요.'],
      ['sink-pedestal', '물 묻힌 걸레로 닦고 마른 걸레로 마무리해요.'],
      ['faucet', '수전 주변 물기를 닦고, 물에 녹인 구연산을 물때에 묻혀 제품 안내 시간만큼 둬요.'],
      ['faucet', '수전과 세면대 이음새를 칫솔로 문지른 뒤 물로 헹궈요.'],
      ['faucet', '극세사 천으로 물기를 닦아 물때가 다시 생기지 않게 해요.'],
      ['shower-glass', '구연산 물을 유리에 뿌리고 흠집 없는 스펀지로 문질러요.'],
      ['shower-glass', '물로 헹군 뒤 스퀴지로 위에서 아래로 물기를 밀어내요.'],
      ['shower-glass', '아래 틀의 남은 물기를 극세사 천으로 닦아요.'],
      ['mirror', '유리 세정제를 천에 뿌려 거울을 닦아요 (거울에 직접 많이 뿌리지 않기).'],
      ['mirror', '마른 극세사 천으로 한 방향으로 닦아 얼룩을 없애요.'],
    ],
  },
  {
    id: 'washer-drum', title: '드럼 세탁조·고무패킹 관리', category: 'washer', sort_order: 2,
    summary: '드럼 세탁기의 세탁조와 고무패킹 사이 찌든 때를 한 달에 한 번 관리해요.',
    condition_label: '드럼 세탁기', price_points: 0, cycle_days: 30,
    status: 'approved', source_note: SOURCE, is_demo_content: true, areas: [],
    supplies: [[null, 'drum-tub-cleaner'], [null, 'rubber-gloves'], [null, 'dry-cloth'], [null, 'soft-brush']],
    steps: [
      [null, '세탁조를 비우고 고무패킹 사이 이물질을 꺼내요.'],
      [null, '설명서에 적힌 위치에 세탁조 클리너를 넣어요.'],
      [null, '세탁조 청소(통세척) 코스를 실행해요.'],
      [null, '고무패킹과 문 안쪽 물기를 닦아요.'],
      [null, '문과 세제함을 열어 두고 말려요.'],
    ],
  },
  {
    id: 'washer-top', title: '통돌이 세탁조 관리', category: 'washer', sort_order: 3,
    summary: '통돌이 세탁기의 세탁조를 두 달에 한 번 관리해요.',
    condition_label: '통돌이 세탁기', price_points: 0, cycle_days: 60,
    status: 'approved', source_note: SOURCE, is_demo_content: true, areas: [],
    supplies: [[null, 'top-tub-cleaner'], [null, 'rubber-gloves'], [null, 'soft-brush']],
    steps: [
      [null, '세탁조를 비우고 거름망 찌꺼기를 버려요.'],
      [null, '설명서에 맞게 물을 받고 세탁조 클리너를 넣어요.'],
      [null, '세탁조 청소 코스를 실행하거나 안내 시간만큼 불려요.'],
      [null, '거름망을 솔로 닦아 다시 끼우고 뚜껑을 열어 말려요.'],
    ],
  },
  {
    id: 'bedding-long', title: '이불·베개 장기 관리', category: 'bedding', sort_order: 4,
    summary: '자주 빨지 않는 이불과 베개를 석 달에 한 번 세탁해요.',
    condition_label: '일반 침구', price_points: 0, cycle_days: 90,
    status: 'approved', source_note: SOURCE, is_demo_content: true, areas: [],
    supplies: [[null, 'mild-detergent'], [null, 'large-laundry-net']],
    steps: [
      [null, '세탁 라벨에서 물세탁 가능 여부와 온도를 확인해요.'],
      [null, '큰 세탁망에 넣어요.'],
      [null, '라벨에 맞는 코스로 세탁해요.'],
      [null, '충전재가 뭉치지 않게 완전히 말려요.'],
    ],
  },
  {
    id: 'drain-deep', title: '배수구 심층 세척', category: 'drain', sort_order: 5,
    summary: '주방 싱크대 배수구의 냄새와 찌꺼기를 한 달에 한 번 관리해요.',
    condition_label: '공통 (주방 싱크대)', price_points: 0, cycle_days: 30,
    status: 'approved', source_note: SOURCE, is_demo_content: true, areas: [],
    supplies: [[null, 'drain-cleaner'], [null, 'rubber-gloves'], [null, 'old-toothbrush'], [null, 'plastic-bag']],
    steps: [
      [null, '거름망을 꺼내 찌꺼기를 비닐봉지에 버려요.'],
      [null, '거름망과 입구를 칫솔로 닦아요.'],
      [null, '세정제를 표시된 양만큼 붓고 안내 시간만큼 기다려요.'],
      [null, '물을 충분히 흘려 헹구고 거름망을 다시 끼워요.'],
    ],
  },
  {
    // 공개되지 않은 팩: 전시관과 상세에 나오면 안 된다 (검증용)
    id: 'window-frame', title: '창틀 먼지 청소', category: 'drain', sort_order: 9,
    summary: '후속 콘텐츠 후보 (초안)', condition_label: '공통', price_points: 0, cycle_days: 30,
    status: 'draft', source_note: SOURCE, is_demo_content: true, areas: [],
    supplies: [[null, 'dry-cloth']], steps: [[null, '초안']],
  },
];
