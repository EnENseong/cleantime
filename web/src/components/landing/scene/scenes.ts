import type { Pose } from './camera';
import { clamp, dot, ease, glide, lerp, lerpVec, span, type Vec } from './math';

const PEDESTAL = 1;
const SHOWER = 3;

/** ‘때’ 하나. k 남은 크기 0–1, look [눈 좌우, 눈 위아래, 눈 크기], squash 움츠린 정도 */
export interface Mote {
  p: Vec;
  r: number;
  k: number;
  tint: Vec;
  drop: boolean;
  far: boolean;
  look?: Vec;
  squash?: number;
}

export type ToolKind = 'cloth' | 'micro' | 'brush' | 'blade';

export interface Scene extends Pose {
  wall: boolean;
  /** 변기·샤워부스까지 욕실 전체 */
  full: boolean;
  wide: number;
  /** 샤워부스만 보기(뒤쪽 물건이 물 자국을 가리지 않게) */
  solo?: boolean;
  spots: readonly Vec[];
  /** 부위별 [노란 칠, 더러움] */
  marks: readonly Vec[];
  motes: readonly Mote[];
  tool?: { kind: ToolKind; p: Vec; yaw?: number; up?: number; k: number };
  /** 지금 닦는 부위와 닦인 범위(방향 3 + 앞면 위치) */
  hero?: number;
  wipe?: Vec;
}

const DUST: Vec = [0.69, 0.63, 0.53];
const SPOTS: readonly Vec[] = [[-1.22, 0, 0.1, 0.25], [0, 0, 0.1, 0.25], [0, 0.862, 0.072, 0.085], [0.76, 0.03, 0.55, 0.26], [0, 1.33, 0.03, 0.15]];
/** 부위별 때 [x, y, z, 크기]. 바닥은 먼지, 물 쓰는 곳은 물방울 */
const MOTES: readonly (readonly Vec[])[] = [
  [[-1.31, 0, 0.09, 0.068], [-1.17, 0, 0.09, 0.05], [-1.08, 0, 0.1, 0.034]],
  [[0.135, 0, 0.085, 0.047], [0.025, 0, 0.1, 0.08], [-0.1, 0, 0.09, 0.054]],
  [[0.066, 0.862, 0.124, 0.019], [-0.035, 0.862, 0.126, 0.024]],
  [[0.785, 1.04, 0.46, 0.036], [0.785, 0.8, 0.62, 0.044], [0.785, 0.5, 0.5, 0.034]],
  [[-0.14, 1.29, 0.08, 0.034], [0.02, 1.33, 0.08, 0.04], [0.16, 1.28, 0.08, 0.028]],
];

const FRONT: Pose = { t: [0, 0.95, 0.2], az: 0, el: 4, w: 1.72, h: 2.3, deep: 0.72 };
const NEAR: Pose = { t: [0, 0.56, 0.17], az: 0, el: 6, w: 1.2, h: 1.42, deep: 0.6 };
export const SIDE: Pose = { t: [0, 0.31, 0.14], az: 71, el: 11, w: 0.86, h: 0.98, deep: 0.5 };
export const BACK: Pose = { t: [-0.02, 0.86, 0.45], az: 153, el: 24, w: 3.75, h: 2.75, deep: 1 };

type Place = Pick<Scene, 'wall' | 'full' | 'wide' | 'solo'> & { deep?: number };
/** 세면대만 있는 방, 욕실 전체 */
export const ROOM_SINK: Place = { wall: true, full: false, wide: 0.8 };
export const ROOM_ALL: Place = { wall: false, full: true, wide: 1.75, deep: 1 };

/** 반복 장면에서 부위별 가까이 보기 */
const CLOSE: readonly (Pose & Place)[] = [
  { ...SIDE, t: [-1.22, 0.2, 0.14], az: -66, el: 14, deep: 1, wall: true, full: true, wide: 1.75 },
  { ...SIDE, ...ROOM_SINK, t: [0, 0.24, 0.14], el: 15 },
  { ...SIDE, ...ROOM_SINK, t: [0, 0.93, 0.13], az: 34, el: 24, w: 0.5, h: 0.46, wide: 0.46 },
  { ...SIDE, t: [0.78, 0.74, 0.56], az: 74, el: 9, w: 1.0, h: 1.25, deep: 1, wall: true, full: true, wide: 1.75, solo: true },
  { ...SIDE, ...ROOM_SINK, t: [0, 1.42, 0.03], az: -20, el: 6, w: 0.86, h: 0.72, wide: 0.46 },
];

interface Tool {
  kind: ToolKind;
  /** from에서 들어와 a→b로 닦고 to로 빠진다 */
  from: Vec;
  a: Vec;
  b: Vec;
  to: Vec;
  dir: Vec;
  /** 도구 중심에서 앞면까지 */
  lead: number;
  /** 먼지가 밀리다 사라지는 거리 */
  soft: number;
  k: number;
  yaw?: number;
  up?: number;
}

const TOOLS: readonly Tool[] = [
  { kind: 'cloth', from: [-1.72, 0.12, 0.45], a: [-1.58, 0, 0.1], b: [-0.9, 0, 0.1], to: [-1.1, 0.14, 0.75], dir: [1, 0, 0], lead: 0.1, k: 0.95, soft: 0.12 },
  { kind: 'cloth', from: [0.75, 0.12, 0.4], a: [0.4, 0, 0.1], b: [-0.32, 0, 0.1], to: [-0.75, 0, 0.1], dir: [-1, 0, 0], lead: 0.1, k: 0.95, soft: 0.12 },
  { kind: 'brush', from: [0.3, 0.98, 0.24], a: [0.15, 0.863, 0.126], b: [-0.12, 0.863, 0.126], to: [0.34, 0.93, 0.2], dir: [-1, 0, 0], lead: 0.026, k: 1, soft: 0.04 },
  { kind: 'blade', from: [0.95, 1.5, 0.56], a: [0.785, 1.36, 0.56], b: [0.785, 0.1, 0.56], to: [1.0, 0.12, 0.75], dir: [0, -1, 0], lead: 0.011, k: 1, yaw: Math.PI / 2, up: Math.PI / 2, soft: 0.1 },
  { kind: 'micro', from: [-0.5, 1.2, 0.25], a: [-0.42, 1.345, 0.068], b: [0.36, 1.345, 0.068], to: [0.5, 1.5, 0.25], dir: [1, 0, 0], lead: 0.132, k: 1.25, up: Math.PI / 2, soft: 0.08 },
];

/** 이름표·체크 표시가 붙는 자리 */
export const TIP_AT: Vec = [0.06, 0.2, 0.09];
export const PIN_AT: readonly Vec[] = [[-1.22, 0.02, 0], [0.03, 0.02, 0], [-0.03, 0.96, 0.07], [0.76, 0.05, 0.12], [-0.22, 1.5, 0.02]];
export const DONE_AT: readonly Vec[] = [[-1.27, 0.1, 0.1], [0.08, 0.1, 0.1], [-0.02, 0.9, 0.12], [0.79, 0.8, 0.56], [0, 1.42, 0.07]];

function mixPose(a: Pose, b: Pose, t: number): Pose {
  const m = (k: 'az' | 'el' | 'w' | 'h' | 'deep') => lerp(a[k], b[k], t);
  return { t: lerpVec(a.t, b.t, t), az: m('az'), el: m('el'), w: m('w'), h: m('h'), deep: m('deep') };
}

/** 발견 장면의 카메라 길 0–1: 다가가기 → 옆으로 돌기 → 먼지로 다가가기 */
export function findPose(t: number): Pose {
  const near = ease(span(t, 0, 0.42));
  const turn = ease(span(t, 0.3, 0.94));
  const close = ease(span(t, 0.5, 1));
  const pose = mixPose(mixPose(FRONT, NEAR, near), { ...SIDE, az: 0, el: 6 }, close);
  return { ...pose, az: 71 * turn, el: lerp(lerp(4, 6, near), 11, turn) };
}

/** 욕실 전체로 물러나기 0–1: 뒤로 빠진 다음 뒤편으로 돈다. 도는 동안에도 방이 화면에 꽉 차게 폭을 맞춘다 */
export function outPose(o: number): Pose {
  const az = lerp(71, 153, ease(span(o, 0.5, 1)));
  const thin = (Math.sin((az * Math.PI) / 180) - 0.454) / 0.546; // 좁은 옆면을 볼수록 1
  const wide = { ...BACK, deep: 0.5, az, t: [BACK.t[0], BACK.t[1] - 0.16 * thin, BACK.t[2]], w: lerp(3.75, 1.95, thin), h: lerp(2.75, 3.6, thin) };
  // 크기는 비율로 바꿔야 물러나는 속도가 일정하게 느껴진다
  const k = ease(span(o, 0, 0.72));
  const scale = (a: number, b: number) => a * (b / a) ** k;
  const h = scale(SIDE.h, wide.h);
  return { ...mixPose({ ...SIDE, az }, wide, (h - SIDE.h) / (wide.h - SIDE.h)), az, w: scale(SIDE.w, wide.w), h };
}

const motesOf = (area: number): Mote[] =>
  MOTES[area].map((m) => ({ p: m.slice(0, 3), r: m[3], k: 1, tint: DUST, drop: area > 1, far: area !== PEDESTAL }));

/** 발견 장면에서는 기둥 뒤만 더럽다(앞은 닦았으니까). 욕실 전체가 보이면 나머지 때도 나타난다 */
export function openScene(pose: Pose, place: Place, picked: readonly number[]): Scene {
  return {
    ...pose,
    ...place,
    deep: place.deep ?? pose.deep,
    spots: SPOTS,
    motes: MOTES.flatMap((_, a) => motesOf(a)),
    marks: picked.map((m, a) => [!place.full && (a === 0 || a === SHOWER) ? 0 : m, a === PEDESTAL || place.full ? 1 : 0]),
  };
}

interface Stroke {
  /** 도구 자리 */
  at: Vec;
  /** 도구 앞면이 닦는 방향으로 나아간 위치 */
  front: number;
  come: number;
  go: number;
  scale: number;
}

function strokeAt(tool: Tool, wipe: number): Stroke {
  const come = ease(span(wipe, 0, 0.24));
  const go = glide(span(wipe, 0.24, 0.8), 0.12);
  const leave = ease(span(wipe, 0.8, 1));
  const wiping = lerpVec(tool.a, tool.b, go);
  const at = leave ? lerpVec(tool.b, tool.to, leave) : go ? wiping : lerpVec(tool.from, tool.a, come);
  return { at, front: dot(wiping, tool.dir) + tool.lead, come, go, scale: tool.k * Math.min(1, come * 4) * (1 - ease(span(wipe, 0.9, 1))) };
}

/** 도구 앞면에 밀리며 사라지는 때. 다가오면 도구를 보고, 닿기 직전에 움츠린다 */
export function pushMote(m: Mote, tool: Tool, { at, front, come }: Stroke, az: number): Mote {
  const mid = dot(m.p, tool.dir) + (tool.dir[1] ? 0.8 * m.r * tool.dir[1] : 0);
  const radius = m.r * (m.drop ? 1.25 : 1.22);
  const touch = front - (mid - radius); // 앞면이 때에 닿은 뒤 나아간 거리
  const k = 1 - ease(span(touch, 0, tool.soft + m.r));
  const push = Math.max(0, front + radius * k - mid);
  const toTool = at.map((v, i) => v - m.p[i]);
  const right = toTool[0] * Math.cos(az) - toTool[2] * Math.sin(az);
  const near = span(-touch, 0.3, 0.02) * come;
  return {
    ...m,
    k,
    p: m.p.map((v, i) => v + tool.dir[i] * push),
    squash: 0.16 * near,
    look: [0.085 * clamp(Math.abs(right) / 0.12) * Math.sign(right) * come, (toTool[1] > 0.08 ? 0.05 : 0) * come, 1 + 0.1 * near],
  };
}

/** 지난 날만큼 하나씩 다시 생기는 때 */
function regrow(m: Mote, i: number, count: number, day: number): Mote {
  const start = 1 + (8 * i) / Math.max(1, count - 1);
  return { ...m, k: ease(span(day, start, start + 5)) };
}

/**
 * 반복 장면. wipe 0–1 닦기, day 지난 날(0–14).
 * 도구 앞면 위치 하나로 때·얼룩을 모두 정하므로 어느 순간에 멈춰도 도구가 때를 뚫지 않는다.
 */
export function againScene(hero: number, wipe: number, day: number): Scene {
  const close = CLOSE[hero];
  const tool = TOOLS[hero];
  const stroke = strokeAt(tool, wipe);
  const motes = motesOf(hero).map((m) => ({ ...m, far: false })); // 가까이 보는 장면에서는 그 부위의 때가 주인공
  const dirt = wipe < 1 ? 1 : (day / 14) ** 1.4;
  return {
    ...close,
    spots: SPOTS,
    hero,
    motes: motes.map((m, i) => (day > 0 ? regrow(m, i, motes.length, day) : pushMote(m, tool, stroke, (close.az * Math.PI) / 180))),
    marks: SPOTS.map((_, a) => (a === hero ? [ease(span(day, 12.6, 14)), dirt] : [0, 0])),
    ...(wipe > 0 && wipe < 1 && { tool: { kind: tool.kind, p: stroke.at, yaw: tool.yaw, up: tool.up, k: stroke.scale } }),
    ...(wipe < 1 && { wipe: [...tool.dir, stroke.go ? stroke.front : -9] }),
  };
}

/** 도구 앞면과 때 사이 간격(m). 0보다 작으면 도구가 때를 뚫은 것 */
export function contactGaps(hero: number, wipe: number): number[] {
  const tool = TOOLS[hero];
  const stroke = strokeAt(tool, wipe);
  if (!stroke.go || wipe >= 0.8) return [];
  return motesOf(hero)
    .map((m) => pushMote(m, tool, stroke, 0))
    .filter((m) => m.k > 0.12)
    .map((m) => dot(m.p, tool.dir) + (tool.dir[1] ? 0.8 * m.r * tool.dir[1] : 0) - m.r * (m.drop ? 1.25 : 1.22) * m.k - stroke.front);
}
