import type { ISODate } from '@/lib/date';
import { visible } from './MoveDue';
import styles from './move.module.css';

const onScreen = (el: HTMLElement | null | undefined) => {
  const r = el?.getBoundingClientRect();
  return r && r.height > 8 && r.top >= 0 && r.bottom <= window.innerHeight ? el : null;
};

/** 마지막으로 도착한 자리의 테두리 */
let landing: Animation | null = null;

/**
 * 옮긴 청소가 어디로 갔는지 보여 준다(0.36초): 이름표가 있던 자리에서 달력의 새 날짜로 날아가고, 그 칸 테두리가 잠깐 남는다.
 * 새 날짜가 지금 펼친 주에 없으면 목록의 새 줄로, 그것도 안 보이면 달력의 ‘다음’ 화살표로. 화면은 스크롤하지 않는다.
 */
export function flyToDate(root: HTMLElement, from: DOMRect, id: string, title: string, date: ISODate): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // 저장되지 않아 바로 되돌아올 때 두 곳이 함께 강조되지 않게
  landing?.cancel();
  const cell = root.querySelector<HTMLElement>(`[data-date='${date}']`);
  const open = cell?.closest<HTMLElement>('[data-open]')?.dataset.open === 'true';
  const shown = [...root.querySelectorAll<HTMLElement>("[data-open='true'] [data-date]")].at(-1)?.dataset.date;
  const to =
    onScreen(open ? cell : null) ??
    onScreen(root.querySelector<HTMLElement>(`[data-item='${id}']`)) ??
    (shown && date > shown ? onScreen(root.querySelector<HTMLElement>('[data-next]')) : null);
  if (!to) return;

  const slip = document.createElement('span');
  slip.className = styles.slip;
  slip.textContent = title;
  slip.ariaHidden = 'true';
  document.body.append(slip);
  const end = to.getBoundingClientRect();
  const x = Math.min(end.left + end.width / 2, end.left + 110) - slip.offsetWidth / 2;
  const y = end.top + Math.min(end.height, 64) / 2 - slip.offsetHeight / 2;
  const startY = Math.min(Math.max(from.top + 12, 8), window.innerHeight - 48);
  slip.animate(
    [
      { transform: `translate(${from.left + 12}px, ${startY}px)`, opacity: 1 },
      { transform: `translate(${x}px, ${y}px) scale(0.8)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x}px, ${y}px) scale(0.5)`, opacity: 0 },
    ],
    { duration: 360, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' },
  ).onfinish = () => slip.remove();
  // 달력 칸은 바깥이 잘리므로 안쪽에 두른다
  const ring = (color: string) => ({ outline: `3px solid ${color}`, outlineOffset: to === cell ? '-3px' : '3px' });
  landing = to.animate([ring('#2347c6'), { ...ring('#2347c6'), offset: 0.6 }, ring('transparent')], { delay: 300, duration: 1100 });
}

/** 옮긴 줄이 다시 그려져 포커스를 잃었으면 새 자리의 버튼으로. 화면은 움직이지 않는다 */
export function keepFocus(id: string): void {
  if (document.activeElement && document.activeElement !== document.body) return;
  visible(`[data-move='${id}']`)?.focus({ preventScroll: true });
}
