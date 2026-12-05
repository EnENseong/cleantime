import { ball, box, loft, plate, ring, smooth, toVertices, tube, type PartLook, type Tris } from './geometry';

// 재질 번호: 0 무광, 1 벽 타일, 2 바닥 타일, 3 거울, 4 샤워 바닥, 5 먼지, 6 눈, 7 금속, 8 도자기, 10 물방울
const WHITE = '#ffffff';
const CHROME = '#c6d0de';
const BLUE = '#2347c6';
const YELLOW = '#ffd43b';
const INK = '#141614';
// 묶음: 1 벽, 2 바닥, 3 샤워부스(욕실 전체에서만), 4 변기(욕실 전체에서만), 5 세면대·거울. 샤워부스만 볼 때 4·5를 감춘다
const SHOWER = { group: 3 };
const TOILET = { group: 4 };
const SINK = { group: 5 };

type Look = Partial<Omit<PartLook, 'color'>>;
type Part = [Tris, string, Look?];

/** 조각마다 번호를 붙여 하나의 메시로 합친다. 흰색은 도자기, 크롬색은 금속 재질 */
function build(parts: Part[], firstId: number): Float32Array {
  const mat = (color: string) => (color === WHITE ? 8 : color === CHROME ? 7 : 0);
  return new Float32Array(parts.flatMap(([tris, color, look], i) => toVertices(tris, { color, id: firstId + i, mat: mat(color), ...look })));
}

const sinkParts = (): Part[] => [
  [loft([ring(0, 0, 0.3, 0.135, 0.115, 2.4), ...smooth([ring(0, 0.025, 0.3, 0.132, 0.112, 2.4), ring(0, 0.06, 0.3, 0.104, 0.09, 2.3), ring(0, 0.3, 0.3, 0.085, 0.075, 2.2), ring(0, 0.66, 0.3, 0.115, 0.1, 2.2)])]), WHITE, SINK],
  [
    loft([
      ...smooth([ring(0, 0.615, 0.3, 0.1, 0.09, 2.4), ring(0, 0.645, 0.29, 0.175, 0.135, 2.6), ring(0, 0.7, 0.27, 0.258, 0.195, 2.9), ring(0, 0.775, 0.255, 0.306, 0.24, 3.2), ring(0, 0.845, 0.25, 0.318, 0.25, 3.6)]),
      ring(0, 0.86, 0.25, 0.308, 0.24, 3.6), ring(0, 0.86, 0.295, 0.245, 0.155, 2.7), ring(0, 0.8, 0.295, 0.228, 0.142, 2.6), ring(0, 0.735, 0.295, 0.17, 0.105, 2.4), ring(0, 0.712, 0.295, 0.06, 0.05, 2),
    ]),
    WHITE, SINK,
  ],
  [loft([ring(0, 0.713, 0.295, 0.024, 0.024), ring(0, 0.72, 0.295, 0.024, 0.024)]), CHROME, SINK],
  // 수전
  [loft([ring(0, 0.86, 0.072, 0.036, 0.036), ring(0, 0.872, 0.072, 0.034, 0.034), ring(0, 0.876, 0.072, 0.025, 0.025), ring(0, 1.0, 0.072, 0.025, 0.025)]), CHROME, SINK],
  [tube([[0, 0.955, 0.085], [0, 0.975, 0.13], [0, 0.977, 0.175], [0, 0.96, 0.212], [0, 0.93, 0.222]], 0.0145), CHROME, SINK],
  [tube([[0, 1.005, 0.06], [0, 1.02, 0.085], [0, 1.045, 0.14]], 0.012), CHROME, SINK],
  // 컵과 칫솔, 비누
  [loft([ring(0.215, 0.86, 0.075, 0.03, 0.03), ring(0.215, 0.955, 0.075, 0.036, 0.036)]), BLUE, SINK],
  [tube([[0.21, 0.9, 0.075], [0.235, 1.03, 0.07]], 0.006, 8), YELLOW, SINK],
  [box(0.235, 1.015, 0.077, 0.014, 0.034, 0.022), WHITE, SINK],
  [loft([ring(-0.22, 0.861, 0.08, 0.044, 0.028, 2.6), ring(-0.22, 0.882, 0.08, 0.044, 0.028, 2.6)]), '#f7c9b8', SINK],
  // 거울
  [plate(0, 1.22, 0.02, 0.6, 0.68, 0.03, 0.09).map(([x, y, z]) => [x, y + 0.34, z]), BLUE, SINK],
  [plate(0, 1.22, 0.008, 0.545, 0.625, 0.058, 0.068).map(([x, y, z]) => [x, y + 0.34, z]), '#dcebf6', { ...SINK, mat: 3 }],
];

const toiletParts = (x = -1.22): Part[] => [
  [loft(smooth([ring(x, 0, 0.37, 0.14, 0.2, 2.6), ring(x, 0.03, 0.37, 0.135, 0.195, 2.6), ring(x, 0.17, 0.375, 0.11, 0.165, 2.5), ring(x, 0.32, 0.4, 0.165, 0.235, 2.4), ring(x, 0.395, 0.41, 0.19, 0.262, 2.4)])), WHITE, TOILET],
  [box(x, 0.27, 0.19, 0.24, 0.14, 0.24, 0.04), WHITE, TOILET],
  [loft([ring(x, 0.4, 0.415, 0.2, 0.27, 2.4), ring(x, 0.425, 0.415, 0.2, 0.27, 2.4)]), '#f4f3ee', TOILET],
  [loft([ring(x, 0.43, 0.415, 0.196, 0.265, 2.4), ring(x, 0.452, 0.415, 0.19, 0.258, 2.4)]), WHITE, TOILET],
  [box(x, 0.41, 0.115, 0.42, 0.39, 0.17, 0.035), WHITE, TOILET],
  [box(x, 0.805, 0.115, 0.44, 0.035, 0.19, 0.035), WHITE, TOILET],
  [loft([ring(x, 0.84, 0.115, 0.032, 0.032), ring(x, 0.85, 0.115, 0.032, 0.032)]), BLUE, TOILET],
];

/** 유리는 renderer가 따로 겹쳐 그린다 */
const showerParts = (): Part[] => [
  [box(1.21, 0, 0.56, 0.9, 0.03, 1.06, 0.01), '#cfdcf0', { ...SHOWER, mat: 4 }],
  [box(0.76, 0, 0.56, 0.045, 0.06, 1.1), CHROME, SHOWER],
  [box(0.76, 0.06, 1.09, 0.035, 1.64, 0.035), CHROME, SHOWER],
  [box(0.76, 0.06, 0.02, 0.035, 1.64, 0.035), CHROME, SHOWER],
  [box(0.76, 1.7, 0.555, 0.035, 0.035, 1.105), CHROME, SHOWER],
  [tube([[1.25, 0.85, 0.05], [1.25, 1.75, 0.05], [1.25, 1.83, 0.08], [1.25, 1.85, 0.2], [1.25, 1.8, 0.28]], 0.013), CHROME, SHOWER],
  [loft([ring(1.25, 1.77, 0.28, 0.1, 0.1), ring(1.25, 1.79, 0.28, 0.1, 0.1), ring(1.25, 1.81, 0.28, 0.03, 0.03)]), CHROME, SHOWER],
  [box(1.25, 0.95, 0.05, 0.09, 0.07, 0.07, 0.02), YELLOW, SHOWER],
];

/** 먼지 캐릭터의 울퉁불퉁한 겉면. 얼굴 자리(+z)는 매끈하게 둔다 */
function dustShape(): (d: readonly number[]) => number {
  const puffs = Array.from({ length: 17 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 17;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996 + 0.5;
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.42 + 0.09 * Math.sin(i * 5.1)];
  }).filter((p) => p[2] <= 0.72);
  return (d) =>
    puffs.reduce((m, [x, y, z, size]) => {
      const c = 0.62;
      const k = d[0] * x + d[1] * y + d[2] * z;
      const q = size * size - c * c * (1 - k * k);
      return k > 0 && q > 0 ? Math.max(m, c * k + Math.sqrt(q)) : m;
    }, 0.9);
}

const eyeParts = (): Part[] =>
  [-1, 1].flatMap((s): Part[] => [
    [ball(0.31 * s, 1.0, 0.8, 0.27, undefined, 18, 12), WHITE, { id: 122, mat: 6 }],
    [ball(0.31 * s + 0.02, 1.0, 1.0, 0.125, undefined, 14, 10), INK, { id: 123, mat: 6 }],
  ]);

export type MeshName = 'room' | 'mote' | 'eyes' | 'drop' | 'cloth' | 'micro' | 'brush' | 'blade';

function buildModel(): Record<MeshName, Float32Array> {
  return {
    room: build([[box(0, 0, -0.03, 2, 2.06, 0.06), '#f4efe2', { mat: 1, group: 1 }], [box(0, -0.07, 0.56, 2, 0.07, 1.24), '#e3dccb', { mat: 2, group: 2 }], ...sinkParts(), ...toiletParts(), ...showerParts()], 1),
    // 먼지(120)와 물방울(124)의 번호는 외곽선 셰이더가 구분에 쓴다
    mote: build([[ball(0, 0.86, 0, 1, dustShape(), 72, 44), WHITE, { mat: 5, crease: 0.5 }]], 120),
    eyes: build(eyeParts(), 122),
    drop: build([[ball(0, 0.8, 0, 1, (d) => 1 + 0.5 * Math.max(0, d[1]) ** 7, 40, 30), WHITE, { mat: 10, crease: -1 }]], 124),
    // 청소 도구: 바닥에 닿는 면이 y = 0
    cloth: build([[box(0, 0, 0, 0.21, 0.022, 0.16, 0.02), YELLOW], [box(0.008, 0.023, 0.006, 0.19, 0.022, 0.14, 0.02), YELLOW], [box(-0.05, 0.046, 0.004, 0.028, 0.003, 0.135), BLUE]], 200),
    micro: build([[box(0, 0, 0, 0.21, 0.018, 0.16, 0.02), '#a9c4f5'], [box(0.008, 0.019, 0.006, 0.19, 0.018, 0.14, 0.02), '#bfd3f9']], 203),
    brush: build([[box(0, 0, 0, 0.05, 0.026, 0.017), '#fffdf4'], [tube([[-0.027, 0.033, 0], [0.03, 0.033, 0], [0.07, 0.042, 0.006], [0.22, 0.095, 0.03]], 0.0085, 10), BLUE]], 205),
    blade: build([[box(0, 0, 0.006, 0.36, 0.022, 0.008), INK], [box(0, 0.016, -0.012, 0.35, 0.026, 0.034), BLUE], [box(0, 0.02, -0.12, 0.034, 0.024, 0.19, 0.01), YELLOW]], 207),
  };
}

let cached: Record<MeshName, Float32Array> | null = null;
/** 모양 계산은 한 번만. 다시 들어왔을 때는 GPU에 올리기만 한다 */
export const roomModel = () => (cached ??= buildModel());
