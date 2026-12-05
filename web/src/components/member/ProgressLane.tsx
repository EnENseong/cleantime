import type { CSSProperties } from 'react';
import styles from './round.module.css';

/**
 * 완료 바의 진행 줄: 체크한 만큼 형광펜이 그어지며 먼지를 오른쪽으로 민다.
 * 다 체크해도 먼지는 줄 끝에 남는다(청소 완료가 저장돼야 사라진다).
 */
export function ProgressLane({ done, total }: { done: number; total: number }) {
  return (
    <div
      className={styles.lane}
      style={{ '--r': done / total } as CSSProperties}
      role="progressbar"
      aria-label="방법 체크"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${total}단계 중 ${done}단계`}
    >
      <span className={styles.laneFill} />
      <span className={styles.laneDust} />
    </div>
  );
}
