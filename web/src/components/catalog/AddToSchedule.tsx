'use client';

import Link from 'next/link';
import { loginHref } from '@/lib/auth/redirect';
import { applyHref } from '@/lib/member/apply';
import { pendingSelection } from '@/lib/catalog/selection';
import type { PackDetail } from '@/lib/catalog/types';
import ui from '../ui.module.css';
import styles from './catalog.module.css';

interface Props {
  pack: PackDetail;
  /** 부위를 고르는 팩이면 선택한 부위 ID, 아니면 빈 배열 */
  areaIds: readonly string[];
  signedIn: boolean;
}

/**
 * 화면 아래에 붙는 담기 막대. 준비물·방법이 길어도 고른 결과와 버튼이 항상 보인다(6회차 보완).
 * 비회원: 로그인 화면으로 (복귀 주소 = 같은 팩 + 같은 선택).
 * 회원: 같은 선택으로 U04 일정 등록(/packs/{id}/apply?areas=…)으로.
 */
export function AddToSchedule({ pack, areaIds, signedIn }: Props) {
  const pending = pendingSelection(pack, areaIds);
  const names = pack.areas.filter((a) => pending.areaIds.includes(a.id)).map((a) => a.name);
  const href = signedIn ? applyHref(pending.packId, pending.areaIds) : loginHref(pending.returnTo);
  const data = { 'data-pack-id': pending.packId, 'data-area-ids': pending.areaIds.join(',') };

  return (
    // 11-2C: 좁은 화면에서도 한 줄(고른 곳 + 버튼). 버튼 이름은 보이는 글과 같게(11-2C 보완)
    <div className={`${styles.add} ${styles.addRow}`} role="region" aria-label="내 일정에 담기">
      <p className={styles.addSummary}>
        <b>{names.length ? `${names.length}곳 · ${names.join(', ')}` : pack.title}</b>
        <span>{signedIn ? '다음 화면에서 첫 날짜와 주기를 정해요.' : '로그인 후 고른 곳이 그대로 열려요'}</span>
      </p>
      <Link className={`${ui.button} ${styles.addButton}`} href={href} {...data}>
        {signedIn ? '일정 설정하기' : '로그인하고 계속'}
      </Link>
    </div>
  );
}
