'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import ui from '../ui.module.css';

/**
 * 로그인 뒤 돌아온 결과를 한 번 알리고, 주소의 ?restored=1 표시는 지운다
 * (새로고침해도 선택은 ?areas=로 유지되지만 안내는 반복하지 않는다).
 */
export function RestoreNotice({ message, cleanHref, action }: { message: string; cleanHref: string; action?: { href: string; label: string } }) {
  useEffect(() => {
    window.history.replaceState(null, '', cleanHref);
  }, [cleanHref]);

  return (
    <div role="status">
      <p className={ui.notice} style={{ marginTop: 'var(--s4)' }}>
        ✓ {message}
        {action && (
          <>
            {' '}
            <Link href={action.href} className={ui.noticeLink}>
              {action.label}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
