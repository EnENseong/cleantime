import Link from 'next/link';
import { loginHref } from '@/lib/auth/redirect';
import { priceLabel } from '@/lib/catalog/labels';
import type { PackDetail } from '@/lib/catalog/types';
import { applyHref } from '@/lib/member/apply';
import ui from '../ui.module.css';
import styles from './catalog.module.css';

/**
 * 10회차 D14 구매 전 미리보기(비회원·로그인 비구매자 공통). 본문은 받지도 않는다 — 이 화면에 오는 PackDetail은
 * 준비물·단계·출처가 비어 있고(access = 'preview'), 공개 필드(예시 이름 2개·개수)만 쓴다.
 * 순서: (머리) 대상과 결과 → 준비물 예시 → 구매 후 받을 내용 → 모의 가격 → ‘일정과 가격 확인’
 */
export function PaidPreview({ pack, signedIn }: { pack: PackDetail; signedIn: boolean }) {
  const rest = Math.max(pack.supplyCount - pack.previewSupplies.length, 0);
  return (
    <>
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="preview-supplies">
          <h2 id="preview-supplies">
            준비물 예시 <span>전체 {pack.supplyCount}가지</span>
          </h2>
          <ul className={styles.previewList}>
            {pack.previewSupplies.map((name) => (
              <li key={name}>{name}</li>
            ))}
            {rest > 0 && <li className={styles.previewMore}>외 {rest}가지는 구매 후 용도·고르는 기준과 함께 보여요</li>}
          </ul>
          <p className={styles.previewHint}>지금 가진 도구로 할 수 있을지 먼저 가늠해 보세요.</p>
        </section>
        <section className={styles.panel} aria-labelledby="preview-unlock">
          <h2 id="preview-unlock">구매 후 받는 것</h2>
          <ul className={styles.previewList}>
            <li>전체 준비물 {pack.supplyCount}가지 — 용도·고르는 기준</li>
            <li>순서대로 하는 방법 {pack.stepCount}단계 원문</li>
            <li>방법의 상세 출처</li>
            <li>내 일정 1개 — 첫 청소일과 주기를 정해 바로 추가</li>
          </ul>
          <p className={styles.priceBox}>
            <b>{priceLabel(pack.pricePoints)}</b> 모의 포인트 · 실제 결제는 없어요
          </p>
        </section>
      </div>
      <div className={styles.add} role="region" aria-label="일정과 가격 확인">
        <p className={styles.addSummary}>
          <b>
            {pack.title} · {priceLabel(pack.pricePoints)}
          </b>
          <span>
            {signedIn
              ? '다음 화면에서 첫 청소일·주기와 내 잔액을 확인한 뒤 구매해요.'
              : '로그인하면 이 팩으로 돌아와 날짜와 가격을 확인해요.'}
          </span>
        </p>
        <Link className={`${ui.button} ${styles.addButton}`} href={signedIn ? applyHref(pack.id, []) : loginHref(`/packs/${pack.id}`)}>
          일정과 가격 확인
        </Link>
      </div>
    </>
  );
}

/** 구매한 유료 팩: 본문 아래 막대에 ‘구매한 팩’과 내 일정으로 가는 길. 다시 사거나 덮어쓰지 않는다 */
export function PurchasedBar({ pack, scheduleId }: { pack: PackDetail; scheduleId: string | null }) {
  return (
    <div className={styles.add} role="region" aria-label="구매한 팩">
      <p className={styles.addSummary}>
        <b>구매한 팩 · {pack.title}</b>
        <span>전체 준비물과 방법을 언제든 다시 볼 수 있어요. 일정은 내 일정에서 관리해요.</span>
      </p>
      <Link className={`${ui.button} ${styles.addButton}`} href={scheduleId ? `/schedule/${scheduleId}` : '/schedule'}>
        내 일정 보기
      </Link>
    </div>
  );
}
