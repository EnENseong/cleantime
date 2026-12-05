/** WebGL2 기본 도우미: 프로그램, 메시, 텍스처 */
export interface Program {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

const HEAD = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n';
const ATTRIBUTES = ['aP', 'aN', 'aC', 'aI'];

export function linkProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, HEAD + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  ATTRIBUTES.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  return program;
}

/** 브라우저가 뒤에서 컴파일하는 동안 화면을 막지 않고 기다린다 */
export async function whenLinked(gl: WebGL2RenderingContext, programs: readonly WebGLProgram[]): Promise<void> {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const pending = () => parallel && !gl.isContextLost() && programs.some((p) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
  while (pending()) await new Promise((done) => setTimeout(done, 8));
}

export function readUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Program {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`욕실 그림 셰이더 실패: ${gl.getProgramInfoLog(program) ?? ''}`);
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  const names = Array.from({ length: count }, (_, i) => gl.getActiveUniform(program, i)!.name);
  return { program, u: Object.fromEntries(names.map((n) => [n.replace('[0]', ''), gl.getUniformLocation(program, n)])) };
}

export interface Mesh {
  vao: WebGLVertexArrayObject;
  count: number;
}

const STRIDE = 12;

export function createMesh(gl: WebGL2RenderingContext, data: Float32Array): Mesh {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  ATTRIBUTES.forEach((_, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, STRIDE * 4, i * 12);
  });
  return { vao, count: data.length / STRIDE };
}

/** 위치만 있는 평면(합성용 전체 화면, 유리) */
export const flatMesh = (gl: WebGL2RenderingContext, points: readonly (readonly number[])[]): Mesh =>
  createMesh(gl, new Float32Array(points.flatMap((p) => [...p, 0, 0, 0, 0, 0, 0, 0, 0, 0])));

export function createTexture(gl: WebGL2RenderingContext, w: number, h: number, depth: boolean): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (depth) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  return texture;
}

/** 같은 그림자 지도를 깊이 비교용으로 읽는 표본기 */
export function createCompareSampler(gl: WebGL2RenderingContext): WebGLSampler {
  const sampler = gl.createSampler();
  const settings: [number, number][] = [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ];
  settings.forEach(([k, v]) => gl.samplerParameteri(sampler, k, v));
  return sampler;
}
