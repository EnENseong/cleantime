import { cameraFor, toScreen, type Pose, type Slot } from './camera';
import { clamp, glide, span } from './math';

/**
 * 스크롤 위치 → 장면 계산(순수 함수). 같은 위치는 늘 같은 장면이다.
 * 페이지 스크롤은 건드리지 않고, 그림이 따라갈 위치만 정한다.
 */

/** 움직이는 구간의 비율. 나머지는 완성된 구도에 머문다 */
const FIND_MOVE = 0.78;
const OUT_MOVE = 0.86;

/** 완성 구도 [시작, 끝]과 그 앞·뒤에서 끌어오는 거리 */
export interface Hold {
  from: number;
  to: number;
  before: number;
  after: number;
}

/** 문서 안 위치(px). 고정 장면이 시작하는 스크롤 위치 기준 */
export interface Track {
  /** 먼지 발견이 끝나는 곳 / 욕실 전체로 물러나는 거리 */
  turn: number;
  out: number;
  /** 첫 고정 장면이 풀리는 곳 */
  free: number;
  /** 선택 장면이 화면 아래에 닿는 곳 / 화면 위에 닿는 곳 */
  pickEnter: number;
  pick: number;
  again: number;
  againRun: number;
  holds: readonly Hold[];
}

export interface TrackInput {
  stage: number;
  findHeight: number;
  pickTop: number;
  againTop: number;
  againRun: number;
}

export function buildTrack({ stage, findHeight, pickTop, againTop, againRun }: TrackInput): Track {
  const pickEnter = pickTop - stage;
  const turn = pickEnter * 0.69;
  const out = pickEnter - turn;
  const run = Math.max(1, againRun);
  return {
    turn,
    out,
    free: findHeight - stage,
    pickEnter,
    pick: pickTop,
    again: againTop,
    againRun: run,
    holds: [
      { from: turn * FIND_MOVE, to: turn, before: stage * 0.3, after: out * 0.22 },
      { from: turn + out * OUT_MOVE, to: pickEnter, before: out * 0.35, after: 0 },
      { from: againTop + run * 0.36, to: againTop + run * 0.465, before: stage * 0.22, after: 0 },
      { from: againTop + run * 0.86, to: againTop + run, before: stage * 0.22, after: 0 },
    ],
  };
}

export interface Progress {
  /** 첫 장면 전체, 그 안의 카메라 이동(1 넘으면 머무는 중) */
  find: number;
  camera: number;
  /** 욕실 전체로 물러나기, 그 안의 카메라 이동 */
  out: number;
  outCamera: number;
  /** 첫 자리에서 선택 장면 자리로 옮겨 가기 */
  slide: number;
  again: number;
  wipe: number;
  day: number;
}

/** 고정 장면을 쓰지 않을 때(모션 감소·낮은 화면)의 완성 상태 */
export const STILL: Progress = { find: 1, camera: 1, out: 0, outCamera: 0, slide: 0, again: 1, wipe: 1, day: 14 };

export function progressAt(y: number, t: Track): Progress {
  const find = clamp(y / t.turn);
  const out = clamp((y - t.turn) / t.out);
  const again = clamp((y - t.again) / t.againRun);
  return {
    find,
    camera: find / FIND_MOVE,
    out,
    outCamera: out / OUT_MOVE,
    slide: clamp((y - t.free) / (t.pick - t.free)),
    again,
    wipe: span(again, 0.02, 0.33),
    day: span(again, 0.47, 0.76) * 14,
  };
}

/**
 * 정착: 중요한 장면 가까이에서 멈추면 그림이 완성된 구도까지 마저 간다.
 * 움직이는 동안은 진행 방향과 반대로 당기지 않고, 같은 위치에서 멈추면 늘 같은 장면이 된다.
 */
export function settle(y: number, holds: readonly Hold[], heading: number, idle: boolean): number {
  const pull = (d: number, range: number) => range * (Math.max(0, d / range - 0.55) / 0.45) ** 1.5;
  for (const { from, to, before, after } of holds) {
    const ahead = y < from && y > from - before;
    const behind = y > to && y < to + after;
    if (!ahead && !behind) continue;
    const goal = ahead ? from - pull(from - y, before) : to + pull(y - to, after);
    if (idle) return goal;
    return heading > 0 ? Math.max(goal, y) : Math.min(goal, y);
  }
  return y;
}

export interface Follower {
  pos: number;
  vel: number;
}

/** 스크롤 보간 ‘중’ */
const FOLLOW_MS = 140;

/**
 * 임계 감쇠 스프링 한 걸음. 휠 한 칸에 100px씩 건너뛰어도 속도가 이어진다.
 * 시간 기준 식이라 60Hz와 120Hz의 느낌이 같다. maxLag보다 뒤처지지 않는다.
 */
export function follow({ pos, vel }: Follower, goal: number, dt: number, maxLag: number): Follower {
  const v = vel * (goal - pos) < 0 ? vel * Math.exp(-dt / 45) : vel; // 방향을 바꾸면 남은 속도를 빨리 버린다
  const w = 2 / FOLLOW_MS;
  const y = pos - goal;
  const c = v + w * y;
  const decay = Math.exp(-w * dt);
  const next = goal + (y + c * dt) * decay;
  const nextVel = (v - w * c * dt) * decay;
  if (Math.abs(next - goal) < 0.3 && Math.abs(nextVel) < 0.01) return { pos: goal, vel: 0 };
  const lag = Math.min(maxLag, Math.max(-maxLag, next - goal));
  return { pos: goal + lag, vel: nextVel };
}

/** 길을 따라 화면이 실제로 움직이는 거리를 재서, 스크롤마다 비슷한 만큼 움직이도록 시간을 다시 나눈다 */
export function evenPace(path: (t: number) => Pose, slot: Slot, screenW: number, screenH: number): (x: number) => number {
  const steps = 80;
  const probes = [[0.3, 0.85, 0.3], [0.06, 0.1, 0.1], [0, 0, 0.42], [-0.3, 0.85, 0.3]];
  const at = (t: number) => {
    const { matrix } = cameraFor(path(t), slot, screenW, screenH);
    return probes.map((p) => toScreen(matrix, p, screenW, screenH));
  };
  const inside = ([x, y]: readonly number[]) => x > slot.left - 60 && x < slot.left + slot.width + 60 && y > slot.top - 60 && y < slot.top + slot.height + 60;
  const frames = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  const total = [0];
  for (let i = 1; i <= steps; i++) {
    const moved = frames[i].map((p, j) => (inside(p) || inside(frames[i - 1][j]) ? Math.hypot(p[0] - frames[i - 1][j][0], p[1] - frames[i - 1][j][1]) : 0));
    total.push(total[i - 1] + 1 + Math.max(0, ...moved));
  }
  return (x) => {
    const want = glide(clamp(x), 0.14) * total[steps];
    const i = Math.max(1, total.findIndex((v, n) => n > 0 && v >= want));
    return (i - 1 + (want - total[i - 1]) / (total[i] - total[i - 1])) / steps;
  };
}

/** 화면 크기가 바뀌어도 보던 장면에 그대로 있게: 같은 구간의 같은 비율 위치 */
export function samePlace(y: number, before: readonly number[], after: readonly number[]): number {
  const i = before.findLastIndex((v) => v <= y);
  if (i < 0 || i >= before.length - 1) return i < 0 ? y : after[i] + (y - before[i]);
  const ratio = (y - before[i]) / Math.max(1, before[i + 1] - before[i]);
  return after[i] + ratio * (after[i + 1] - after[i]);
}
