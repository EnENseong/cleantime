import { SCENE_AREAS } from './areas';
import type { Slot } from './camera';
import { ease, glide, lerp, lerpVec, span } from './math';
import type { DrawOptions, Renderer } from './renderer';
import { BACK, DONE_AT, PIN_AT, ROOM_ALL, ROOM_SINK, SIDE, TIP_AT, againScene, findPose, openScene, outPose, type Scene } from './scenes';
import { STILL, buildTrack, evenPace, follow, progressAt, samePlace, settle, type Follower, type Progress, type Track } from './timeline';

/** 고정 장면을 쓸 수 있는 화면(landing.module.css의 같은 조건과 맞춘다) */
const PINNABLE = '(scripting: enabled) and (prefers-reduced-motion: no-preference) and (min-height: 500px)';
const MOBILE = 820;
const IDLE_MS = 140;
const MARK_MS = 180;

type Box = Slot & { bottom: number };
type Part = 'find' | 'pick' | 'tools' | 'again' | 'places';

interface Metrics extends Track {
  /** 고정 장면 속 그림 자리와 선택 장면 속 그림 자리(화면 기준 px) */
  slotFind: Slot;
  slotPick: Slot;
  paceFind: (x: number) => number;
  paceOut: (x: number) => number;
  /** 크기가 바뀌었을 때 같은 장면을 찾는 기준 위치 */
  marks: readonly number[];
}

export interface Stage {
  /** 고른 부위(팩 순서)와 마지막 장면에서 닦을 부위 */
  select(ids: readonly string[], heroId: string): void;
  destroy(): void;
}

/**
 * 스크롤과 욕실 그림을 잇는다. 매 프레임 React를 거치지 않고 필요한 요소만 직접 바꾼다.
 * 할 일이 없으면(스크롤·칠 멈춤) 프레임을 요청하지 않는다.
 */
export function createStage(root: HTMLElement): Stage {
  return new LandingStage(root);
}

class LandingStage implements Stage {
  private readonly part: Record<Part, HTMLElement>;
  private readonly slot: Record<'find' | 'pick' | 'again', HTMLElement>;
  private readonly stageFind: HTMLElement;
  private readonly stageAgain: HTMLElement;
  private readonly pins: HTMLElement[];
  private readonly days: HTMLElement[];
  private readonly stop = new AbortController();
  private readonly resized = new ResizeObserver(() => this.measure());
  private readonly pinnable = matchMedia(PINNABLE);
  private renderer: Renderer | null = null;
  private graphics: 'loading' | 'ready' | 'none' = 'loading';
  private lost = 0;
  private metrics: Metrics | null = null;
  private layoutKey = '';
  private width = 0;
  private tipWidth = 160;
  private flat = false;
  private head = 48;
  private picked: number[] = SCENE_AREAS.map(() => 0);
  private wanted: number[] = this.picked;
  private hero = 1;
  private at: Follower = { pos: 0, vel: 0 };
  private seenY = scrollY;
  private heading = 1;
  private lastInput = 0;
  /** 막 들어왔을 때(뒤로 가기·새로 고침의 위치 복원)는 지나온 장면을 되감지 않고 바로 그린다 */
  private snapUntil = performance.now() + 500;
  private frame = 0;
  private prev = 0;
  private late = 0;
  private quality = 1;
  private dayText = '';

  constructor(private readonly root: HTMLElement) {
    const part = (name: string) => this.find(`[data-part="${name}"]`);
    const slot = (name: string) => this.find(`[data-slot="${name}"]`);
    this.part = { find: part('find'), pick: part('pick'), tools: part('tools'), again: part('again'), places: part('places') };
    this.slot = { find: slot('find'), pick: slot('pick'), again: slot('again') };
    this.stageFind = this.find('[data-stage]', this.part.find);
    this.stageAgain = this.find('[data-stage]', this.part.again);
    this.pins = [...root.querySelectorAll<HTMLElement>('[data-pin]')];
    this.days = [...root.querySelectorAll<HTMLElement>('[data-day]')];
    const { signal } = this.stop;
    addEventListener('scroll', this.wake, { passive: true, signal });
    addEventListener('resize', () => this.measure(), { signal });
    this.pinnable.addEventListener('change', () => this.measure(), { signal });
    this.measure();
    [root, this.header(), this.stageFind.firstElementChild, this.stageAgain.firstElementChild].forEach((e) => e && this.resized.observe(e));
    void this.loadGraphics();
  }

  select(ids: readonly string[], heroId: string) {
    const index = (SCENE_AREAS as readonly string[]).indexOf(heroId);
    this.wanted = SCENE_AREAS.map((id) => (ids.includes(id) ? 1 : 0));
    this.hero = index < 0 ? 1 : index;
    this.wake();
  }

  destroy() {
    this.stop.abort();
    this.resized.disconnect();
    cancelAnimationFrame(this.frame);
    this.releaseGraphics();
    delete this.root.dataset.graphics;
  }

  private find(query: string, within: HTMLElement = this.root): HTMLElement {
    const el = within.querySelector<HTMLElement>(query);
    if (!el) throw new Error(`랜딩 요소 없음: ${query}`);
    return el;
  }

  private header = () => document.querySelector<HTMLElement>('[data-app-header]');

  /* ── 그래픽 준비 ── */

  private async loadGraphics() {
    const canvas = document.createElement('canvas');
    this.find('[data-room]').replaceChildren(canvas);
    let renderer: Renderer | null = null;
    try {
      const { createRenderer } = await import('./renderer');
      renderer = this.stop.signal.aborted ? null : await createRenderer(canvas);
    } catch {
      renderer = null; // 코드를 받지 못해도 정지 그림으로 선택·이동은 그대로 된다
    }
    if (this.stop.signal.aborted) return renderer?.destroy();
    this.renderer = renderer;
    this.graphics = renderer ? 'ready' : 'none';
    if (renderer) canvas.addEventListener('webglcontextlost', this.onLost, { signal: this.stop.signal });
    this.warmUp();
    this.measure();
    this.root.dataset.graphics = this.graphics;
  }

  /** 욕실 전체 그림을 한 번 미리 그려, 스크롤 중 처음 나타날 때 멈칫하지 않게 한다 */
  private warmUp() {
    this.renderer?.resize(this.quality);
    this.renderer?.draw(openScene(BACK, ROOM_ALL, this.picked), { left: 0, top: 0, width: 200, height: 150 });
    this.renderer?.clear();
  }

  /** 그래픽 장치가 초기화되면 두 번까지 다시 만들고, 그래도 안 되면 정지 그림으로 */
  private onLost = () => {
    this.lost += 1;
    this.releaseGraphics();
    this.graphics = this.lost > 2 ? 'none' : 'loading';
    this.root.dataset.graphics = this.graphics;
    if (this.graphics === 'loading') void this.loadGraphics();
    else this.measure();
  };

  private releaseGraphics() {
    this.renderer?.destroy();
    this.renderer = null;
    this.find('[data-room]').replaceChildren();
  }

  /* ── 크기 재기 ── */

  private measure() {
    const key = () => [innerWidth, this.root.offsetHeight, this.stageFind.offsetHeight, this.header()?.offsetHeight, this.pinnable.matches, this.graphics].join();
    if (key() === this.layoutKey) return this.wake(); // 모바일 주소창처럼 그림 자리가 그대로면 다시 재지 않는다
    const before = this.metrics;
    const wasFlat = this.flat;
    const turned = this.width !== innerWidth;
    this.width = innerWidth;
    this.head = this.header()?.offsetHeight ?? 0;
    this.root.style.setProperty('--head', `${this.head}px`);
    this.flat = this.needsFlat();
    this.root.toggleAttribute('data-flat', this.flat);
    this.renderer?.resize(this.quality);
    this.tipWidth = this.find('[data-tip]').offsetWidth;
    this.metrics = this.readMetrics();
    this.layoutKey = key();
    if (before && (wasFlat !== this.flat || turned)) this.keepPlace(before.marks);
    if (!before || this.flat) this.at = { pos: this.goal(true), vel: 0 };
    this.draw();
    this.wake();
  }

  /** 글이 한 화면에 다 들어오지 않거나(확대·눕힌 휴대폰) 그림을 못 쓰면 고정 장면을 쓰지 않는다 */
  private needsFlat(): boolean {
    this.root.removeAttribute('data-flat');
    if (!this.pinnable.matches || this.graphics === 'none') return true;
    return [this.stageFind, this.stageAgain].some((s) => {
      const text = s.firstElementChild as HTMLElement;
      return text.offsetHeight > s.clientHeight || this.find('[data-slot]', s).clientHeight < 170;
    });
  }

  private readMetrics(): Metrics {
    const top = (e: HTMLElement) => e.getBoundingClientRect().top + scrollY - this.head;
    const place = (slot: HTMLElement, base: HTMLElement): Slot => {
      const a = slot.getBoundingClientRect();
      return { left: a.left, top: a.top - base.getBoundingClientRect().top + this.head, width: a.width, height: a.height };
    };
    const track = buildTrack({
      stage: this.stageFind.offsetHeight,
      findHeight: this.part.find.offsetHeight,
      pickTop: top(this.part.pick),
      againTop: top(this.part.again),
      againRun: this.part.again.offsetHeight - this.stageAgain.offsetHeight,
    });
    const slotFind = place(this.slot.find, this.stageFind);
    const pace = (path: typeof findPose) => (this.flat ? (x: number) => x : evenPace(path, slotFind, innerWidth, innerHeight));
    const { turn, pickEnter, pick, again, againRun } = track;
    return {
      ...track,
      slotFind,
      slotPick: place(this.slot.pick, this.part.pick),
      paceFind: pace(findPose),
      paceOut: pace(outPose),
      marks: this.flat
        ? [0, pick * 0.7, pick * 0.85, pick, top(this.part.tools), again, again + againRun * 0.9, top(this.part.places)]
        : [0, turn, pickEnter, pick, top(this.part.tools), again, again + againRun, top(this.part.places)],
    };
  }

  private keepPlace(before: readonly number[]) {
    if (!this.metrics || this.seenY < 1 || performance.now() < this.snapUntil) return;
    scrollTo(0, samePlace(this.seenY, before, this.metrics.marks));
    this.seenY = scrollY;
    this.at = { pos: this.goal(true), vel: 0 };
  }

  /* ── 따라가기 ── */

  private goal(idle: boolean): number {
    return this.flat || !this.metrics ? scrollY : settle(scrollY, this.metrics.holds, this.heading, idle);
  }

  /** 다 따라갔으면 false */
  private chase(now: number, dt: number): boolean {
    const moved = scrollY - this.seenY;
    if (moved) {
      this.heading = Math.sign(moved);
      this.lastInput = now;
    }
    this.seenY = scrollY;
    const idle = now - this.lastInput > IDLE_MS;
    // 바로가기·Home·End처럼 멀리 건너뛰면 지나온 장면을 되감지 않는다
    const jump = this.flat || Math.abs(moved) > innerHeight * 1.2 || now < this.snapUntil;
    const goal = this.goal(idle || jump);
    this.at = jump ? { pos: goal, vel: 0 } : follow(this.at, goal, dt, this.maxLag());
    return !idle || this.at.pos !== goal || this.at.vel !== 0;
  }

  /** 좁은 화면은 제목이 올라오기 전에 욕실 구도가 끝나도록 더 바짝 따라간다 */
  private maxLag(): number {
    const lag = innerHeight * 0.55;
    const m = this.metrics;
    return innerWidth <= MOBILE && m ? Math.min(lag, m.free - m.pickEnter) : lag;
  }

  /** 노란 칠이 퍼지는 동안만 true */
  private spread(dt: number): boolean {
    if (this.picked.every((v, i) => v === this.wanted[i])) return false;
    const step = this.pinnable.matches ? dt / MARK_MS : 1;
    this.picked = this.picked.map((v, i) => (Math.abs(this.wanted[i] - v) <= step ? this.wanted[i] : v + Math.sign(this.wanted[i] - v) * step));
    return true;
  }

  private wake = () => {
    if (!this.frame && !this.stop.signal.aborted) this.frame = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    const dt = this.prev ? Math.min(now - this.prev, 50) : 12;
    if (this.prev) this.watchSpeed(dt);
    this.prev = now;
    const moving = this.chase(now, dt);
    const painting = this.spread(dt);
    this.draw();
    this.frame = moving || painting ? requestAnimationFrame(this.tick) : 0;
    if (!this.frame) this.prev = 0;
  };

  /** 느린 기기: 프레임이 계속 늦으면 그림 해상도만 낮춘다 */
  private watchSpeed(dt: number) {
    this.late = dt > 30 ? this.late + 1 : Math.max(0, this.late - 1);
    if (this.late <= 20 || this.quality <= 0.6) return;
    this.quality -= 0.2;
    this.late = 0;
    this.renderer?.resize(this.quality);
  }

  /* ── 그리기: 그림은 따라가는 위치, 글과 버튼은 실제 스크롤 위치 ── */

  private draw() {
    if (!this.metrics) return;
    const p = this.flat ? STILL : progressAt(this.at.pos, this.metrics);
    const { slot } = this;
    const at = { find: slot.find.getBoundingClientRect(), pick: slot.pick.getBoundingClientRect(), again: slot.again.getBoundingClientRect() };
    if (this.renderer) {
      const used = [this.flat ? this.drawStill(at) : this.drawOpening(p, at), this.drawAgain(p, at.again)];
      if (!used.some(Boolean)) this.renderer.clear();
    }
    this.writeOpening(p);
    this.writeAgain(p);
  }

  private seen = (b: { top: number; bottom: number }) => b.bottom > this.head && b.top < innerHeight;
  private painted = false;

  private paint(scene: Scene, slot: Slot, options: DrawOptions = {}) {
    this.renderer?.draw(scene, slot, { first: !this.painted, ...options });
    this.painted = true;
  }

  /** 고정 장면 없이: 완성된 두 그림을 각자 자리에 */
  private drawStill(at: Record<'find' | 'pick', Box>): boolean {
    this.painted = false;
    if (this.seen(at.find)) {
      this.paint(openScene(SIDE, ROOM_SINK, this.picked), at.find, { clip: innerWidth > MOBILE ? this.part.find.getBoundingClientRect() : at.find });
      this.placeTip(at.find, 1);
    }
    if (this.seen(at.pick)) {
      this.paint(openScene(BACK, ROOM_ALL, this.picked), at.pick);
      this.placePins(at.pick, true);
    }
    return this.painted;
  }

  /** 발견 → 욕실 전체 → 선택 장면 자리로 */
  private drawOpening(p: Progress, at: Record<'find' | 'pick', Box>): boolean {
    const m = this.metrics!;
    const slot = this.openingSlot(p.slide, at.pick);
    const visible = this.seen({ top: slot.top, bottom: slot.top + slot.height });
    this.painted = false;
    if (visible) {
      const out = m.paceOut(p.outCamera);
      const pose = p.out > 0 ? outPose(out) : findPose(m.paceFind(p.camera));
      // 바닥과 벽이 먼저 넓어지고, 그다음 벽이 비치며 나머지 물건이 나타난다
      const all = ease(span(out, 0.42, 0.64));
      const grow = glide(span(out, 0.04, 0.36));
      const clip = this.openingClip();
      const sink = { ...ROOM_SINK, wide: lerp(0.8, 1.75, grow), deep: lerp(pose.deep, 1, grow) };
      if (all < 1) this.paint(openScene(pose, sink, this.picked), slot, { mix: 1 - all, clip });
      if (all > 0) this.paint(openScene(pose, ROOM_ALL, this.picked), slot, { mix: all, clip });
    }
    this.placeTip(at.find, visible ? span(p.camera, 0.9, 0.99) * (1 - span(p.out, 0.1, 0.2)) : 0);
    this.placePins(at.pick, visible && p.slide > 0.985);
    return this.painted;
  }

  /** 좁은 화면: 위 글과 아래 제목 사이에서만 그린다 */
  private openingClip() {
    if (innerWidth > MOBILE) return null;
    return { top: this.stageFind.firstElementChild!.getBoundingClientRect().bottom, bottom: this.find('[data-pick-title]').getBoundingClientRect().top - 2 };
  }

  private openingSlot(slide: number, pick: Box): Slot {
    const { slotFind: a, slotPick: b, pick: pickY, pickEnter } = this.metrics!;
    const [left, top, width, height] = lerpVec([a.left, a.top, a.width, a.height], [b.left, b.top, b.width, b.height], slide);
    // 선택 장면에 도착한 뒤에는 그림이 글과 똑같이 움직인다
    const y = top - Math.max(0, scrollY - pickY);
    if (innerWidth > MOBILE || scrollY <= pickEnter) return { left, top: y, width, height };
    // 그림이 글보다 늦게 따라와도 위아래 글과 겹치지 않게 사이에 가둔다
    const half = b.height / 2;
    const textEnd = this.stageFind.firstElementChild!.getBoundingClientRect().bottom;
    return { left, top: Math.min(pick.bottom - half, Math.max(y + height / 2, textEnd + half)) - height / 2, width, height };
  }

  private drawAgain(p: Progress, at: Box): boolean {
    if (!this.seen(at)) return false;
    const clip = this.flat && innerWidth > MOBILE ? this.part.again.getBoundingClientRect() : at;
    this.paint(againScene(this.hero, p.wipe, p.day), at, { clip });
    const done = this.find('[data-done]');
    const k = this.flat ? 0 : span(p.again, 0.3, 0.36) * (1 - span(p.again, 0.465, 0.49));
    const [x, y] = this.renderer!.project(DONE_AT[this.hero]);
    done.style.visibility = k ? 'visible' : 'hidden';
    done.style.setProperty('--k', ease(k).toFixed(3));
    done.style.transform = `translate(${(x - at.left).toFixed(1)}px,${(y - at.top).toFixed(1)}px)`;
    return true;
  }

  private placeTip(at: Box, k: number) {
    const tip = this.find('[data-tip]');
    tip.style.visibility = k ? 'visible' : 'hidden';
    if (!k || !this.renderer) return;
    const [x, y] = this.renderer.project(TIP_AT);
    // 좁은 화면에서는 글만 왼쪽으로 당기고 지시선은 제자리에 둔다
    const dx = Math.min(0, innerWidth - 10 - x - this.tipWidth);
    tip.style.setProperty('--dx', `${dx}px`);
    tip.style.transform = `translate(${(x - at.left + dx).toFixed(1)}px,${(y - at.top - 70).toFixed(1)}px)`;
    tip.style.clipPath = `inset(0 ${(100 - 100 * k).toFixed(1)}% -40px -4px)`;
  }

  private placePins(at: Box, on: boolean) {
    this.pins.forEach((pin, i) => {
      pin.style.visibility = on ? 'visible' : 'hidden';
      if (!on || !this.renderer) return;
      const [x, y] = this.renderer.project(PIN_AT[i]);
      pin.style.transform = `translate(${(x - at.left).toFixed(1)}px,${(y - at.top).toFixed(1)}px)`;
    });
  }

  private writeOpening(p: Progress) {
    this.part.find.style.setProperty('--mark', this.flat ? '1' : span(p.find, 0, 0.15).toFixed(4));
    this.find('[data-cue]').style.visibility = p.find > 0.04 ? 'hidden' : '';
    this.find('[data-leads]').dataset.leads = this.flat ? '0' : p.out > 0.3 ? '2' : p.camera > 0.8 ? '1' : '0';
  }

  private writeAgain({ again, wipe, day }: Progress) {
    this.find('[data-swap]').style.setProperty('--k', ease(span(again, 0.77, 0.86)).toFixed(3));
    this.days.forEach((e, i) => e.style.setProperty('--f', span(day, i, i + 1).toFixed(3)));
    const n = Math.floor(day + 1e-6);
    const text = `${n}|${wipe >= 1}`;
    if (text === this.dayText) return;
    this.dayText = text;
    this.part.again.dataset.due = String(n === 14);
    this.find('[data-date]').textContent = `12월 ${3 + n}일`;
    this.find('[data-state]').textContent = n === 14 ? '다시, 청소할 때예요' : n ? `${n}일 지났어요 · ${14 - n}일 남았어요` : wipe >= 1 ? '깨끗해졌어요' : '오늘 닦아요';
  }
}
