import Link from 'next/link';
import ui from '@/components/ui.module.css';

/** 공개되지 않았거나 없는 팩 주소 */
export default function PackNotFound() {
  return (
    <main className={ui.main}>
      <Link href="/packs" className={ui.back}>
        ← 전시관
      </Link>
      <h1 className={ui.h1}>찾을 수 없는 팩이에요</h1>
      <p className={ui.dashedBox}>공개되지 않았거나 주소가 바뀐 팩이에요. 전시관에서 다른 무료 루틴을 둘러보세요.</p>
    </main>
  );
}
