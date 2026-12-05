import type { Routine } from '@/lib/schedule';

// 시연용 루틴 원본. 준비물·방법 문구는 예시이며 공개 전 제조사·공식 안내로 교체한다.
const SOURCE = '예시 콘텐츠 · 공개 전 제조사·공식 안내로 교체 예정';

export const ROUTINES = {
  drum: {
    id: 'drum',
    name: '드럼 세탁조 청소',
    pack: '드럼 세탁조·고무패킹 관리',
    place: '드럼 세탁기',
    cycleDays: 30,
    supplies: [
      { name: '드럼 세탁기용 세탁조 클리너', short: '클리너', qty: '1회분' },
      { name: '고무장갑', short: '고무장갑', qty: '1켤레' },
      { name: '마른 수건', short: '마른 수건', qty: '2장' },
      { name: '부드러운 솔 또는 칫솔', short: '솔', qty: '선택' },
    ],
    criteria: [
      '포장에 ‘드럼용’ 또는 ‘드럼 겸용’ 표시 확인',
      '설명서의 클리너 투입 위치와 통세척 코스 확인',
      '염소계와 산소계 세정제를 섞지 않기',
    ],
    steps: [
      '세탁조를 비우고 고무패킹 사이 이물질 꺼내기',
      '설명서에 적힌 위치에 클리너 넣기',
      '세탁조 청소(통세척) 코스 실행',
      '고무패킹과 문 안쪽 물기 닦기',
      '문과 세제함을 열어 두고 말리기',
    ],
    source: SOURCE,
  },
  drain: {
    id: 'drain',
    name: '배수구 청소',
    pack: '배수구 심층 세척',
    place: '주방 싱크대',
    cycleDays: 30,
    supplies: [
      { name: '배수구용 세정제', short: '세정제', qty: '1회분' },
      { name: '고무장갑', short: '고무장갑', qty: '1켤레' },
      { name: '낡은 칫솔', short: '칫솔', qty: '1개' },
      { name: '비닐봉지', short: '비닐봉지', qty: '1장' },
    ],
    criteria: ['용기에 적힌 사용 가능 배관 재질 확인', '다른 세정제와 섞지 않기'],
    steps: [
      '거름망을 꺼내 찌꺼기 버리기',
      '거름망과 입구를 칫솔로 닦기',
      '세정제를 표시된 양만큼 붓고 안내 시간 기다리기',
      '물을 충분히 흘려 헹구기',
      '거름망 다시 끼우기',
    ],
    source: SOURCE,
  },
  pet: {
    id: 'pet',
    name: '반려동물 침구 세탁',
    pack: '반려동물 가정 침구 관리',
    place: '방석·담요',
    cycleDays: 30,
    supplies: [
      { name: '테이프 클리너', short: '테이프 클리너', qty: '1개' },
      { name: '저자극 세제', short: '저자극 세제', qty: '1회분' },
      { name: '세탁망', short: '세탁망', qty: '1개' },
    ],
    criteria: ['세탁 라벨의 물 온도와 건조 방법 확인', '향이 강한 섬유유연제는 피하기'],
    steps: [
      '테이프 클리너로 털 먼저 떼기',
      '지퍼·벨크로를 잠그고 세탁망에 넣기',
      '라벨 표시대로 세탁',
      '완전히 말린 뒤 다시 깔기',
    ],
    source: SOURCE,
  },
  fan: {
    id: 'fan',
    name: '욕실 환풍기 청소',
    pack: '시안용 가상 루틴',
    place: '욕실 천장',
    cycleDays: 60,
    supplies: [
      { name: '안정적인 발판', short: '발판', qty: '1개' },
      { name: '중성세제', short: '중성세제', qty: '소량' },
      { name: '마른 걸레', short: '마른 걸레', qty: '2장' },
      { name: '고무장갑', short: '고무장갑', qty: '1켤레' },
    ],
    criteria: ['전원을 끈 뒤 작업', '덮개 분리 방법은 제품 설명서 확인'],
    steps: ['환풍기 전원 끄기', '덮개 분리하기', '덮개를 중성세제로 씻고 말리기', '팬 주변 먼지 닦기', '덮개 다시 끼우기'],
    source: SOURCE,
  },
  bedding: {
    id: 'bedding',
    name: '이불 빨래',
    pack: '이불·베개 장기 관리',
    place: '침구',
    cycleDays: 90,
    supplies: [
      { name: '중성세제', short: '중성세제', qty: '1회분' },
      { name: '큰 세탁망', short: '세탁망', qty: '1개' },
      { name: '건조대 또는 코인 건조기', short: '건조대', qty: '—' },
    ],
    criteria: ['세탁 라벨의 세탁 가능 여부 확인', '충전재가 뭉치지 않게 완전히 건조'],
    steps: ['세탁 라벨 확인', '큰 세탁망에 넣기', '표시된 코스로 세탁', '완전히 말리기'],
    source: SOURCE,
  },
} as const satisfies Record<string, Routine>;

export type RoutineId = keyof typeof ROUTINES;
