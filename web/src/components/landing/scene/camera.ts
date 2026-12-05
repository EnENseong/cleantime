import { lookAt, mul, norm, type Vec } from './math';

/** 카메라 자리. t 보는 점, az 도는 각, el 높이각, w·h 화면에 담을 크기(m), deep 바닥 깊이 */
export interface Pose {
  t: Vec;
  az: number;
  el: number;
  w: number;
  h: number;
  deep: number;
}

/** 그림이 들어갈 화면 속 자리(px) */
export interface Slot {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Camera {
  az: number;
  /** 화면 세로 절반에 담기는 크기(m) */
  half: number;
  eye: Vec;
  near: number;
  far: number;
  view: Vec;
  matrix: Vec;
}

const TAN = 0.16; // 좁은 화각 = 도면 같은 원근

export function cameraFor(pose: Pose, slot: Slot, screenW: number, screenH: number): Camera {
  const az = (pose.az * Math.PI) / 180;
  const el = (pose.el * Math.PI) / 180;
  const aspect = slot.width / slot.height;
  const half = Math.max(pose.h / 2, pose.w / 2 / aspect);
  const dist = half / TAN;
  const dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const eye = pose.t.map((v, i) => v + dir[i] * dist);
  const near = Math.max(0.1, dist - 4);
  const far = dist + 5;
  const view = lookAt(eye, pose.t);
  const sx = slot.width / screenW;
  const sy = slot.height / screenH;
  const ox = ((slot.left + slot.width / 2) / screenW) * 2 - 1;
  const oy = 1 - ((slot.top + slot.height / 2) / screenH) * 2;
  const lens = [sx / (TAN * aspect), 0, 0, 0, 0, sy / TAN, 0, 0, -ox, -oy, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0];
  return { az, half, eye, near, far, view, matrix: mul(lens, view) };
}

/** 장면 속 한 점이 화면 어디에 있는지(이름표·속도 계산용) */
export function toScreen(m: Vec, [x, y, z]: Vec, screenW: number, screenH: number): [number, number] {
  const at = (r: number) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12];
  const w = at(3);
  return [((at(0) / w + 1) / 2) * screenW, ((1 - at(1) / w) / 2) * screenH];
}

/** 조명은 카메라를 따라 돈다 = 회전판 위에서 물건을 돌려 보는 느낌 */
export function lightFor(az: number): { dir: Vec; matrix: Vec } {
  const a = az + (az < 0 ? 0.62 : -0.62);
  const dir = norm([Math.sin(a) * 0.75, 0.95, Math.cos(a) * 0.75]);
  const target = [0, 0.7, 0.4];
  const lens = [1 / 2.5, 0, 0, 0, 0, 1 / 2.2, 0, 0, 0, 0, -1 / 4, 0, 0, 0, -1, 1];
  return { dir, matrix: mul(lens, lookAt(dir.map((v, i) => v * 4 + target[i]), target)) };
}
