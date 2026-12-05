import type { Stage } from './stage';

/**
 * 12-H 휴대폰 진단 화면. 미리보기 배포·개발·검토 빌드에서 `/?diag=1`로만 켜진다(운영 빌드에서는 불러오지 않음).
 * 화면 위에 떠 있을 뿐 문서 배치를 바꾸지 않고, 아무것도 보내거나 저장하지 않는다(복사 버튼만 있음).
 * 기록: 스크롤 위치, 화면 높이(innerHeight·visualViewport), 장면, 실제·그림 진행률, 캔버스 위·아래,
 * 입력 없이 생긴 큰 스크롤 변화(튐), 화면 크기 변화.
 */
export function startDiag(stage: Stage): () => void {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText =
    'position:fixed;right:6px;top:calc(env(safe-area-inset-top) + 56px);z-index:2147483647;max-width:min(300px,78vw);' +
    'padding:6px 8px;background:rgba(0,0,0,.78);color:#fff;font:11px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;border-radius:6px';
  const text = document.createElement('div');
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:6px;margin-top:4px';
  const button = (label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'font:inherit;padding:4px 8px;border:1px solid #fff;background:none;color:#fff;border-radius:4px';
    b.addEventListener('click', onClick);
    bar.append(b);
    return b;
  };
  box.append(text, bar);
  document.body.append(box);

  const log: string[] = [];
  const add = (line: string) => {
    log.push(`${(performance.now() / 1000).toFixed(1)}s ${line}`);
    if (log.length > 40) log.shift();
  };
  let open = true;
  button('접기', () => {
    open = !open;
    text.style.display = open ? '' : 'none';
  });
  const copy = button('기록 복사', () => {
    const body = [summary(), '— 스크롤 기록 —', ...log, '— 장면 기록 —', ...stage.inspect().events].join('\n');
    void navigator.clipboard?.writeText(body).then(
      () => (copy.textContent = '복사됨'),
      () => (copy.textContent = '복사 실패'),
    );
  });
  button('지우기', () => (log.length = 0));

  const vv = window.visualViewport;
  let lastH = innerHeight;
  let lastVV = vv?.height ?? 0;
  let touching = false;
  let lastInput = 0;
  const mark = () => (lastInput = performance.now());
  const onResize = () => {
    const h = innerHeight;
    const v = vv?.height ?? 0;
    if (h !== lastH || Math.round(v) !== Math.round(lastVV)) add(`크기 inner ${lastH}→${h} vv ${Math.round(lastVV)}→${Math.round(v)}`);
    lastH = h;
    lastVV = v;
  };
  const stop = new AbortController();
  const { signal } = stop;
  addEventListener('touchstart', () => ((touching = true), mark()), { passive: true, signal });
  addEventListener('touchmove', mark, { passive: true, signal });
  addEventListener('touchend', () => ((touching = false), mark()), { passive: true, signal });
  addEventListener('wheel', mark, { passive: true, signal });
  addEventListener('keydown', mark, { signal });
  addEventListener('resize', onResize, { signal });
  vv?.addEventListener('resize', onResize, { signal });

  let prevY = scrollY;
  let prevDelta = 0;
  let prevDrawn = 0;
  let frame = 0;
  let jumps = 0;
  let reverse = 0;
  let reversing = false;
  const summary = () => {
    const s = stage.inspect();
    const c = s.canvas ? `${Math.round(s.canvas.top)}~${Math.round(s.canvas.bottom)}` : '-';
    return [
      `y ${Math.round(s.scrollY)} 그림 ${Math.round(s.drawnY)} (${s.mode}${s.flat ? ', 고정 장면 없음' : ''})`,
      `inner ${innerHeight} vv ${Math.round(vv?.height ?? 0)} 단위 ${s.unit ? s.unit.toFixed(2) + 'px' : 'svh'}`,
      `장면 ${s.part} 캔버스 ${s.host} ${c}`,
      `실제 ${s.real}`,
      `그림 ${s.drawn}`,
      `튐 ${jumps} 역방향 ${reverse}${touching ? ' · 터치 중' : ''}`,
    ].join('\n');
  };
  const tick = () => {
    const y = scrollY;
    const delta = y - prevY;
    const quiet = performance.now() - lastInput > 1500 && !touching;
    // 입력 없이 한 프레임에 크게 바뀌었거나, 직전 프레임보다 갑자기 커진 변화(관성 스크롤은 서서히 줄어든다)
    const spike = Math.abs(delta) > 60 && Math.abs(delta) > Math.abs(prevDelta) * 3 + 30;
    const flip = !touching && prevDelta && delta && Math.sign(delta) !== Math.sign(prevDelta) && Math.abs(delta) > 25;
    if ((spike && quiet) || flip || (spike && Math.abs(delta) > 200)) {
      jumps += 1;
      add(`튐 ${Math.round(prevY)}→${Math.round(y)} (직전 ${Math.round(prevDelta)}${touching ? ', 터치 중' : ''})`);
    }
    // 페이지는 그대로인데 그림만 반대로 움직임
    const s = stage.inspect();
    const drawnDelta = s.drawnY - prevDrawn;
    const backward = !delta && Math.abs(drawnDelta) > 0.5 && prevDelta !== 0 && Math.sign(drawnDelta) !== Math.sign(prevDelta);
    if (backward && !reversing) {
      reverse += 1;
      add(`그림만 역방향 시작 ${Math.round(prevDrawn)}→ (페이지 ${Math.round(y)})`);
    }
    reversing = backward;
    if (delta) prevDelta = delta;
    prevY = y;
    prevDrawn = s.drawnY;
    if (open) text.textContent = summary();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    stop.abort();
    box.remove();
  };
}
