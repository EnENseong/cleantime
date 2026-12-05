/*
 * 청소때 심볼 원본(12-G-2). 64 격자 벡터를 문자열로 만든다.
 * - 실루엣: 랜딩 먼지처럼 옆으로 넓고 아래가 편평한 ‘먼지 방석’(가로:세로 ≈ 1.6:1). 가장자리는 잔털.
 *   둥근 털공(유명 애니메이션의 검댕이 인상)과 위가 솟은 더미(이모지 인상)를 피한다.
 * - 큰 형태(48px 이상): 잔털 외곽 + 큰 흰 눈(오른쪽 아래를 본다) + 반짝임
 * - 작은 형태(32px 이하): 16 픽셀 격자(1칸 = 4)에 맞춘 단순 외곽 + 4×4칸 흰자·2×2칸 눈동자
 * 브라우저(render.html)와 Node 모두에서 쓴다. 앱 번들에는 들어가지 않는다.
 */
(function (root) {
  const C = { paper: '#EDECE6', ink: '#141614', yellow: '#FFD43B', white: '#FFFFFF' };

  function rng(seed) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  }
  const f2 = (p) => p.map((v) => v.toFixed(2)).join(' ');

  /** 잔털 외곽: 타원을 n개 점으로 나눠 털 길이를 들쭉날쭉하게, 바닥은 편평하게 눌러 닫힌 곡선으로 잇는다 */
  function cushion(cx, cy, rx, ry, n, amp, seed, floor) {
    const r = rng(seed);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const k = 1 + (i % 2 ? amp : -amp * 0.55) * (0.55 + r() * 0.9) + (r() - 0.5) * amp * 0.35;
      let x = cx + Math.cos(a) * rx * k;
      let y = cy + Math.sin(a) * ry * k;
      if (y > floor) y = floor + (y - floor) * 0.15; // 바닥에 앉은 듯
      pts.push([x, y]);
    }
    let d = 'M' + f2(pts[0]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += 'C' + f2([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]) + ' ' + f2([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]) + ' ' + f2(p2);
    }
    return d + 'Z';
  }

  // 넓은 먼지 방석(12-G-2 B4). 12-G-2 비교에서 B2 더미(이모지 인상)·B5 빼꼼(게 인상)은 뺐다
  const BODY = [32, 38, 27.5, 16.5, 40, 0.055, 8, 47];
  // 작은 형태는 몸을 위아래로 키운다: 눈 위·아래에 검은 몸이 2칸씩 남아야 ‘검은 띠 + 눈’(고글)으로 읽히지 않는다
  const BODY_S = [32, 35, 27, 19, 14, 0.07, 8, 51];
  const EYE_Y = 33;
  const EYE_Y_S = 28;

  function ops(small) {
    const o = [];
    o.push({ t: 'path', d: cushion(...(small ? BODY_S : BODY)), fill: C.ink });
    if (small) {
      // 흰자 4×4칸, 눈동자 2×2칸 가운데, 두 눈 사이 2칸
      [12, 36].forEach((x) => {
        o.push({ t: 'rect', x, y: EYE_Y_S, w: 16, h: 16, rx: 3, fill: C.white });
        o.push({ t: 'rect', x: x + 4, y: EYE_Y_S + 4, w: 8, h: 8, rx: 1, fill: C.ink });
      });
    } else {
      // 큰 흰 눈 두 개가 붙어 있고, 눈동자는 오른쪽 아래(닦을 곳)를 본다
      [[24, EYE_Y], [40, EYE_Y]].forEach(([cx, cy]) => {
        o.push({ t: 'circle', cx, cy, r: 7.6, fill: C.white });
        o.push({ t: 'circle', cx: cx + 1.9, cy: cy + 2.1, r: 4, fill: C.ink });
        o.push({ t: 'circle', cx: cx + 0.6, cy: cy + 0.6, r: 1.2, fill: C.white });
      });
    }
    return o;
  }

  /** 심볼 SVG. corner: 타일 모서리(64 기준), bare: 노란 타일 없이 먼지만 */
  function symbolSVG({ size = 64, small = size <= 32, corner = 14, bare = false, label = '' } = {}) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>`;
    if (!bare) s += `<rect width="64" height="64" rx="${corner}" fill="${C.yellow}"/>`;
    for (const x of ops(small)) {
      if (x.t === 'path') s += `<path d="${x.d}" fill="${x.fill}"/>`;
      else if (x.t === 'rect') s += `<rect x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}" rx="${x.rx}" fill="${x.fill}"/>`;
      else if (x.t === 'circle') s += `<circle cx="${x.cx}" cy="${x.cy}" r="${x.r}" fill="${x.fill}"/>`;
    }
    return s + '</svg>';
  }

  root.CheongsoSymbol = { symbolSVG, COLORS: C };
  if (typeof module !== 'undefined') module.exports = root.CheongsoSymbol;
})(typeof window !== 'undefined' ? window : globalThis);
