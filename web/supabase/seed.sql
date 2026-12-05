-- 자동 생성 파일: scripts/generate-seed-sql.mjs (원본 src/lib/catalog/seed.ts). 직접 고치지 않는다.
-- 12-I: 출처는 각 팩의 source_note(확인한 공식 안내 또는 근거 없음 표시). 원격 기존 데이터에는 이 파일 대신 supabase/ops/12i-*.sql 을 쓴다(부위 삭제가 일정 FK를 깬다).
begin;

insert into public.supplies (id, name, purpose, criteria, shop_url, shop_label) values
  ('rubber-gloves', '고무장갑', '세정제로부터 손 보호', '손목까지 덮는 길이', 'https://search.shopping.naver.com/search/all?query=%EA%B3%A0%EB%AC%B4%EC%9E%A5%EA%B0%91', '네이버쇼핑 검색 결과'),
  ('bath-neutral-cleaner', '욕실용 중성 세정제', '바닥·도기 표면의 때 제거', '‘중성’ 표시 확인, 다른 세정제와 섞지 않기', 'https://search.shopping.naver.com/search/all?query=%EC%9A%95%EC%8B%A4%20%EC%A4%91%EC%84%B1%20%EC%84%B8%EC%A0%95%EC%A0%9C', '네이버쇼핑 검색 결과'),
  ('old-toothbrush', '낡은 칫솔', '이음새·틈 문지르기', null, null, null),
  ('dry-cloth', '마른 걸레', '먼지 걷어내기와 물기 마무리', null, null, null),
  ('microfiber-cloth', '극세사 천', '물때 닦기와 광택 마무리', '보풀이 적은 것', 'https://search.shopping.naver.com/search/all?query=%EA%B7%B9%EC%84%B8%EC%82%AC%20%ED%96%89%EC%A3%BC', '네이버쇼핑 검색 결과'),
  ('citric-acid', '구연산', '수전·유리의 하얀 물때 녹이기', '염소계 표백제·곰팡이 제거제와 섞지 않기. 대리석·도금 면은 제품 설명 확인', 'https://search.shopping.naver.com/search/all?query=%EA%B5%AC%EC%97%B0%EC%82%B0%20%EC%B2%AD%EC%86%8C%EC%9A%A9', '네이버쇼핑 검색 결과'),
  ('soft-sponge', '흠집 없는 스펀지', '유리 표면 문지르기', '‘흠집 방지’ 또는 비마모 표시', null, null),
  ('squeegee', '스퀴지', '유리 물기 밀어내기', '고무날이 곧고 갈라지지 않은 것', 'https://search.shopping.naver.com/search/all?query=%EC%9A%95%EC%8B%A4%20%EC%8A%A4%ED%80%B4%EC%A7%80', '네이버쇼핑 검색 결과'),
  ('glass-cleaner', '유리 세정제', '거울 얼룩 제거', '거울·유리용 표시 확인', 'https://search.shopping.naver.com/search/all?query=%EC%9C%A0%EB%A6%AC%20%EC%84%B8%EC%A0%95%EC%A0%9C', '네이버쇼핑 검색 결과'),
  ('drum-tub-cleaner', '드럼 세탁기용 세탁조 클리너', '세탁조 청소 코스에 넣어 세탁통 안쪽 때 제거', '‘드럼용’ 또는 ‘드럼 겸용’ 표시와 산소계 성분 확인. 염소계·산성 클리너는 피하기', 'https://search.shopping.naver.com/search/all?query=%EB%93%9C%EB%9F%BC%20%EC%84%B8%ED%83%81%EC%A1%B0%20%ED%81%B4%EB%A6%AC%EB%84%88', '네이버쇼핑 검색 결과'),
  ('top-tub-cleaner', '통돌이 세탁기용 세탁조 클리너', '통세척 코스나 불림에 넣어 세탁통 안쪽 때 제거', '‘일반(통돌이)용’ 표시와 산소계 성분 확인. 염소계·산성 클리너는 피하기', 'https://search.shopping.naver.com/search/all?query=%ED%86%B5%EB%8F%8C%EC%9D%B4%20%EC%84%B8%ED%83%81%EC%A1%B0%20%ED%81%B4%EB%A6%AC%EB%84%88', '네이버쇼핑 검색 결과'),
  ('soft-brush', '부드러운 솔', '고무패킹·거름망 닦기', '패킹·망이 긁히지 않는 부드러운 솔', null, null),
  ('mild-detergent', '중성세제', '침구 세탁', '세탁 라벨(취급 표시)에 맞는 세제', null, null),
  ('large-laundry-net', '큰 세탁망', '이불 형태 유지', '이불이 들어가는 크기', 'https://search.shopping.naver.com/search/all?query=%EC%9D%B4%EB%B6%88%20%EC%84%B8%ED%83%81%EB%A7%9D', '네이버쇼핑 검색 결과'),
  ('drain-cleaner', '배수구용 세정제', '배수구 안쪽 찌꺼기 분해', '사용 가능한 배관 재질 확인. 다른 세정제와 섞지 않기', 'https://search.shopping.naver.com/search/all?query=%EB%B0%B0%EC%88%98%EA%B5%AC%20%EC%84%B8%EC%A0%95%EC%A0%9C', '네이버쇼핑 검색 결과'),
  ('plastic-bag', '비닐봉지', '거름망 찌꺼기 버리기', null, null, null)
on conflict (id) do update set name = excluded.name, purpose = excluded.purpose, criteria = excluded.criteria,
  shop_url = excluded.shop_url, shop_label = excluded.shop_label;

insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order, source_note, is_demo_content) values
  ('bathroom-corners', '화장실 구석 청소', '변기 뒤, 세면대 기둥 뒤, 수전 주변처럼 우리 집에 있는 곳만 골라 준비물과 방법을 확인해요.', 'bathroom', '집에 있는 부위 중 직접 선택', 0, null, 'approved', 1, '청소때 기본 가이드 · 제조사 공식 안내로 확인한 출처는 없어요. 세정제의 양·기다리는 시간·쓸 수 있는 표면은 각 제품 표시사항을 따르세요.', true),
  ('washer-drum', '드럼 세탁조·고무패킹 관리', '세탁조 청소 코스를 돌리고, 도는 동안 고무패킹 주름까지 닦는 드럼 세탁기 한 달 기본 관리예요. 제조사와 상관없이 쓸 수 있게 코스 이름은 설명서를 따르도록 안내해요.', 'washer', '드럼 세탁기 · 세탁조 청소 포함', 0, 30, 'approved', 2, 'LG전자 고객지원 「[LG 드럼세탁기 청소] 세탁기 관리 방법을 알고 싶어요」(2026.05.29) 기준 — 통살균 월 1~2회, 고무패킹 월 1회, 산소계 클리너 권장. 코스 이름·클리너 넣는 곳은 제조사·모델마다 달라 사용설명서를 확인하세요. https://www.lge.co.kr/support/solutions-1436232784400', true),
  ('washer-top', '통돌이 세탁조 관리', '통돌이 세탁기의 세탁조를 한 달에 한 번 통세척해요. 통세척 코스가 없는 모델의 불림 방법도 함께 안내해요.', 'washer', '통돌이(일반) 세탁기', 0, 30, 'approved', 3, 'LG전자 고객지원 「[LG 통돌이 세탁기 청소] 통세척/통살균 하는 방법을 알고 싶어요」(2026.12.04) 기준 — 월 1회 통세척, 코스가 없는 모델의 불림 방법, 산소계 클리너 권장. 다른 제조사는 사용설명서를 확인하세요. https://www.lge.co.kr/support/solutions-1430889036106', true),
  ('bedding-long', '이불·베개 장기 관리', '자주 빨지 않는 이불과 베개를 석 달에 한 번 챙겨 빨아요. 세탁 방법은 각 제품의 세탁 라벨을 따라요.', 'bedding', '물세탁할 수 있는 이불·베개', 0, 90, 'approved', 4, '청소때 기본 가이드 · 세탁 방법은 각 이불·베개의 세탁 라벨(취급 표시)을 기준으로 해요. 90일 주기는 청소때가 정한 기본값이고, 제조사 공식 근거로 확인하지 않았어요.', true),
  ('drain-deep', '배수구 심층 세척', '주방 싱크대 거름망과 배수구 입구의 찌꺼기·냄새를 한 달에 한 번 정리해요.', 'drain', '주방 싱크대 배수구', 0, 30, 'approved', 5, '청소때 기본 가이드 · 제조사 공식 안내로 확인한 출처는 없어요. 세정제의 양·시간·쓸 수 있는 배관은 제품 표시사항을 따르세요.', true),
  ('window-frame', '창틀 먼지 청소', '후속 콘텐츠 후보 (초안)', 'drain', '공통', 0, 30, 'draft', 9, '초안', true)
on conflict (id) do update set title = excluded.title, summary = excluded.summary, category = excluded.category,
  condition_label = excluded.condition_label, price_points = excluded.price_points, cycle_days = excluded.cycle_days,
  status = excluded.status, sort_order = excluded.sort_order, source_note = excluded.source_note,
  is_demo_content = excluded.is_demo_content;

delete from public.pack_steps where pack_id in ('bathroom-corners', 'washer-drum', 'washer-top', 'bedding-long', 'drain-deep', 'window-frame');
delete from public.pack_supplies where pack_id in ('bathroom-corners', 'washer-drum', 'washer-top', 'bedding-long', 'drain-deep', 'window-frame');
delete from public.pack_areas where pack_id in ('bathroom-corners', 'washer-drum', 'washer-top', 'bedding-long', 'drain-deep', 'window-frame');

insert into public.pack_areas (pack_id, id, name, description, sort_order) values
  ('bathroom-corners', 'toilet-back', '변기 뒤', '변기와 벽 사이 바닥, 이음새', 1),
  ('bathroom-corners', 'sink-pedestal', '세면대 기둥 뒤', '세면대 아래 기둥과 벽 사이', 2),
  ('bathroom-corners', 'faucet', '수전 주변', '수도꼭지 아래와 이음새 물때', 3),
  ('bathroom-corners', 'shower-glass', '샤워부스 유리', '유리 표면과 아래 틀', 4),
  ('bathroom-corners', 'mirror', '거울', '세면대 위 거울 얼룩', 5);

insert into public.pack_supplies (pack_id, area_id, supply_id, sort_order) values
  ('bathroom-corners', 'toilet-back', 'rubber-gloves', 1),
  ('bathroom-corners', 'toilet-back', 'bath-neutral-cleaner', 2),
  ('bathroom-corners', 'toilet-back', 'old-toothbrush', 3),
  ('bathroom-corners', 'toilet-back', 'dry-cloth', 4),
  ('bathroom-corners', 'sink-pedestal', 'rubber-gloves', 5),
  ('bathroom-corners', 'sink-pedestal', 'bath-neutral-cleaner', 6),
  ('bathroom-corners', 'sink-pedestal', 'old-toothbrush', 7),
  ('bathroom-corners', 'sink-pedestal', 'dry-cloth', 8),
  ('bathroom-corners', 'faucet', 'rubber-gloves', 9),
  ('bathroom-corners', 'faucet', 'citric-acid', 10),
  ('bathroom-corners', 'faucet', 'old-toothbrush', 11),
  ('bathroom-corners', 'faucet', 'microfiber-cloth', 12),
  ('bathroom-corners', 'shower-glass', 'citric-acid', 13),
  ('bathroom-corners', 'shower-glass', 'soft-sponge', 14),
  ('bathroom-corners', 'shower-glass', 'squeegee', 15),
  ('bathroom-corners', 'shower-glass', 'microfiber-cloth', 16),
  ('bathroom-corners', 'mirror', 'glass-cleaner', 17),
  ('bathroom-corners', 'mirror', 'microfiber-cloth', 18),
  ('washer-drum', null, 'drum-tub-cleaner', 1),
  ('washer-drum', null, 'rubber-gloves', 2),
  ('washer-drum', null, 'dry-cloth', 3),
  ('washer-drum', null, 'soft-brush', 4),
  ('washer-top', null, 'top-tub-cleaner', 1),
  ('washer-top', null, 'rubber-gloves', 2),
  ('washer-top', null, 'soft-brush', 3),
  ('bedding-long', null, 'mild-detergent', 1),
  ('bedding-long', null, 'large-laundry-net', 2),
  ('drain-deep', null, 'drain-cleaner', 1),
  ('drain-deep', null, 'rubber-gloves', 2),
  ('drain-deep', null, 'old-toothbrush', 3),
  ('drain-deep', null, 'plastic-bag', 4),
  ('window-frame', null, 'dry-cloth', 1);

insert into public.pack_steps (pack_id, area_id, step_no, body) values
  ('bathroom-corners', null, 1, '창문을 열거나 환풍기를 켜고 시작해요. 세정제는 한 번에 한 가지만 쓰고, 염소계(락스류)와 산성 제품(구연산 등)은 섞지 않아요.'),
  ('bathroom-corners', 'toilet-back', 2, '변기 뒤 바닥의 먼지와 머리카락을 마른 걸레로 먼저 걷어내요.'),
  ('bathroom-corners', 'toilet-back', 3, '중성 세정제를 뿌리고 제품에 적힌 시간만큼 기다린 뒤 이음새를 칫솔로 문질러요.'),
  ('bathroom-corners', 'toilet-back', 4, '젖은 걸레로 닦고 마른 걸레로 물기를 없애요.'),
  ('bathroom-corners', 'sink-pedestal', 5, '기둥 뒤 바닥과 벽 사이의 먼지를 마른 걸레로 걷어내요.'),
  ('bathroom-corners', 'sink-pedestal', 6, '중성 세정제를 뿌리고 기둥과 바닥이 만나는 틈을 칫솔로 문질러요.'),
  ('bathroom-corners', 'sink-pedestal', 7, '물 묻힌 걸레로 닦고 마른 걸레로 마무리해요.'),
  ('bathroom-corners', 'faucet', 8, '수전 주변 물기를 닦고, 제품 안내대로 물에 녹인 구연산을 물때에 묻혀 안내 시간만큼 둬요. 도금이 벗겨진 곳이나 대리석에는 쓰지 않아요.'),
  ('bathroom-corners', 'faucet', 9, '수전과 세면대 이음새를 칫솔로 문지른 뒤 물로 헹궈요.'),
  ('bathroom-corners', 'faucet', 10, '극세사 천으로 물기를 닦아 물때가 다시 생기지 않게 해요.'),
  ('bathroom-corners', 'shower-glass', 11, '구연산 물(제품 안내 농도)을 유리에 뿌리고 흠집 없는 스펀지로 문질러요.'),
  ('bathroom-corners', 'shower-glass', 12, '물로 헹군 뒤 스퀴지로 위에서 아래로 물기를 밀어내요.'),
  ('bathroom-corners', 'shower-glass', 13, '아래 틀의 남은 물기를 극세사 천으로 닦아요.'),
  ('bathroom-corners', 'mirror', 14, '유리 세정제를 천에 뿌려 거울을 닦아요 (거울에 직접 많이 뿌리지 않기).'),
  ('bathroom-corners', 'mirror', 15, '마른 극세사 천으로 한 방향으로 닦아 얼룩을 없애요.'),
  ('washer-drum', null, 1, '세탁물을 모두 꺼내고, 고무장갑을 낀 채 고무패킹 아래쪽을 살짝 젖혀 보푸라기·머리카락을 꺼내요.'),
  ('washer-drum', null, 2, '세탁조 클리너를 포장에 적힌 양만큼, 설명서에 적힌 곳(세제 투입구 또는 세탁통)에 넣어요.'),
  ('washer-drum', null, 3, '빈 세탁통으로 세탁조 청소 코스(통살균·통세척 등, 이름은 제조사마다 달라요)를 실행해요. 코스가 없으면 설명서의 대체 방법을 따라요.'),
  ('washer-drum', null, 4, '코스가 끝나면 고무패킹 전체와 문 안쪽의 물기·때를 솔과 마른 걸레로 닦아요.'),
  ('washer-drum', null, 5, '문과 세제함을 열어 두고 안이 완전히 마를 때까지 둬요.'),
  ('washer-top', null, 1, '세탁물을 모두 꺼내고, 거름망(먼지 거름망)을 빼서 찌꺼기를 버려요.'),
  ('washer-top', null, 2, '세탁조 클리너를 포장에 적힌 양만큼 세탁통에 골고루 뿌려요.'),
  ('washer-top', null, 3, '[통세척]·[통살균] 코스가 있으면 바로 실행해요. 없으면 물을 세탁조의 2/3 이상 받아 2~3분 돌린 뒤 끄고, 2~4시간 불린 다음 세탁·헹굼·탈수를 진행해요.'),
  ('washer-top', null, 4, '거름망을 솔로 닦아 다시 끼우고, 안이 마를 때까지 뚜껑을 열어 둬요.'),
  ('bedding-long', null, 1, '이불·베개의 세탁 라벨에서 물세탁·세탁기 사용 가능 여부와 물 온도를 확인해요. 물세탁이 안 되면 전문 세탁을 맡겨요.'),
  ('bedding-long', null, 2, '큰 세탁망에 넣어요. 세탁통에 꽉 차서 잘 돌지 않을 크기면 무리해서 넣지 않아요.'),
  ('bedding-long', null, 3, '라벨에 맞는 코스로 세탁해요. 이불 코스가 있으면 그 코스를 써요.'),
  ('bedding-long', null, 4, '충전재가 뭉치지 않게 중간중간 펴 주며 속까지 완전히 말려요.'),
  ('drain-deep', null, 1, '고무장갑을 끼고 거름망을 꺼내 찌꺼기를 비닐봉지에 담아 버려요.'),
  ('drain-deep', null, 2, '거름망과 배수구 입구, 뚜껑 안쪽을 칫솔로 닦아요.'),
  ('drain-deep', null, 3, '창문을 열고, 배수구 세정제를 표시된 양만큼 부어 안내 시간만큼 기다려요. 다른 세정제와 섞지 않아요.'),
  ('drain-deep', null, 4, '물을 충분히 흘려 헹구고 거름망을 다시 끼워요. 냄새·역류가 계속되면 관리사무소나 집주인에게 알려요.'),
  ('window-frame', null, 1, '초안');

commit;
