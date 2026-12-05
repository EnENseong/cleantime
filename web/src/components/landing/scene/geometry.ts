import { cross, dot, norm, sub, type Vec } from './math';

/** 삼각형 꼭짓점을 이어 붙인 목록(3개 = 삼각형 하나) */
export type Tris = number[][];

/** 초타원 고리: n이 클수록 네모에 가깝다 */
export const ring = (cx: number, y: number, cz: number, a: number, b: number, n = 2, count = 40): Tris =>
  Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const p = 2 / n;
    return [cx + a * Math.sign(c) * Math.abs(c) ** p, y, cz + b * Math.sign(s) * Math.abs(s) ** p];
  });

const center = (r: Tris) => r.reduce((m, p) => m.map((v, k) => v + p[k] / r.length), [0, 0, 0]);

/** 고리들을 이어 겉면을 만들고 양 끝을 막는다 */
export function loft(rings: Tris[]): Tris {
  const out: Tris = [];
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]];
      out.push(a, b, c, a, c, d);
    }
  const first = rings[0];
  const last = rings[rings.length - 1];
  const ca = center(first);
  const cb = center(last);
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    out.push(ca, first[k], first[j], cb, last[j], last[k]);
  }
  return out;
}

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** 고리 사이를 부드럽게 채워 도자기 곡면을 만든다 */
export function smooth(rings: Tris[], k = 5): Tris[] {
  const between = rings.slice(0, -1).flatMap((b, i) => {
    const a = rings[Math.max(0, i - 1)];
    const c = rings[i + 1];
    const d = rings[Math.min(rings.length - 1, i + 2)];
    return Array.from({ length: k }, (_, n) => b.map((p, j) => p.map((v, m) => catmull(a[j][m], v, c[j][m], d[j][m], n / k))));
  });
  return [...between, rings[rings.length - 1]];
}

function roundRect(x: number, y: number, z: number, w: number, d: number, r: number, n = 5): Tris {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  return corners.flatMap(([sx, sz], q) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = ((q + i / n) * Math.PI) / 2;
      return [x + sx * (w / 2 - r) + r * Math.cos(t), y, z + sz * (d / 2 - r) + r * Math.sin(t)];
    }),
  );
}

/** 가운데 x·z, 바닥 y 기준 상자 */
export const box = (x: number, y: number, z: number, w: number, h: number, d: number, r = 0.004): Tris =>
  loft([roundRect(x, y, z, w, d, r), roundRect(x, y + h, z, w, d, r)]);

/** 벽에 붙는 판: 모서리 둥글기가 정면(xy)에 있다 */
export const plate = (x: number, y: number, z: number, w: number, h: number, d: number, r: number): Tris =>
  box(x, z, y, w, d, h, r).map(([a, b, c]) => [a, c, b]);

export const tube = (pts: Tris, r: number, n = 14): Tris =>
  loft(
    pts.map((p, i) => {
      const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const u = norm(cross(Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], t));
      const v = cross(t, u);
      return Array.from({ length: n }, (_, j) => {
        const q = (j / n) * Math.PI * 2;
        return [0, 1, 2].map((k) => p[k] + u[k] * Math.cos(q) * r + v[k] * Math.sin(q) * r);
      });
    }),
  );

/** 공. f로 방향마다 반지름을 바꾼다(먼지 뭉치, 물방울) */
export const ball = (x: number, y: number, z: number, r: number, f: (d: Vec) => number = () => 1, n = 28, m = 18): Tris =>
  loft(
    Array.from({ length: m + 1 }, (_, i) => {
      const a = -Math.PI / 2 + 0.02 + (i / m) * (Math.PI - 0.04);
      return Array.from({ length: n }, (_, j) => {
        const b = (j / n) * Math.PI * 2;
        const d = [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
        const k = r * f(d);
        return [x + d[0] * k, y + d[1] * k, z + d[2] * k];
      });
    }),
  );

export interface PartLook {
  color: string;
  /** 외곽선을 나누는 물체 번호 */
  id: number;
  /** 재질 번호(셰이더와 같다) */
  mat?: number;
  /** 장면에 따라 늘리거나 감추는 묶음(셰이더 place와 같다) */
  group?: number;
  /** 이보다 많이 꺾이면 각진 면으로 본다 */
  crease?: number;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const keyOf = (p: Vec) => p.map((v) => Math.round(v * 2e4)).join();

/** 꼭짓점 하나 = 위치 3 · 법선 3 · 색 3 · (번호, 재질, 묶음). 꺾인 곳은 각지게, 완만한 곳은 매끈하게 */
export function toVertices(tris: Tris, { color, id, mat = 0, group = 0, crease = 0.72 }: PartLook): number[] {
  let volume = 0;
  for (let i = 0; i < tris.length; i += 3) volume += dot(tris[i], cross(tris[i + 1], tris[i + 2]));
  const faces: Tris[] = [];
  for (let i = 0; i < tris.length; i += 3) faces.push(volume < 0 ? [tris[i], tris[i + 2], tris[i + 1]] : [tris[i], tris[i + 1], tris[i + 2]]);
  const normals = faces.map(([a, b, c]) => cross(sub(b, a), sub(c, a)));
  const units = normals.map(norm);
  const keys = faces.map((t) => t.map(keyOf));
  const around = new Map<string, number[]>();
  keys.forEach((t, i) => t.forEach((k) => (around.get(k) ?? around.set(k, []).get(k)!).push(i)));
  const c = rgb(color);
  const out: number[] = [];
  faces.forEach((t, i) => {
    if (!isFinite(units[i][0])) return;
    t.forEach((p, v) => {
      const n = [0, 0, 0];
      for (const j of around.get(keys[i][v])!) if (dot(units[j], units[i]) > crease) for (let k = 0; k < 3; k++) n[k] += normals[j][k];
      out.push(...p, ...norm(n), ...c, id, mat, group);
    });
  });
  return out;
}
