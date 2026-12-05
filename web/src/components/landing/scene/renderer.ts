import { cameraFor, lightFor, toScreen, type Camera, type Slot } from './camera';
import { createCompareSampler, createMesh, createTexture, flatMesh, linkProgram, readUniforms, whenLinked, type Mesh, type Program } from './gl';
import { IDENTITY, type Vec } from './math';
import { roomModel, type MeshName } from './model';
import type { Mote, Scene } from './scenes';
import * as GLSL from './shaders';

/** 욕실 장면 렌더러. 시간에 따라 혼자 움직이지 않고 draw()를 부른 순간의 장면만 그린다 */
export interface Renderer {
  draw(scene: Scene, slot: Slot, options?: DrawOptions): void;
  clear(): void;
  resize(quality: number): void;
  /** 마지막으로 그린 장면에서 한 점의 화면 위치 */
  project(point: Vec): [number, number];
  destroy(): void;
}

export interface DrawOptions {
  /** 화면을 지우고 그린다 */
  first?: boolean;
  /** 자를 세로 범위(px) */
  clip?: { top: number; bottom: number } | null;
  /** 겹쳐 섞는 비율 0–1 */
  mix?: number;
}

interface Item {
  mesh: Mesh;
  matrix: Vec;
  tint?: Vec;
  id?: number;
  self?: number;
  look?: Vec;
  fur?: number;
  cut?: number;
}

const SHADOW_SIZE = 2048;
const MAX_PIXELS = 5.2e6;
/** 먼지 털: 조금씩 부풀린 껍질을 겹친다 */
const SHELLS = [0, 0.035, 0.07, 0.105, 0.14, 0.175, 0.21];

type Programs = Record<'shadow' | 'main' | 'ink' | 'pane', Program>;

async function compile(gl: WebGL2RenderingContext): Promise<Programs> {
  const linked = {
    shadow: linkProgram(gl, GLSL.SHADOW_VS, GLSL.SHADOW_FS),
    main: linkProgram(gl, GLSL.MAIN_VS, GLSL.MAIN_FS),
    ink: linkProgram(gl, GLSL.INK_VS, GLSL.INK_FS),
    pane: linkProgram(gl, GLSL.PANE_VS, GLSL.PANE_FS),
  };
  await whenLinked(gl, Object.values(linked));
  return {
    shadow: readUniforms(gl, linked.shadow),
    main: readUniforms(gl, linked.main),
    ink: readUniforms(gl, linked.ink),
    pane: readUniforms(gl, linked.pane),
  };
}

/** WebGL2를 쓸 수 없거나 준비에 실패하면 null */
export async function createRenderer(canvas: HTMLCanvasElement): Promise<Renderer | null> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  try {
    return new RoomRenderer(canvas, gl, await compile(gl));
  } catch {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
}

class RoomRenderer implements Renderer {
  private readonly mesh: Record<MeshName | 'full' | 'glass' | 'wall', Mesh>;
  private readonly shadowTexture: WebGLTexture;
  private readonly compare: WebGLSampler;
  private readonly shadowBuffer: WebGLFramebuffer;
  private readonly buffer: WebGLFramebuffer;
  private layers: WebGLTexture[] = [];
  private w = 0;
  private h = 0;
  private px = 1;
  private cssW = 1;
  private cssH = 1;
  private matrix: Vec = IDENTITY;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    private readonly programs: Programs,
  ) {
    const quad = (a: Vec, b: Vec, c: Vec, d: Vec) => flatMesh(gl, [a, b, c, a, c, d]);
    const model = Object.entries(roomModel()).map(([name, data]) => [name, createMesh(gl, data)]);
    this.mesh = {
      ...(Object.fromEntries(model) as Record<MeshName, Mesh>),
      full: flatMesh(gl, [[-1, -1, 0], [3, -1, 0], [-1, 3, 0]]),
      glass: quad([0.76, 0.06, 0.03], [0.76, 0.06, 1.08], [0.76, 1.7, 1.08], [0.76, 1.7, 0.03]),
      wall: quad([-1.75, 0.04, -0.03], [1.75, 0.04, -0.03], [1.75, 2.06, -0.03], [-1.75, 2.06, -0.03]),
    };
    this.shadowTexture = createTexture(gl, SHADOW_SIZE, SHADOW_SIZE, true);
    this.compare = createCompareSampler(gl);
    this.shadowBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTexture, 0);
    gl.drawBuffers([gl.NONE]);
    this.buffer = gl.createFramebuffer();
  }

  resize(quality: number) {
    const { gl, canvas } = this;
    this.cssW = canvas.clientWidth || 1;
    this.cssH = canvas.clientHeight || 1;
    // 선이 매끈하도록 최소 2배로 그리되 화소 수를 제한한다
    const sharp = Math.max(2, Math.min(devicePixelRatio || 1, 2.5));
    this.px = Math.min(sharp, Math.sqrt(MAX_PIXELS / (this.cssW * this.cssH))) * quality;
    const w = Math.round(this.cssW * this.px);
    const h = Math.round(this.cssH * this.px);
    if (w === this.w && h === this.h) return;
    this.w = canvas.width = w;
    this.h = canvas.height = h;
    this.layers.forEach((t) => gl.deleteTexture(t));
    this.layers = [createTexture(gl, w, h, false), createTexture(gl, w, h, false), createTexture(gl, w, h, true)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.DEPTH_ATTACHMENT].forEach((a, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, this.layers[i], 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }

  draw(scene: Scene, slot: Slot, { first = true, clip = null, mix = 1 }: DrawOptions = {}) {
    const camera = cameraFor(scene, slot, this.cssW, this.cssH);
    const light = lightFor(camera.az);
    const motes = scene.motes.filter((m) => m.k > 0.12 && (scene.full || !m.far));
    const items = [...motes.flatMap((m, i) => this.moteItems(m, i, camera.az)), ...this.toolItems(scene)];
    this.matrix = camera.matrix;
    this.drawShadow(scene, light.matrix, items);
    this.drawObjects(scene, slot, camera, light, motes, items);
    this.compose(scene, slot, camera, { first, clip, mix });
  }

  /** 먼지는 털 껍질을 겹치고, 물방울은 한 겹. 얼굴은 늘 카메라를 본다 */
  private moteItems(m: Mote, i: number, az: number): Item[] {
    const r = m.r * m.k;
    const squash = m.squash ?? 0;
    const wide = r * (1 + squash * 0.35);
    const c = Math.cos(az) * wide;
    const n = Math.sin(az) * wide;
    const base = { tint: m.tint, id: (i % 12) * 6, matrix: [c, 0, -n, 0, 0, r * (1 - squash), 0, 0, n, 0, c, 0, ...m.p, 1], self: i, look: m.look };
    const body = m.drop
      ? [{ ...base, mesh: this.mesh.drop }]
      : SHELLS.map((fur, j) => ({ ...base, mesh: this.mesh.mote, fur, cut: j && 0.34 + j * 0.065 }));
    return [...body, { ...base, mesh: this.mesh.eyes }];
  }

  private toolItems({ tool }: Scene): Item[] {
    if (!tool) return [];
    const { kind, p, yaw = 0, up = 0, k } = tool;
    const c = Math.cos(yaw) * k;
    const n = Math.sin(yaw) * k;
    const cu = Math.cos(up);
    const su = Math.sin(up);
    return [{ mesh: this.mesh[kind], matrix: [c, 0, -n, 0, n * su, cu * k, c * su, 0, n * cu, -su * k, c * cu, 0, ...p, 1] }];
  }

  private drawItems(program: Program, scene: Scene, items: readonly Item[], shadow: boolean) {
    const { gl } = this;
    const { u } = program;
    gl.uniform1f(u.uWide, scene.wide);
    gl.uniform1f(u.uDeep, scene.deep);
    gl.uniform1f(u.uFull, scene.full ? 1 : 0);
    gl.uniform1f(u.uWallY, scene.wall ? 1 : 0.02);
    gl.uniform1f(u.uSolo, scene.solo ? 1 : 0);
    for (const it of [{ mesh: this.mesh.room, matrix: IDENTITY } as Item, ...items]) {
      if (shadow && it.cut) continue;
      gl.uniformMatrix4fv(u.uM, false, it.matrix as number[]);
      gl.uniform1f(u.uFur, it.fur ?? 0);
      gl.uniform3fv(u.uLook, (it.look ?? [0, 0, 1]) as number[]);
      if (!shadow) {
        gl.uniform3fv(u.uTint, (it.tint ?? [1, 1, 1]) as number[]);
        gl.uniform1f(u.uIdAdd, it.id ?? 0);
        gl.uniform1f(u.uFurT, it.cut ?? 0);
        gl.uniform1f(u.uFur2, it.fur ?? 0);
        gl.uniform1f(u.uSelf, it.self ?? -1);
      }
      gl.bindVertexArray(it.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, it.mesh.count);
    }
  }

  private drawShadow(scene: Scene, light: Vec, items: readonly Item[]) {
    const { gl, programs } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(programs.shadow.program);
    gl.uniformMatrix4fv(programs.shadow.u.uLV, false, light as number[]);
    this.drawItems(programs.shadow, scene, items, true);
  }

  private drawObjects(scene: Scene, slot: Slot, camera: Camera, light: { dir: Vec; matrix: Vec }, motes: readonly Mote[], items: readonly Item[]) {
    const { gl } = this;
    const { program, u } = this.programs.main;
    const v = camera.view;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uPV, false, camera.matrix as number[]);
    gl.uniformMatrix4fv(u.uLV, false, light.matrix as number[]);
    gl.uniformMatrix3fv(u.uView, false, [v[0], v[1], v[2], v[4], v[5], v[6], v[8], v[9], v[10]]);
    gl.uniform3fv(u.uL, light.dir as number[]);
    gl.uniform3fv(u.uEye, camera.eye as number[]);
    gl.uniform1f(u.uPx, this.px);
    gl.uniform1f(u.uWpp, this.pixelSize(camera, slot));
    gl.uniform1f(u.uFull2, scene.full ? 1 : 0);
    gl.uniform1f(u.uSolo2, scene.solo ? 1 : 0);
    this.setSpots(u, scene, motes);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.bindSampler(3, this.compare);
    gl.uniform1i(u.uSh, 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.uniform1i(u.uShD, 4);
    this.drawItems(this.programs.main, scene, items, false);
  }

  /** 고른 곳 칠·얼룩·닦인 범위와, 먼지가 바닥에 드리우는 어두움 */
  private setSpots(u: Program['u'], scene: Scene, motes: readonly Mote[]) {
    const { gl } = this;
    const contact = new Float32Array(56);
    motes.slice(0, 14).forEach((m, i) => contact.set([m.p[0], m.p[1] + m.r * m.k * 0.8, m.p[2], m.r * m.k], i * 4));
    gl.uniform4fv(u.uOcc, contact);
    gl.uniform4fv(u.uSpot, scene.spots.flat());
    gl.uniform2fv(u.uMark, scene.marks.flat());
    gl.uniform1i(u.uHero, scene.hero ?? -1);
    gl.uniform4fv(u.uWipe, (scene.wipe ?? [0, 0, 0, -1]) as number[]);
  }

  /** 화소 하나의 실제 크기(m) */
  private pixelSize = (camera: Camera, slot: Slot) => (2 * camera.half) / slot.height / this.px;

  private compose(scene: Scene, slot: Slot, camera: Camera, { first, clip, mix }: Required<DrawOptions>) {
    const { gl } = this;
    const { program, u } = this.programs.ink;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    if (first) gl.clear(gl.COLOR_BUFFER_BIT);
    if (clip) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, Math.round((this.cssH - clip.bottom) * this.px), this.w, Math.max(0, Math.round((clip.bottom - clip.top) * this.px)));
    }
    gl.enable(gl.BLEND);
    if (mix < 1) {
      gl.blendColor(0, 0, 0, mix);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE);
    } else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    this.layers.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    [u.uA, u.uB, u.uD].forEach((at, i) => gl.uniform1i(at, i));
    gl.uniform1f(u.uPx, this.px);
    gl.uniform2f(u.uNF, camera.near, camera.far);
    // 작게 그릴수록 선도 가늘게(멀리서 본 욕실이 선으로 뭉개지지 않게)
    gl.uniform1f(u.uLine, Math.min(1, Math.max(0.62, 0.0036 / (this.pixelSize(camera, slot) * this.px))));
    gl.bindVertexArray(this.mesh.full.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (scene.full) this.drawPanes(scene, camera, mix);
    gl.disable(gl.SCISSOR_TEST);
    this.unbind();
  }

  /** 샤워부스 유리와 비치는 벽: 먼 것부터 */
  private drawPanes(scene: Scene, camera: Camera, mix: number) {
    const { gl } = this;
    const { program, u } = this.programs.pane;
    const blade = scene.wipe ? Math.min(8.5, -scene.wipe[3]) : 8.5;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uPV, false, camera.matrix as number[]);
    gl.uniform3fv(u.uEye, camera.eye as number[]);
    gl.uniform1f(u.uK, mix);
    gl.uniform1f(u.uPx, this.px);
    gl.uniform1i(u.uD, 2);
    gl.uniform1f(u.uDirty, scene.marks[3][1]);
    gl.uniform1f(u.uBlade, scene.hero === 3 ? blade : 9);
    const panes: [Mesh, number][] = scene.wall ? [[this.mesh.glass, 0]] : [[this.mesh.glass, 0], [this.mesh.wall, 1]];
    for (const [mesh, wall] of Math.cos(camera.az) < 0 ? panes : panes.reverse()) {
      gl.uniform1f(u.uWall, wall);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  /** 다음 그림자 그리기에서 되먹임이 생기지 않게 떼어 둔다 */
  private unbind() {
    const { gl } = this;
    for (let i = 0; i < 5; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.bindSampler(3, null);
  }

  clear() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  project = (point: Vec) => toScreen(this.matrix, point, this.cssW, this.cssH);

  /** GPU 메모리를 바로 돌려준다. 다시 쓰려면 새 캔버스로 만든다 */
  destroy() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.width = this.canvas.height = 1;
  }
}
