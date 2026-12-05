import { REVIEW_TOOLS_VISIBLE } from '@/lib/review-tools';
import styles from './catalog.module.css';

/**
 * 검토용: 화면 데이터가 실제 Supabase에서 왔는지 시드인지 숨기지 않고 표시한다.
 * 12-B: 검토 도구와 같은 조건으로, 운영 빌드에서는 그리지 않는다(데이터 출처 주소 비노출).
 */
export function CatalogSourceNote({ note }: { note: string }) {
  if (!REVIEW_TOOLS_VISIBLE) return null;
  return (
    <aside className={styles.review} aria-label="검토 정보">
      <b>검토 정보</b> · 전시 데이터: {note}
    </aside>
  );
}
