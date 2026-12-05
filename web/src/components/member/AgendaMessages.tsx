import Link from 'next/link';
import ui from '../ui.module.css';
import styles from './agenda.module.css';

/** 일정이 하나도 없을 때 */
export function AgendaEmpty() {
  return (
    <section className={styles.empty}>
      <h2>아직 등록한 청소가 없어요</h2>
      <p>우리 집에 맞는 루틴을 고르면 준비물과 청소일이 함께 저장돼요.</p>
      <Link href="/packs" className={ui.button}>
        첫 루틴 찾기
      </Link>
    </section>
  );
}

/** 조회 실패 */
export function AgendaError({ retryHref }: { retryHref: string }) {
  return (
    <div className={ui.dashedBox} role="alert">
      <p>일정을 불러오지 못했어요. 저장된 일정은 그대로 있어요. 잠시 후 다시 시도해 주세요.</p>
      <Link className={ui.button} href={retryHref} prefetch={false}>
        다시 시도
      </Link>
    </div>
  );
}
