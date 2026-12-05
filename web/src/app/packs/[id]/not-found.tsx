import { NotFoundPanel } from '@/components/notfound/NotFoundPanel';
import { CATALOG_HOME, PUBLIC_HOME } from '@/lib/routes';

/** 공개되지 않았거나 없는 팩 주소(조회 실패는 여기로 오지 않고 상세의 ‘다시 시도’ 안내로 간다) */
export default function PackNotFound() {
  return (
    <NotFoundPanel
      title="찾을 수 없는 팩이에요"
      body="공개가 끝났거나 주소가 바뀐 팩이에요. 전시관에서 다른 청소 팩을 둘러보세요."
      primary={{ href: CATALOG_HOME, label: '청소 팩 둘러보기' }}
      secondary={{ href: PUBLIC_HOME, label: '홈으로 돌아가기' }}
    />
  );
}
