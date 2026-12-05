'use client';

import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatShort, todayInSeoul, type ISODate } from '@/lib/date';
import { dueOf, moveProblem, moveRange, newRequest, quickDates, type Movable, type MoveServer } from '@/lib/member/move';
import tap from '../interaction.module.css';
import ui from '../ui.module.css';
import styles from './move.module.css';
import { dueSync, useDue } from './useDue';

export interface MoveTarget extends Movable {
  title: string;
  cycleDays: number;
  lastDoneDate: ISODate | null;
}

interface Props {
  target: MoveTarget;
  server: MoveServer;
  today: ISODate;
  className: string;
  children: ReactNode;
}

/** 두 번 누르기의 두 번째 누름이 방금 열린 날짜나, 방금 닫힌 창 아래의 링크에 닿지 않게 */
const DOUBLE_PRESS_MS = 300;

/** 다른 곳을 바로 누른 것과 키보드로 누른 것은 그대로 둔다 */
function ignoreSecondPress({ clientX, clientY }: MouseEvent) {
  const stop = (event: globalThis.MouseEvent) => {
    if (event.detail === 0 || Math.hypot(event.clientX - clientX, event.clientY - clientY) > 12) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), DOUBLE_PRESS_MS);
}

/**
 * 날짜 변경 버튼과 날짜 고르기(11-2G). U01 ⋯, U05 예정일, 완료 결과가 함께 쓴다.
 * 넓은 화면은 버튼 옆 팝오버, 좁은 화면은 바텀시트. 둘 다 같은 dialog라 Esc·바깥 누름·포커스 복귀가 같다.
 */
export function MoveDue({ target, server, today, className, children }: Props) {
  const [opened, setOpened] = useState<ISODate | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const saving = target.id in useDue().pending;
  // 열어 둔 화면이 자정을 넘겼으면 지금 한국 날짜로 연다
  const now = () => [today, server.fixedToday ?? todayInSeoul()].sort()[1];

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        data-move={target.id}
        aria-haspopup="dialog"
        aria-expanded={opened !== null}
        aria-disabled={saving}
        onClick={() => !saving && setOpened(now())}
      >
        {children}
      </button>
      {opened && <DatePanel target={target} server={server} opened={opened} now={now} anchor={trigger} onClose={() => setOpened(null)} />}
    </>
  );
}

interface PanelProps extends Pick<Props, 'target' | 'server'> {
  opened: ISODate;
  now: () => ISODate;
  anchor: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

function DatePanel({ target, server, opened, now, anchor, onClose }: PanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const openedAt = useRef(0);
  const id = useId();
  const [today, setToday] = useState(opened);
  const current = target.nextDueDate;
  const range = moveRange(today, target.lastDoneDate);
  const [custom, setCustom] = useState(current >= range.from ? current : '');
  const [problem, setProblem] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = dialog.current!;
    // 12-D: 넓은 화면(absolute 팝오버)에서 showModal의 첫 초점이 페이지를 맨 위로 스크롤해,
    // 누른 줄과 떨어진 곳에 창이 열렸다. 연 직후 원래 스크롤로 되돌린 다음 버튼 옆에 놓는다
    const { scrollX, scrollY } = window;
    el.showModal();
    if (window.scrollX !== scrollX || window.scrollY !== scrollY) window.scrollTo(scrollX, scrollY);
    place(el, anchor.current!);
    heading.current?.focus({ preventScroll: true });
    openedAt.current = performance.now();
    return () => el.close();
  }, [anchor]);

  function shut(event: MouseEvent) {
    ignoreSecondPress(event);
    dialog.current?.close();
  }

  function pick(to: string, event: MouseEvent) {
    if (event.timeStamp - openedAt.current < DOUBLE_PRESS_MS) return;
    // 고르는 사이 자정이 지났으면 새 오늘로 다시 판정한다. 화면에 보이던 날짜를 다른 날로 바꾸지 않는다
    const latest = now();
    if (latest !== today) setToday(latest);
    const wrong = moveProblem(to, moveRange(latest, target.lastDoneDate));
    setProblem(wrong);
    if (wrong) return;
    shut(event);
    if (to !== current) {
      void dueSync.save(server, { id: target.id, title: target.title, from: current, to, undo: false, base: dueOf(target), request: newRequest() });
      // 키보드로 골랐으면 결과와 ‘실행 취소’가 있는 안내로 이어 준다
      if (event.detail === 0) requestAnimationFrame(() => visible('[data-move-toast]')?.focus());
    }
  }

  // 예정일 칸(dl)의 글자 모양을 물려받지 않게 문서 끝에 그린다
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.panel}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-now`}
      // 개발 모드는 효과를 두 번 실행해 닫힘이 한 번 더 온다
      onClose={() => !dialog.current?.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && e.timeStamp - openedAt.current > DOUBLE_PRESS_MS && shut(e)}
    >
      <div className={styles.body}>
        <div className={styles.head}>
          <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
            언제로 옮길까요?
          </h2>
          <button type="button" className={styles.close} onClick={shut}>
            닫기
          </button>
        </div>
        <p id={`${id}-now`} className={styles.now}>
          {target.title} · 지금 {formatShort(current, today)}
        </p>
        <ul className={styles.quick}>
          {quickDates(today, range).map((q) => (
            <li key={q.name}>
              <button type="button" className={`${tap.row} ${styles.option}`} aria-disabled={q.date === current} onClick={(e) => q.date !== current && pick(q.date, e)}>
                <span>{q.name}</span>
                <span className={styles.optionDate}>{q.date === current ? '지금 예정일' : formatShort(q.date, today)}</span>
              </button>
            </li>
          ))}
        </ul>
        <label className={styles.customLabel} htmlFor={`${id}-date`}>
          직접 선택
        </label>
        <div className={styles.custom}>
          <input
            id={`${id}-date`}
            type="date"
            min={range.from}
            max={range.to}
            value={custom}
            aria-invalid={problem !== null}
            aria-describedby={`${id}-problem`}
            onChange={(e) => {
              setCustom(e.target.value);
              setProblem(null);
            }}
          />
          <button type="button" className={`${ui.button} ${ui.key}`} disabled={!custom || custom === current} onClick={(e) => pick(custom, e)}>
            날짜 변경
          </button>
        </div>
        <p id={`${id}-problem`} className={styles.problem} role="alert">
          {problem}
        </p>
        <p className={styles.fine}>{target.cycleDays}일마다 반복하는 주기는 그대로예요.</p>
      </div>
    </dialog>,
    document.body,
  );
}

/**
 * 넓은 화면의 자리. 목록 끝의 ⋯는 왼쪽(달력과 줄의 이름을 가리지 않게), 왼쪽 끝의 U05 버튼은 오른쪽(바꿀 날짜를 가리지 않게),
 * 대표 카드의 ⋯는 아래. 페이지와 함께 스크롤된다. 좁은 화면은 CSS가 바닥에 붙인다.
 */
function place(panel: HTMLDialogElement, anchor: HTMLElement) {
  if (getComputedStyle(panel).position !== 'absolute') return;
  const gap = 8;
  const at = anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = panel;
  const toLeft = at.left > width * 2;
  const toRight = at.left < width / 2;
  const top = Math.max(gap, Math.min(toLeft || toRight ? at.top : at.bottom, window.innerHeight - height - gap));
  const left = toRight ? at.right + gap * 2 : (toLeft ? at.left - gap : at.right) - width;
  panel.style.top = `${top + window.scrollY}px`;
  panel.style.left = `${left + window.scrollX}px`;
}

/** 숨겨 둔 이전 화면(React Activity)이 아니라 지금 보이는 요소 */
export function visible(selector: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length > 0);
}
