/** 장면 계산에 쓰는 작은 벡터·행렬 함수(열 우선 4×4). 모두 새 값을 돌려준다 */
export type Vec = readonly number[];

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** t가 a–b 구간에서 얼마나 왔는지 0–1 */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpVec = (a: Vec, b: Vec, t: number): number[] => a.map((v, i) => lerp(v, b[i], t));

/** 처음과 끝만 살짝 늦추고 가운데는 일정한 속도로(휠 한 칸에 확 돌지 않게) */
export function glide(x: number, k = 0.22): number {
  const m = 1 / (1 - k);
  if (x < k) return (m * x * x) / (2 * k);
  return x > 1 - k ? 1 - (m * (1 - x) ** 2) / (2 * k) : m * (x - k / 2);
}

export const sub = (a: Vec, b: Vec): number[] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): number[] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function norm(a: Vec): number[] {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
}

export const IDENTITY: Vec = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export const mul = (a: Vec, b: Vec): number[] =>
  Array.from({ length: 16 }, (_, i) => {
    const col = ((i / 4) | 0) * 4;
    const row = i % 4;
    return a[row] * b[col] + a[row + 4] * b[col + 1] + a[row + 8] * b[col + 2] + a[row + 12] * b[col + 3];
  });

export function lookAt(eye: Vec, target: Vec): number[] {
  const f = norm(sub(eye, target));
  const r = norm(cross([0, 1, 0], f));
  const u = cross(f, r);
  return [r[0], u[0], f[0], 0, r[1], u[1], f[1], 0, r[2], u[2], f[2], 0, -dot(r, eye), -dot(u, eye), -dot(f, eye), 1];
}
