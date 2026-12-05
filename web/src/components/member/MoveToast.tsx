'use client';

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { ISODate } from '@/lib/date';
import { undoOf } from '@/lib/member/due-sync';
import { dueOf, isNewer, noticeText, UNDO_LIMIT_MS, UNDO_SHOWN_MS, type Movable, type MoveNotice, type MoveServer } from '@/lib/member/move';
import { visible } from './MoveDue';
import styles from './move.module.css';
import { dueSync, useDue } from './useDue';

interface Props {
  server: MoveServer;
  today: ISODate;
  /** 이 화면에 있는 일정. 없거나 그 뒤로 완료·변경됐으면 안내하지 않는다 */
  find: (id: string) => Movable | undefined;
  /** U01: 날짜를 누르면 옮긴 자리로 */
  onShow?: (id: string, date: ISODate) => void;
}

/** 날짜 변경 결과와 실행 취소. 성공 안내는 10초 뒤 사라지고, 문제가 있으면 닫을 때까지 남는다 */
export function MoveToast({ server, today, find, onShow }: Props) {
  const { notice } = useDue();
  const item = notice && find(notice.change.id);
  const shown = notice && item && !isNewer(dueOf(item), notice.due) ? notice : null;
  return (
    <div className={styles.toastArea} role="status">
      {shown && <Toast key={shown.change.id} notice={shown} server={server} today={today} onShow={onShow} />}
    </div>
  );
}

function Toast({ notice, server, today, onShow }: Omit<Props, 'find'> & { notice: MoveNotice }) {
  const box = useRef<HTMLDivElement>(null);
  const { change, outcome } = notice;
  const [held, setHeld] = useState({ pointer: false, focus: false });
  const left = useRef({ notice, ms: UNDO_SHOWN_MS });
  const paused = held.pointer || held.focus;

  // 머무는 동안 10초는 멈추지만 서버의 10분은 흐른다. 지나면 누르기 전에 알리고 실행 취소를 거둔다
  const canUndo = outcome === 'saved' && !change.undo;
  useEffect(() => {
    if (!canUndo) return;
    const timer = setTimeout(() => {
      // 사라질 버튼에 포커스가 있었으면 안내에 남긴다
      if (box.current?.contains(document.activeElement)) box.current.focus();
      dueSync.expire(notice);
    }, UNDO_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [notice, canUndo]);

  // 만료 안내도 머무는 동안은 남고, 벗어나면 10초 뒤 사라진다
  useEffect(() => {
    if ((outcome !== 'saved' && outcome !== 'expired') || paused) return;
    if (left.current.notice !== notice) left.current = { notice, ms: UNDO_SHOWN_MS };
    const from = Date.now();
    const timer = setTimeout(dueSync.dismiss, left.current.ms);
    return () => {
      clearTimeout(timer);
      left.current = { notice, ms: Math.max(0, left.current.ms - (Date.now() - from)) };
    };
  }, [notice, outcome, paused]);

  // U05의 완료 막대 위에 놓는다
  useLayoutEffect(() => {
    const dock = visible('[data-dock]')?.getBoundingClientRect();
    if (dock && dock.top < window.innerHeight) box.current!.style.bottom = `${window.innerHeight - dock.top + 10}px`;
  }, []);

  function close() {
    const inside = box.current?.contains(document.activeElement);
    dueSync.dismiss();
    if (inside) visible(`[data-move='${change.id}']`)?.focus();
  }

  /** 누른 버튼이 사라지므로 키보드 포커스는 안내에 남긴다 */
  function act(event: MouseEvent, run: () => void) {
    if (event.detail === 0) box.current?.focus();
    run();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
  }

  const text = noticeText(notice, today);
  return (
    <div
      ref={box}
      className={styles.toast}
      data-move-toast
      tabIndex={-1}
      role="group"
      aria-label="날짜 변경 결과"
      onKeyDown={onKeyDown}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld((h) => ({ ...h, pointer: true }))}
      onPointerLeave={() => setHeld((h) => ({ ...h, pointer: false }))}
      onFocus={(e) => e.target.matches(':focus-visible') && setHeld((h) => ({ ...h, focus: true }))}
      onBlur={() => setHeld((h) => ({ ...h, focus: false }))}
    >
      <p>
        <small>{change.title}</small>
        {outcome === 'saved' && onShow ? (
          <button type="button" onClick={() => onShow(change.id, change.to)}>
            {text}
          </button>
        ) : (
          <span>{text}</span>
        )}
      </p>
      {canUndo && (
        <button type="button" className={styles.act} onClick={(e) => act(e, () => void dueSync.save(server, undoOf(notice)))}>
          실행 취소
        </button>
      )}
      {outcome === 'failed' && (
        <button type="button" className={styles.act} onClick={(e) => act(e, () => void dueSync.save(server, change))}>
          다시 시도
        </button>
      )}
      {outcome === 'unsure' && (
        <button type="button" className={styles.act} onClick={(e) => act(e, () => void dueSync.check(server, change))}>
          다시 확인
        </button>
      )}
      {outcome !== 'saving' && (
        <button type="button" className={styles.dismiss} aria-label="닫기" onClick={close}>
          ✕
        </button>
      )}
    </div>
  );
}
