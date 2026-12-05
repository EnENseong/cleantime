/**
 * 완료 결과 카드의 연출(0.6초): 먼지가 카드 밖으로 밀려나고 → 빈자리에 도장이 찍히고 → 다음 청소일에 형광펜.
 * 먼지는 0.12초 멈춰 있다가 떠난다 — 눈이 아래쪽 완료 버튼에서 올라올 시간.
 * animate()는 한 번 끝나면 남지 않아, 숨겼다 다시 보여도(뒤로 가기) 되풀이되지 않는다.
 * 완성된 모습은 CSS에 있으므로 재생하지 않아도 결과 화면은 그대로다.
 */
export function playFinish(card: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const play = (part: string, from: Keyframe, to: Keyframe, timing: KeyframeAnimationOptions) =>
    card.querySelector(`[data-finish='${part}']`)?.animate([from, to], { ...timing, fill: 'backwards' });

  play('dust', { opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateX(90px) rotate(40deg)' }, { delay: 120, duration: 200, easing: 'ease-in' });
  play('stamp', { opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'none' }, { delay: 280, duration: 140, easing: 'ease-in' });
  play('next', { backgroundSize: '0 100%' }, { backgroundSize: '100% 100%' }, { delay: 420, duration: 180, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' });
}
