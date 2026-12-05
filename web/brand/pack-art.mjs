// 12-I 기본 제공 팩 대표 그림(SVG). 랜딩 3D 욕실과 같은 화풍:
// 따뜻한 종이색 벽·타일, 검은 잉크 외곽선, 파란 도자기 음영, 노란 주 강조, 파란 점선 보조 강조, 먼지 캐릭터.
//   node brand/pack-art.mjs   (web/ 에서 실행) → public/packs/art/*.svg
// 화장실 구석 청소는 랜딩 렌더(public/landing/scenes/again.webp)를 그대로 쓴다(lib/catalog/pack-art.ts).
import { mkdirSync, writeFileSync } from 'node:fs';

const INK = '#141614';
const YELLOW = '#ffd43b';
const BLUE = '#2347c6';
const W = 480;
const H = 360;

/** 공통 정의: 도자기 음영, 먼지 털, 금속, 바닥·벽 */
const DEFS = `<defs>
<linearGradient id="porcelain" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f3f5fc"/><stop offset="1" stop-color="#c9d3f2"/></linearGradient>
<linearGradient id="porcelainSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bcc8ee"/><stop offset="1" stop-color="#97a8e0"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9edf2"/><stop offset="1" stop-color="#aab4c2"/></linearGradient>
<radialGradient id="drum" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#5d74c9"/><stop offset="1" stop-color="#1b2a63"/></radialGradient>
<radialGradient id="water" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#a9bdf5"/><stop offset="1" stop-color="#4f6bd0"/></radialGradient>
<radialGradient id="fluff" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#d9ccae"/><stop offset=".6" stop-color="#b3a283"/><stop offset="1" stop-color="#7d6e55"/></radialGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6dcc4"/><stop offset="1" stop-color="#d8cbab"/></linearGradient>
<filter id="fuzz" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="7"/></filter>
<filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter>
</defs>`;

/** 벽 타일(위) + 바닥 타일(아래, 원근). horizon = 벽과 바닥이 만나는 높이 */
function room(horizon) {
  const wall = [`<rect width="${W}" height="${horizon}" fill="#f6f1e6"/>`];
  for (let x = 60; x < W; x += 60) wall.push(`<line x1="${x}" y1="0" x2="${x}" y2="${horizon}" stroke="#e3d9c3" stroke-width="2"/>`);
  for (let y = horizon - 60; y > 0; y -= 60) wall.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#e3d9c3" stroke-width="2"/>`);
  const floor = [`<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="url(#floor)"/>`];
  const vx = W / 2;
  for (let i = -6; i <= 6; i++) {
    floor.push(`<line x1="${vx + i * 50}" y1="${horizon}" x2="${vx + i * 130}" y2="${H}" stroke="#c9b993" stroke-width="2"/>`);
  }
  for (const t of [0.28, 0.62]) {
    const y = horizon + (H - horizon) * t;
    floor.push(`<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="#c9b993" stroke-width="2"/>`);
  }
  return `${wall.join('')}${floor.join('')}<line x1="0" y1="${horizon}" x2="${W}" y2="${horizon}" stroke="${INK}" stroke-width="2.5"/>`;
}

/** 노란 강조 얼룩: 닦을 자리. 파란 점선은 보조 강조 */
function highlight(cx, cy, rx, ry, { dashed = true } = {}) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${YELLOW}" filter="url(#glow)"/>` +
    (dashed ? `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 6}" ry="${ry + 6}" fill="none" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="7 6"/>` : '');
}

/** 먼지 캐릭터(랜딩의 털뭉치). look = 눈동자 방향(-1 왼쪽 ~ 1 오른쪽) */
function dust(cx, cy, r, look = 0.4) {
  const e = r * 0.3;
  const p = e * 0.55;
  const dx = look * e * 0.35;
  const eye = (x) =>
    `<circle cx="${x}" cy="${cy - r * 0.1}" r="${e}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>` +
    `<circle cx="${x + dx}" cy="${cy - r * 0.05}" r="${p}" fill="${INK}"/>` +
    `<circle cx="${x + dx - p * 0.35}" cy="${cy - r * 0.15}" r="${p * 0.3}" fill="#fff"/>`;
  return `<g><ellipse cx="${cx}" cy="${cy + r * 0.92}" rx="${r * 0.9}" ry="${r * 0.18}" fill="${INK}" opacity=".18"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#fluff)" filter="url(#fuzz)"/>` +
    eye(cx - r * 0.33) + eye(cx + r * 0.33) + `</g>`;
}

/** 세탁조 클리너 통(바닥에 세워 둔 것) */
function bottle(x, y, s = 1, cap = BLUE) {
  const w = 46 * s;
  const h = 70 * s;
  return `<g><ellipse cx="${x + w / 2}" cy="${y + h}" rx="${w * 0.6}" ry="${6 * s}" fill="${INK}" opacity=".15"/>` +
    `<rect x="${x + w * 0.3}" y="${y - 14 * s}" width="${w * 0.4}" height="${16 * s}" rx="${3 * s}" fill="${cap}" stroke="${INK}" stroke-width="2.5"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${10 * s}" fill="url(#porcelain)" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="${x + 6 * s}" y="${y + 20 * s}" width="${w - 12 * s}" height="${30 * s}" rx="${4 * s}" fill="${YELLOW}" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M${x + 12 * s} ${y + 35 * s} q${11 * s} -${12 * s} ${22 * s} 0" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/></g>`;
}

function svg(title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"><title>${title}</title>${DEFS}${body}</svg>\n`;
}

/** 드럼 세탁기: 문을 열고 고무패킹 아래 주름(노랑)과 먼지, 바닥에 클리너 */
function washerDrum() {
  const cx = 250;
  const cy = 182;
  return svg('문을 연 드럼 세탁기의 고무패킹 아래 주름에 먼지가 끼어 있는 그림', [
    room(262),
    // 본체 옆면(입체)과 앞면
    `<path d="M352 46 L384 30 L384 270 L352 292 Z" fill="url(#porcelainSide)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="M150 46 L182 30 L384 30 L352 46 Z" fill="#e8ecf9" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<rect x="150" y="46" width="202" height="246" rx="10" fill="url(#porcelain)" stroke="${INK}" stroke-width="3"/>`,
    // 조작부: 세제함 · 표시창 · 다이얼
    `<line x1="150" y1="88" x2="352" y2="88" stroke="${INK}" stroke-width="2.5"/>`,
    `<rect x="162" y="56" width="62" height="24" rx="4" fill="#f5f6fb" stroke="${INK}" stroke-width="2.5"/>`,
    `<line x1="174" y1="68" x2="210" y2="68" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
    `<rect x="244" y="58" width="44" height="20" rx="3" fill="${BLUE}" stroke="${INK}" stroke-width="2.5"/>`,
    `<circle cx="324" cy="67" r="13" fill="#fff" stroke="${INK}" stroke-width="2.5"/><line x1="324" y1="67" x2="331" y2="59" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
    // 강조: 고무패킹 아래 주름
    // 문틀 · 고무패킹 · 세탁통
    `<circle cx="${cx}" cy="${cy}" r="80" fill="#e4e8f5" stroke="${INK}" stroke-width="3"/>`,
    `<circle cx="${cx}" cy="${cy}" r="68" fill="#8f97aa" stroke="${INK}" stroke-width="3"/>`,
    `<circle cx="${cx}" cy="${cy}" r="56" fill="url(#drum)" stroke="${INK}" stroke-width="3"/>`,
    `<path d="M${cx - 60} ${cy + 22} Q${cx} ${cy + 78} ${cx + 60} ${cy + 22}" fill="none" stroke="${INK}" stroke-width="2" opacity=".55"/>`,
    ...[[-20, -24], [12, -30], [30, -6], [-34, 4], [-8, 6], [18, 24], [-22, 30]].map(
      ([x, y]) => `<circle cx="${cx + x}" cy="${cy + y}" r="3.4" fill="#0f1940" opacity=".7"/>`,
    ),
    `<path d="M${cx - 30} ${cy - 40} Q${cx - 44} ${cy - 10} ${cx - 34} ${cy + 16}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55"/>`,
    // 열린 문(왼쪽 경첩)
    `<rect x="150" y="${cy - 14}" width="12" height="28" rx="3" fill="#cfd5e6" stroke="${INK}" stroke-width="2.5"/>`,
    `<ellipse cx="110" cy="${cy}" rx="34" ry="84" fill="#e4e8f5" stroke="${INK}" stroke-width="3"/>`,
    `<ellipse cx="114" cy="${cy}" rx="22" ry="64" fill="#c5d2f6" stroke="${INK}" stroke-width="2.5"/>`,
    `<path d="M110 ${cy - 44} Q104 ${cy} 110 ${cy + 30}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>`,
    // 강조 띠: 패킹 아래 주름(가장 잘 끼는 곳)
    `<path d="M${cx - 52} ${cy + 38} A62 62 0 0 0 ${cx + 52} ${cy + 38}" fill="none" stroke="${YELLOW}" stroke-width="12" stroke-linecap="round"/>`,
    `<path d="M${cx - 58} ${cy + 44} A72 72 0 0 0 ${cx + 58} ${cy + 44}" fill="none" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="7 6"/>`,
    // 먼지: 패킹 주름 속
    dust(cx - 14, cy + 56, 24, 0.6),
    dust(cx + 24, cy + 60, 15, -0.4),
    bottle(400, 270, 0.95),
  ].join(''));
}

/** 통돌이 세탁기: 뚜껑을 열어 위에서 본 세탁통, 거름망(노랑) 위 먼지 */
function washerTop() {
  const ox = -90; // 본체를 왼쪽으로
  const t = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${+x + ox} ${y}`);
  const zx = 352;
  const zy = 176;
  return svg('뚜껑을 연 통돌이 세탁기와, 세탁통 안 거름망에 먼지가 붙은 모습을 확대한 그림', [
    room(250),
    // 뚜껑(뒤로 젖힘)
    `<path d="${t('M150 96 L178 22 L366 22 L338 96 Z')}" fill="#dfe6fa" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="${t('M168 88 L190 34 L352 34 L330 88 Z')}" fill="#c7d4f6" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
    // 윗면 · 옆면 · 앞면
    `<path d="${t('M130 120 L150 96 L360 96 L340 120 Z')}" fill="#eef1fb" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<ellipse cx="${240 + ox}" cy="108" rx="86" ry="9" fill="#2a3670" stroke="${INK}" stroke-width="2.5"/>`,
    `<path d="${t('M340 120 L360 96 L360 286 L340 312 Z')}" fill="url(#porcelainSide)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<rect x="${130 + ox}" y="120" width="210" height="192" rx="8" fill="url(#porcelain)" stroke="${INK}" stroke-width="3"/>`,
    `<rect x="${146 + ox}" y="132" width="178" height="26" rx="5" fill="#f5f6fb" stroke="${INK}" stroke-width="2.5"/>`,
    `<rect x="${156 + ox}" y="138" width="38" height="14" rx="3" fill="${BLUE}" stroke="${INK}" stroke-width="2"/>`,
    ...[0, 1, 2, 3].map((i) => `<circle cx="${222 + ox + i * 26}" cy="145" r="6" fill="#fff" stroke="${INK}" stroke-width="2"/>`),
    `<path d="${t('M160 180 L160 290')}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/>`,
    // 입구 → 확대 원 연결(보조 강조)
    `<path d="M${300 + ox} 108 L${zx - 70} ${zy - 58}" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="7 6"/>`,
    `<circle cx="${zx}" cy="${zy}" r="98" fill="none" stroke="${BLUE}" stroke-width="2.5" stroke-dasharray="7 6"/>`,
    // 확대: 위에서 본 세탁통 안
    `<circle cx="${zx}" cy="${zy}" r="90" fill="#fff" stroke="${INK}" stroke-width="3"/>`,
    `<circle cx="${zx}" cy="${zy}" r="78" fill="url(#water)" stroke="${INK}" stroke-width="2.5"/>`,
    `<circle cx="${zx}" cy="${zy}" r="24" fill="#dfe6fa" stroke="${INK}" stroke-width="2.5"/>`,
    ...[[-40, -36, 6], [-10, -54, 4], [-52, 18, 4], [-20, 48, 5], [20, 56, 3.5]].map(
      ([x, y, r]) => `<circle cx="${zx + x}" cy="${zy + y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="1.5" opacity=".9"/>`,
    ),
    // 거름망(통 벽에 붙은 하늘색 망) + 노란 강조
    highlight(zx + 46, zy - 4, 30, 44, { dashed: false }),
    `<rect x="${zx + 30}" y="${zy - 34}" width="32" height="60" rx="12" fill="#8fd3f0" stroke="${INK}" stroke-width="2.5"/>`,
    ...[0, 1, 2, 3, 4].map((i) => `<line x1="${zx + 34}" y1="${zy - 24 + i * 10}" x2="${zx + 58}" y2="${zy - 24 + i * 10}" stroke="${INK}" stroke-width="1.3" opacity=".55"/>`),
    dust(zx + 44, zy + 2, 19, -0.6),
    bottle(262, 270, 0.8),
  ].join(''));
}

/** 침구: 개어 둔 이불 위 베개, 옆에 큰 세탁망, 베개 틈의 먼지 */
function bedding() {
  const stripes = (x, y, w, n) =>
    Array.from({ length: n }, (_, i) => `<line x1="${x + 18 + i * ((w - 36) / (n - 1))}" y1="${y + 6}" x2="${x + 18 + i * ((w - 36) / (n - 1))}" y2="${y + 30}" stroke="${BLUE}" stroke-width="3" opacity=".35"/>`).join('');
  return svg('개어 둔 이불과 베개, 큰 세탁망, 베개 틈의 먼지 그림', [
    room(230),
    highlight(200, 252, 150, 36, { dashed: false }),
    // 이불 세 겹(입체: 옆면 + 윗면)
    ...[0, 1, 2].map((i) => {
      const y = 262 - i * 38;
      const x = 58 + i * 6;
      const w = 288 - i * 12;
      return `<rect x="${x}" y="${y}" width="${w}" height="40" rx="18" fill="url(#porcelain)" stroke="${INK}" stroke-width="3"/>` + stripes(x, y, w, 7);
    }),
    // 베개
    `<path d="M104 176 Q92 140 128 132 L292 128 Q326 130 318 168 Q324 196 292 198 L130 202 Q96 202 104 176 Z" fill="#ffffff" stroke="${INK}" stroke-width="3"/>`,
    `<path d="M128 146 Q206 136 292 142" fill="none" stroke="#c9d3f2" stroke-width="7" stroke-linecap="round"/>`,
    `<path d="M210 140 Q214 166 208 194" fill="none" stroke="${INK}" stroke-width="2" opacity=".35"/>`,
    dust(300, 196, 22, -0.7),
    // 큰 세탁망(오른쪽)
    `<ellipse cx="404" cy="300" rx="56" ry="10" fill="${INK}" opacity=".15"/>`,
    `<path d="M352 300 Q344 230 380 210 L430 210 Q462 232 456 300 Z" fill="#eef3ff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    ...Array.from({ length: 6 }, (_, i) => `<line x1="${356 + i * 18}" y1="214" x2="${350 + i * 18}" y2="298" stroke="${BLUE}" stroke-width="1.5" opacity=".5"/>`),
    ...Array.from({ length: 5 }, (_, i) => `<line x1="350" y1="${228 + i * 15}" x2="456" y2="${228 + i * 15}" stroke="${BLUE}" stroke-width="1.5" opacity=".5"/>`),
    `<rect x="372" y="200" width="66" height="14" rx="6" fill="${YELLOW}" stroke="${INK}" stroke-width="2.5"/>`,
    `<circle cx="446" cy="207" r="5" fill="#fff" stroke="${INK}" stroke-width="2"/>`,
  ].join(''));
}

/** 주방 배수구: 싱크볼 바닥 거름망(노랑), 찌꺼기 먼지, 수전, 칫솔 */
function drain() {
  return svg('주방 싱크볼 바닥의 배수구 거름망과 그 위 찌꺼기 먼지, 옆에 칫솔이 놓인 그림', [
    `<rect width="${W}" height="${H}" fill="#f6f1e6"/>`,
    ...[60, 120].map((y) => `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#e3d9c3" stroke-width="2"/>`),
    ...[80, 160, 240, 320, 400].map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="150" stroke="#e3d9c3" stroke-width="2"/>`),
    // 상판
    `<path d="M0 150 L480 150 L480 360 L0 360 Z" fill="#e9e4d8"/>`,
    `<line x1="0" y1="150" x2="${W}" y2="150" stroke="${INK}" stroke-width="2.5"/>`,
    // 수전(뒤)
    `<rect x="226" y="120" width="30" height="40" rx="6" fill="url(#steel)" stroke="${INK}" stroke-width="3"/>`,
    `<path d="M236 122 L236 56 Q236 30 262 30 L300 30 Q322 30 322 54 L322 82" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>`,
    `<path d="M236 122 L236 56 Q236 30 262 30 L300 30 Q322 30 322 54 L322 82" fill="none" stroke="#dfe5ec" stroke-width="9" stroke-linecap="round"/>`,
    // 싱크볼(원근 사각)
    `<path d="M70 176 L410 176 L380 340 L100 340 Z" fill="url(#steel)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="M90 188 L390 188 L364 328 L116 328 Z" fill="#c3cbd6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    `<path d="M110 200 L160 200 L150 320" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".5"/>`,
    // 배수구 거름망
    highlight(240, 274, 66, 26),
    `<ellipse cx="240" cy="274" rx="52" ry="20" fill="url(#steel)" stroke="${INK}" stroke-width="3"/>`,
    `<ellipse cx="240" cy="276" rx="38" ry="13" fill="#6c7686" stroke="${INK}" stroke-width="2.5"/>`,
    ...[-24, -12, 0, 12, 24].flatMap((x) => [-4, 4].map((y) => `<circle cx="${240 + x}" cy="${276 + y}" r="2" fill="${INK}" opacity=".55"/>`)),
    dust(218, 262, 21, 0.5),
    dust(262, 268, 14, -0.6),
    // 칫솔(오른쪽 상판)
    `<g transform="rotate(-18 428 220)"><rect x="380" y="214" width="96" height="12" rx="6" fill="${BLUE}" stroke="${INK}" stroke-width="2.5"/><rect x="384" y="200" width="26" height="14" rx="2" fill="#fff" stroke="${INK}" stroke-width="2"/>` +
      `${[0, 1, 2, 3].map((i) => `<line x1="${388 + i * 6}" y1="202" x2="${388 + i * 6}" y2="212" stroke="${INK}" stroke-width="1.5"/>`).join('')}</g>`,
  ].join(''));
}

/** 묶음: 주말 쟁반 위 세 루틴(세탁기·베개·배수구 거름망) + 체크 카드 */
function bundle() {
  const check = (x, y, done) =>
    `<rect x="${x}" y="${y}" width="22" height="22" rx="5" fill="${done ? YELLOW : '#fff'}" stroke="${INK}" stroke-width="2.5"/>` +
    (done ? `<path d="M${x + 5} ${y + 11} l5 5 l8 -10" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
    `<rect x="${x + 32}" y="${y + 6}" width="${done ? 70 : 90}" height="10" rx="5" fill="${done ? '#c9d3f2' : '#e3e6ee'}"/>`;
  return svg('세탁기, 베개, 배수구 거름망을 한 쟁반에 모은 주말 청소 묶음 그림', [
    room(214),
    // 체크 카드(벽에 붙은 메모)
    `<g transform="rotate(-4 380 92)"><rect x="318" y="34" width="134" height="118" rx="8" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="362" y="26" width="46" height="14" rx="3" fill="${YELLOW}" stroke="${INK}" stroke-width="2"/>` +
      check(332, 56, true) + check(332, 88, true) + check(332, 120, false) + `</g>`,
    // 쟁반
    `<path d="M40 282 L440 282 L420 326 L60 326 Z" fill="${YELLOW}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="M40 282 L440 282" stroke="${INK}" stroke-width="3"/>`,
    // 작은 드럼 세탁기
    `<path d="M178 120 L196 110 L196 272 L178 284 Z" fill="url(#porcelainSide)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<path d="M66 120 L84 110 L196 110 L178 120 Z" fill="#e8ecf9" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<rect x="66" y="120" width="112" height="164" rx="8" fill="url(#porcelain)" stroke="${INK}" stroke-width="3"/>`,
    `<line x1="66" y1="146" x2="178" y2="146" stroke="${INK}" stroke-width="2"/><rect x="132" y="128" width="30" height="12" rx="2" fill="${BLUE}" stroke="${INK}" stroke-width="2"/>`,
    `<circle cx="122" cy="212" r="44" fill="#e4e8f5" stroke="${INK}" stroke-width="3"/><circle cx="122" cy="212" r="34" fill="url(#drum)" stroke="${INK}" stroke-width="2.5"/>`,
    `<path d="M106 192 Q98 210 106 226" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/>`,
    // 베개
    `<path d="M212 250 Q204 222 230 218 L320 216 Q344 218 338 244 Q342 272 318 274 L232 278 Q206 278 212 250 Z" fill="#fff" stroke="${INK}" stroke-width="3"/>`,
    `<path d="M230 230 Q276 224 320 228" fill="none" stroke="#c9d3f2" stroke-width="6" stroke-linecap="round"/>`,
    // 배수구 거름망
    `<ellipse cx="392" cy="262" rx="40" ry="14" fill="url(#steel)" stroke="${INK}" stroke-width="3"/>`,
    `<path d="M354 262 L362 290 Q392 302 422 290 L430 262" fill="#c3cbd6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
    ...[-20, -6, 8, 22].map((x) => `<circle cx="${392 + x}" cy="282" r="2.2" fill="${INK}" opacity=".55"/>`),
    dust(206, 300, 20, 0.3),
  ].join(''));
}

const OUT = 'public/packs/art';
mkdirSync(OUT, { recursive: true });
const files = {
  'washer-drum.svg': washerDrum(),
  'washer-top.svg': washerTop(),
  'bedding-long.svg': bedding(),
  'drain-deep.svg': drain(),
  'bundle-first-weekend.svg': bundle(),
};
for (const [name, body] of Object.entries(files)) writeFileSync(`${OUT}/${name}`, body);
process.stdout.write(`${Object.entries(files).map(([n, b]) => `${n} ${b.length}B`).join("\n")}\n`);
