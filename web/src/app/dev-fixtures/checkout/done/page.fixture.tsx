import { Suspense } from 'react';
import ui from '@/components/ui.module.css';

/** 대체 처리기가 ‘처리됨’으로 보낸 결과 화면(실제로는 아무것도 저장하지 않음) */
export default function FixtureDone({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <main className={ui.main}>
      <Suspense>
        {searchParams.then((sp) => (
          <h1 className={ui.h1}>
            대체 처리기 처리 완료 · {String(sp.kind)} · 누적 {String(sp.n)}회 (저장 없음)
          </h1>
        ))}
      </Suspense>
    </main>
  );
}
