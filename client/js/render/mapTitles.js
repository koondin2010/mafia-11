// 맵 이름 로고 — 게임 로고(logo.js)처럼 글꼴 없이 직접 설계한 글자 도형을 Canvas로 그린다(에셋 없음).
//   SPACE (우주선)    : 넓은 각진 강철 글자 · 스텐실 이음새 · 청록 테두리선 · 글자를 감싸고 도는 궤도 고리(뒤 반은 글자 뒤, 앞 반은 앞)
//                       + 위성 점 · 좌우 항법등(빨강/초록) · 왼쪽 속도선
//   ALGAMOTO (외계 온실) : 초록 철 틀 + 반투명 유리 슬래브 글자 · 창살 · 반사 줄 · O 속 수정 · 왼쪽 수정 기둥 · 오른쪽 선인장 · 덩굴 잎 · 흙 화단과 풀 · 이슬 · 포자
//   POWER FALAISE (협곡 기지) : 깎은 보라 바위 글자를 FAL | AISE 협곡으로 가름 · 양끝 철탑 케이블 · 협곡 위 곤돌라 · 위에 작은 앰버 POWER · 발치 수정
//   MINDS (고대 사원) : 금빛 사암 블록 글자(줄눈·새긴 문양) · 뒤에서 떠오르는 태양 원반 · 꼭대기 이끼와 늘어진 덩굴 · 계단 받침 · 굴러와 멈춘 돌
//   SOULS (사막 기지) : 슬래브 세리프 사암 글자 · 옅은 지층 · O 속 노란 수정 · 양옆 모래에서 솟은 노란 수정 무리 · 발치 모래 둔덕
// 단위: 글자 높이 10. drawMapTitle(g, mapId, cx, cy, capH, { reveal(i) → 0..1, t(초) }) — (cx, cy) = 글자 묶음 가운데.
// 등장 방식도 맵마다 다르다: SPACE = 오른쪽에서 미끄러져 들어옴 · ALGAMOTO = 흙에서 솟아오르며 유리가 차오르고, 다 서면 덩굴·선인장이 자라고 유리에 빛이 지나감 · SOULS = 모래 속에서 솟아올라 살짝 내려앉고, 다 서면 금빛이 지나감.
// 색은 전부 토큰(--ttl-*, --logo-outline).
import { colors, withAlpha } from './palette.js';
import { drawGlyph } from '../minigames/templeGlyphs.js';

const TEXT = { ship: 'SPACE', greenhouse: 'ALGAMOTO', desert: 'SOULS', canyon: 'FALAISE', temple: 'MINDS' };
const LABEL = { canyon: 'POWER FALAISE' };
export const mapTitleText = (id) => LABEL[id] ?? TEXT[id] ?? TEXT.ship;
const kindOf = (id) => (TEXT[id] ? id : 'ship');

/* ───── 글자 도형 ───── */
const SPACE_G = {
  S: { w: 9, outer: [[1.2, 0], [9, 0], [9, 2.4], [2.6, 2.4], [2.6, 3.8], [7.8, 3.8], [9, 5], [9, 8.8], [7.8, 10], [0, 10], [0, 7.6], [6.4, 7.6], [6.4, 6.2], [1.2, 6.2], [0, 5], [0, 1.2]] },
  P: { w: 9, outer: [[0, 0], [7.8, 0], [9, 1.2], [9, 5.2], [7.8, 6.4], [2.6, 6.4], [2.6, 10], [0, 10]], holes: [[[2.6, 2.3], [6.4, 2.3], [6.4, 4.1], [2.6, 4.1]]] },
  A: { w: 9, outer: [[2.2, 0], [6.8, 0], [9, 2.2], [9, 10], [6.4, 10], [6.4, 7.4], [2.6, 7.4], [2.6, 10], [0, 10], [0, 2.2]], holes: [[[2.6, 2.4], [6.4, 2.4], [6.4, 5.1], [2.6, 5.1]]] },
  C: { w: 9, outer: [[1.2, 0], [9, 0], [9, 2.4], [2.6, 2.4], [2.6, 7.6], [9, 7.6], [9, 10], [1.2, 10], [0, 8.8], [0, 1.2]] },
  E: { w: 9, outer: [[0, 0], [9, 0], [9, 2.4], [2.6, 2.4], [2.6, 3.8], [7.4, 3.8], [7.4, 6.2], [2.6, 6.2], [2.6, 7.6], [9, 7.6], [9, 10], [0, 10]] },
};
const O_HOLE = [[3.3, 2.2], [5.7, 2.2], [6.7, 3.2], [6.7, 6.8], [5.7, 7.8], [3.3, 7.8], [2.3, 6.8], [2.3, 3.2]];
const ALG_G = {
  A: { w: 9.4, outer: [[3.2, 0], [6.2, 0], [8.8, 8.4], [9.4, 8.6], [9.4, 10], [6, 10], [6, 8.6], [6.5, 8.4], [6.1, 7.1], [3.3, 7.1], [2.9, 8.4], [3.4, 8.6], [3.4, 10], [0, 10], [0, 8.6], [0.6, 8.4]],
    holes: [[[4.7, 2.5], [5.6, 5.3], [3.8, 5.3]]] },
  L: { w: 7.6, outer: [[0, 0], [4, 0], [4, 1.6], [3.1, 1.8], [3.1, 7.9], [5.9, 7.9], [6.1, 6.6], [7.6, 6.6], [7.6, 10], [0, 10], [0, 8.4], [0.8, 8.2], [0.8, 1.8], [0, 1.6]] },
  G: { w: 9, outer: [[2.2, 0], [7.2, 0], [8.6, 1.2], [8.6, 3.4], [6.6, 3.4], [6.2, 2.2], [3.2, 2.2], [2.4, 3], [2.4, 7], [3.2, 7.8], [6, 7.8], [6.4, 7.2], [6.4, 6.2], [4.8, 6.2], [4.8, 4.6], [9, 4.6], [9, 8.6], [7.6, 10], [2.2, 10], [0, 7.8], [0, 2.2]] },
  M: { w: 9.2, outer: [[0, 0], [3, 0], [4.6, 3.6], [6.2, 0], [9.2, 0], [9.2, 1.4], [8.4, 1.6], [8.4, 8.4], [9.2, 8.6], [9.2, 10], [5.8, 10], [5.8, 8.6], [6.4, 8.4], [6.4, 4.8], [5.2, 7.4], [4, 7.4], [2.8, 4.8], [2.8, 8.4], [3.4, 8.6], [3.4, 10], [0, 10], [0, 8.6], [0.8, 8.4], [0.8, 1.6], [0, 1.4]] },
  O: { w: 9, outer: [[2.4, 0], [6.6, 0], [9, 2.4], [9, 7.6], [6.6, 10], [2.4, 10], [0, 7.6], [0, 2.4]], holes: [O_HOLE], gem: O_HOLE },
  T: { w: 8.6, outer: [[0, 0], [8.6, 0], [8.6, 3], [7.2, 3], [6.9, 1.9], [5.4, 1.9], [5.4, 8.2], [6.4, 8.4], [6.4, 10], [2.2, 10], [2.2, 8.4], [3.2, 8.2], [3.2, 1.9], [1.7, 1.9], [1.4, 3], [0, 3]] },
};
const MINDS_G = {
  M: { w: 9.2, outer: [[0, 0], [3, 0], [4.6, 3.6], [6.2, 0], [9.2, 0], [9.2, 1.4], [8.4, 1.6], [8.4, 8.4], [9.2, 8.6], [9.2, 10], [5.8, 10], [5.8, 8.6], [6.4, 8.4], [6.4, 4.8], [5.2, 7.4], [4, 7.4], [2.8, 4.8], [2.8, 8.4], [3.4, 8.6], [3.4, 10], [0, 10], [0, 8.6], [0.8, 8.4], [0.8, 1.6], [0, 1.4]] },
  I: { w: 5, outer: [[0, 0], [5, 0], [5, 1.6], [3.7, 1.8], [3.7, 8.2], [5, 8.4], [5, 10], [0, 10], [0, 8.4], [1.3, 8.2], [1.3, 1.8], [0, 1.6]] },
  N: { w: 9, outer: [[0, 0], [3, 0], [6.4, 5.6], [6.4, 1.8], [5.6, 1.6], [5.6, 0], [9, 0], [9, 1.6], [8.4, 1.8], [8.4, 10], [6.4, 10], [2.6, 4], [2.6, 8.2], [3.4, 8.4], [3.4, 10], [0, 10], [0, 8.4], [0.6, 8.2], [0.6, 1.8], [0, 1.6]] },
  D: { w: 9.2, outer: [[0, 0], [6, 0], [8.6, 1.6], [9.2, 5], [8.6, 8.4], [6, 10], [0, 10], [0, 8.4], [0.8, 8.2], [0.8, 1.8], [0, 1.6]],
    holes: [[[3, 2.2], [5.4, 2.2], [6.6, 3.4], [6.8, 5], [6.6, 6.6], [5.4, 7.8], [3, 7.8]]] },
  S: { w: 8.6, outer: [[1.6, 0], [8.4, 0], [8.4, 3], [6.8, 3], [6.6, 2.1], [3, 2.1], [2.6, 2.6], [3, 3.2], [7.4, 4.2], [8.6, 5.4], [8.6, 8.4], [7, 10], [0.2, 10], [0.2, 7], [1.8, 7], [2, 7.9], [5.8, 7.9], [6.2, 7.3], [5.8, 6.8], [1.4, 5.8], [0.2, 4.6], [0.2, 1.4]] },
};

// SOULS(사막, 10.19): MINDS의 S·사암 결 그대로, O는 노란 수정이 박히는 구멍, U·L은 같은 슬래브 세리프
const SOULS_G = {
  S: MINDS_G.S,
  O: ALG_G.O,
  U: { w: 9, outer: [[0, 0], [3.4, 0], [3.4, 1.6], [2.6, 1.8], [2.6, 7], [3.4, 7.8], [5.6, 7.8], [6.4, 7], [6.4, 1.8], [5.6, 1.6], [5.6, 0], [9, 0], [9, 1.6], [8.4, 1.8], [8.4, 7.6], [6.8, 10], [2.2, 10], [0.6, 7.6], [0.6, 1.8], [0, 1.6]] },
  L: ALG_G.L,
};

// FALAISE: 깎아 낸 바위 글자(모서리가 비스듬히 떨어져 나감)
const PF_G = {
  F: { w: 7.6, outer: [[0, 0.6], [0.6, 0], [7.6, 0], [7.2, 2.3], [2.7, 2.3], [2.7, 4], [6.3, 4], [5.9, 6.1], [2.7, 6.1], [2.7, 10], [0, 10]] },
  A: { w: 9, outer: [[3, 0], [6, 0], [9, 10], [6.2, 10], [5.7, 8], [3.3, 8], [2.8, 10], [0, 10]], holes: [[[4.5, 3], [5.3, 6], [3.7, 6]]] },
  L: { w: 7.2, outer: [[0, 0], [2.7, 0], [2.7, 7.6], [7.2, 7.6], [6.8, 10], [0.5, 10], [0, 9.5]] },
  I: { w: 2.8, outer: [[0, 0.4], [0.4, 0], [2.8, 0], [2.8, 9.4], [2.3, 10], [0, 10]] },
  S: { w: 8, outer: [[1, 0], [8, 0], [7.6, 2.3], [2.7, 2.3], [2.7, 3.8], [7, 3.8], [8, 4.8], [8, 9], [7, 10], [0, 10], [0.4, 7.7], [5.3, 7.7], [5.3, 6.2], [1, 6.2], [0, 5.2], [0, 1]] },
  E: { w: 7.6, outer: [[0, 0], [7.6, 0], [7.2, 2.3], [2.7, 2.3], [2.7, 3.9], [6.4, 3.9], [6.1, 6.1], [2.7, 6.1], [2.7, 7.7], [7.6, 7.7], [7.6, 10], [0, 10]] },
};
const PF_SPLIT = 2, PF_CHASM = 4.4; // L 뒤가 협곡(단위 폭)
const GAP = { ship: 1.3, greenhouse: 0.8, desert: 0.9, canyon: 1.1, temple: 1.0 };
const DEPTH = { ship: { x: 0.55, y: 1.0 }, greenhouse: { x: 0.45, y: 1.1 }, desert: { x: 0.5, y: 1.35 }, canyon: { x: 0.45, y: 1.2 }, temple: { x: 0.55, y: 1.3 } };
const GLYPHS = { ship: SPACE_G, greenhouse: ALG_G, desert: SOULS_G, canyon: PF_G, temple: MINDS_G };

const LAYOUTS = {};
function layoutOf(kind) {
  if (LAYOUTS[kind]) return LAYOUTS[kind];
  const set = GLYPHS[kind];
  let x = 0;
  const items = [...TEXT[kind]].map((ch, i) => { const at = { ch, i, x, g: set[ch] }; x += set[ch].w + GAP[kind] + (kind === 'canyon' && i === PF_SPLIT ? PF_CHASM : 0); return at; });
  const W = x - GAP[kind];
  // 장식까지 포함한 상자(단위) — 글자 묶음 가운데 기준으로 그릴 때 크기 계산용
  const box = kind === 'ship' ? { x0: -5, y0: -1.2, x1: W + 3.2, y1: 12 }
    : kind === 'canyon' ? { x0: -4.2, y0: -6.6, x1: W + 4.2, y1: 15.4 }
      : kind === 'greenhouse' ? { x0: -4.8, y0: -2.2, x1: W + 4.6, y1: 13 }
        : kind === 'temple' ? { x0: -4.4, y0: -4.6, x1: W + 5.6, y1: 13.4 }
        : { x0: -4.4, y0: -2.4, x1: W + 4.4, y1: 12.8 };
  return (LAYOUTS[kind] = { items, W, box });
}
/** 장식 포함 상자 크기(글자 높이 1 기준 배수) — 캔버스 크기 잡기용 */
export function mapTitleAspect(id) { const { box } = layoutOf(kindOf(id)); return (box.x1 - box.x0) / (box.y1 - box.y0); }
/** 글자 높이 capH일 때 장식 포함 전체 높이(px) */
export function mapTitleHeight(id, capH) { const { box } = layoutOf(kindOf(id)); return ((box.y1 - box.y0) / 10) * capH; }

/* ───── 공용 도형 ───── */
function trace(g, pts, ox, oy, k) { pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](ox + x * k, oy + y * k)); g.closePath(); }
function polyPath(g, gl, ox, oy, k) { g.beginPath(); trace(g, gl.outer, ox, oy, k); for (const h of gl.holes ?? []) trace(g, h, ox, oy, k); }
/** 두께: 테두리(어떤 배경에서도 떠 보이게) → 뒤에서 앞으로 같은 도형을 겹쳐 칠한 옆면 */
function extrudePoly(g, gl, ox, oy, k, dx, dy, side, sideDark, outline) {
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy)));
  g.strokeStyle = outline; g.lineWidth = Math.max(2, k * 0.85); g.lineJoin = 'round';
  for (let s = 0; s <= steps; s += Math.max(1, steps >> 2)) { polyPath(g, gl, ox + (dx * s) / steps, oy + (dy * s) / steps, k); g.stroke(); }
  polyPath(g, gl, ox + dx, oy + dy, k); g.stroke();
  for (let s = steps; s >= 1; s--) { polyPath(g, gl, ox + (dx * s) / steps, oy + (dy * s) / steps, k); g.fillStyle = s > steps / 2 ? sideDark : side; g.fill('evenodd'); }
}
const ease = (p) => 1 - (1 - Math.max(0, Math.min(1, p))) ** 3;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ───── SPACE ───── */
function drawSpace(g, ox, oy, k, C, reveal, t) {
  const { items, W } = layoutOf('ship');
  const dp = DEPTH.ship, dx = dp.x * k, dy = dp.y * k;
  const all = clamp01(Math.min(...items.map((a) => reveal(a.i))));
  const first = clamp01(reveal(0));
  // 궤도 고리(뒤 반) — 글자보다 먼저
  const ocx = ox + (W / 2) * k, ocy = oy + 5.6 * k, rx = (W / 2 + 2.6) * k, ry = 3.3 * k, rot = -0.07;
  const orbit = (a0, a1) => { g.beginPath(); g.ellipse(ocx, ocy, rx, ry, rot, a0, a1); };
  g.globalAlpha = all;
  g.strokeStyle = C.logoOutline; g.lineWidth = 0.75 * k; orbit(Math.PI, Math.PI * 2); g.stroke();
  g.strokeStyle = C.ttlSpaceLine; g.lineWidth = 0.3 * k; orbit(Math.PI, Math.PI * 2); g.stroke();
  // 왼쪽 속도선 3줄 — 끝으로 갈수록 옅게
  g.globalAlpha = first;
  for (const [yy, len] of [[2.6, 4.2], [5, 5.4], [7.4, 3.4]]) {
    for (let s = 0; s < 6; s++) {
      g.globalAlpha = first * (0.15 + (s / 6) * 0.7);
      g.fillStyle = C.ttlSpaceLine;
      g.fillRect(ox + (-1 - len + (len * s) / 6) * k, oy + (yy - 0.14) * k, (len / 6) * k * 0.8, 0.28 * k);
    }
  }
  g.globalAlpha = 1;
  for (const a of items) {
    const p = clamp01(reveal(a.i)); if (p <= 0) continue;
    const e = ease(p);
    const lx = ox + a.x * k + (1 - e) * 22 * k, ly = oy;
    // 들어오는 동안 뒤에 남는 꼬리 줄
    if (p < 1) { g.globalAlpha = (1 - e) * 0.8; g.fillStyle = C.ttlSpaceLine; g.fillRect(lx + a.g.w * k, ly + 4.7 * k, (1 - e) * 18 * k, 0.6 * k); }
    g.globalAlpha = Math.min(1, p * 1.6);
    extrudePoly(g, a.g, lx, ly, k, dx, dy, C.ttlSpaceSide, C.ttlSpaceSideDark, C.logoOutline);
    const grad = g.createLinearGradient(0, ly, 0, ly + 10 * k);
    grad.addColorStop(0, C.ttlSpaceHi); grad.addColorStop(0.5, C.ttlSpace); grad.addColorStop(1, C.ttlSpaceLo);
    polyPath(g, a.g, lx, ly, k); g.fillStyle = grad; g.fill('evenodd');
    g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
    // 스텐실 이음새(가운데 가로 홈) + 윗면 청록 테두리선 + 비스듬한 광택
    g.fillStyle = C.logoOutline; g.fillRect(lx - k, ly + 4.72 * k, (a.g.w + 2) * k, 0.5 * k);
    g.fillStyle = C.ttlSpaceLine; g.fillRect(lx - k, ly + 0.35 * k, (a.g.w + 2) * k, 0.32 * k);
    g.fillStyle = C.logoShine; g.globalAlpha *= 0.6;
    g.beginPath(); g.moveTo(lx + 1 * k, ly + 10 * k); g.lineTo(lx + 3.2 * k, ly); g.lineTo(lx + 4.4 * k, ly); g.lineTo(lx + 2.2 * k, ly + 10 * k); g.fill();
    g.restore();
    // 작은 창(리벳 대신 동그란 현창) — 글자 아래쪽 판에 하나씩
    g.fillStyle = C.ttlSpaceSideDark; g.beginPath(); g.arc(lx + 1.3 * k, ly + 8.7 * k, 0.42 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.ttlSpaceLine; g.beginPath(); g.arc(lx + 1.2 * k, ly + 8.6 * k, 0.2 * k, 0, Math.PI * 2); g.fill();
  }
  // 궤도 고리(앞 반) + 위성 + 항법등
  g.globalAlpha = all;
  g.strokeStyle = C.logoOutline; g.lineWidth = 0.75 * k; orbit(0, Math.PI); g.stroke();
  g.strokeStyle = C.ttlSpaceLine; g.lineWidth = 0.3 * k; orbit(0, Math.PI); g.stroke();
  const sa = (t * 0.5) % (Math.PI * 2);
  const sx = ocx + rx * Math.cos(sa) * Math.cos(rot) - ry * Math.sin(sa) * Math.sin(rot);
  const sy = ocy + rx * Math.cos(sa) * Math.sin(rot) + ry * Math.sin(sa) * Math.cos(rot);
  if (Math.sin(sa) > 0 || all < 1) { // 앞쪽에 있을 때만(뒤쪽은 글자에 가려짐 — 간단히 앞 반에서만 그림)
    g.fillStyle = C.logoOutline; g.fillRect(sx - 0.7 * k, sy - 0.45 * k, 1.4 * k, 0.9 * k);
    g.fillStyle = C.ttlSpaceHi; g.fillRect(sx - 0.5 * k, sy - 0.28 * k, 1 * k, 0.56 * k);
  }
  g.fillStyle = C.ttlSpaceNavL; g.beginPath(); g.arc(ocx - rx * Math.cos(rot), ocy - rx * Math.sin(rot), 0.42 * k, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.ttlSpaceNavR; g.beginPath(); g.arc(ocx + rx * Math.cos(rot), ocy + rx * Math.sin(rot), 0.42 * k, 0, Math.PI * 2); g.fill();
  // 오른쪽 위 반짝 별(네 갈래, 천천히 커졌다 작아짐 — 깜빡임 아님)
  const tw = 0.75 + 0.25 * Math.sin(t * 1.3);
  const bx = ox + (W + 1.4) * k, by = oy - 0.2 * k, r = 1.2 * k * tw;
  g.fillStyle = C.ttlSpaceHi;
  g.beginPath(); g.moveTo(bx, by - r); g.lineTo(bx + r * 0.2, by - r * 0.2); g.lineTo(bx + r, by); g.lineTo(bx + r * 0.2, by + r * 0.2);
  g.lineTo(bx, by + r); g.lineTo(bx - r * 0.2, by + r * 0.2); g.lineTo(bx - r, by); g.lineTo(bx - r * 0.2, by - r * 0.2); g.closePath(); g.fill();
  g.globalAlpha = 1;
}

/* ───── 공용: 잎 · 수정 · 선인장 · 풀 ───── */
function leaf(g, x, y, ang, size, C, k) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const L = size * k, Wd = L * 0.42;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -Wd, L, 0); g.quadraticCurveTo(L * 0.45, Wd, 0, 0); g.closePath();
  g.fillStyle = C.logoOutline; g.lineWidth = Math.max(1.5, k * 0.45); g.strokeStyle = C.logoOutline; g.stroke();
  g.fillStyle = C.ttlSoulLeaf; g.fill();
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, Wd, L, 0); g.quadraticCurveTo(L * 0.5, Wd * 0.2, 0, 0); g.fillStyle = C.ttlSoulLeafDark; g.fill();
  g.strokeStyle = C.ttlSoulVein; g.lineWidth = Math.max(1, k * 0.14); g.beginPath(); g.moveTo(L * 0.08, 0); g.lineTo(L * 0.85, 0); g.stroke();
  g.restore();
}
const algPal = (C) => ({ hi: C.ttlAlgCrystalHi, mid: C.ttlAlgCrystal, lo: C.ttlAlgCrystalLo, deep: C.ttlAlgCrystalDeep });
const mindsPal = (C) => ({ hi: C.ttlMindsCrystalHi, mid: C.ttlMindsCrystal, lo: C.ttlMindsCrystalLo, deep: C.ttlMindsCrystalDeep });
/** 구멍 속 보석: 구멍 다각형을 가운데에서 부채꼴 면으로 나눠 면마다 명암 + 반짝 선 */
function gem(g, pts, lx, ly, k, C, pal) {
  const P = (q) => [lx + q[0] * k, ly + q[1] * k];
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  const c = P([cx - 0.3, cy - 0.3]);
  const fills = [pal.hi, pal.mid, pal.lo, pal.deep];
  pts.forEach((q, i) => {
    const q2 = pts[(i + 1) % pts.length];
    g.beginPath(); g.moveTo(...c); g.lineTo(...P(q)); g.lineTo(...P(q2)); g.closePath();
    g.fillStyle = fills[(i + (i > pts.length / 2 ? 1 : 0)) % 4]; g.fill();
  });
  g.strokeStyle = pal.hi; g.lineWidth = Math.max(1, 0.12 * k); g.globalAlpha = 0.6;
  for (let i = 0; i < pts.length; i += 2) { g.beginPath(); g.moveTo(...c); g.lineTo(...P(pts[i])); g.stroke(); }
  g.globalAlpha = 1;
  g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(1, 0.3 * k);
  g.beginPath(); trace(g, pts, lx, ly, k); g.stroke();
}
/** 글자 위를 비스듬히 지나가는 빛 한 줄기(period초마다 한 번, 깜빡임 아님) */
function sweepLight(g, a, lx, ly, k, W, t, period, col, alpha) {
  const sweep = ((t % period) / 1.4) * (W + 8) - 4;
  const rel = sweep - a.x;
  if (rel <= -3 || rel >= a.g.w + 3) return;
  g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
  const sx = lx + rel * k;
  const gr = g.createLinearGradient(sx - 1.6 * k, 0, sx + 1.6 * k, 0);
  gr.addColorStop(0, withAlpha(col, 0)); gr.addColorStop(0.5, col); gr.addColorStop(1, withAlpha(col, 0));
  g.globalAlpha = alpha; g.fillStyle = gr;
  g.beginPath(); g.moveTo(sx - 1.2 * k, ly - k); g.lineTo(sx + 2.2 * k, ly - k); g.lineTo(sx + 0.6 * k, ly + 11 * k); g.lineTo(sx - 2.8 * k, ly + 11 * k); g.fill();
  g.restore();
}
/** 수정 결정 하나(육각 기둥 + 뾰족한 머리): 밑 (x, y), 높이 h, 폭 w, 기울기 lean — 면마다 명암 */
function crystal(g, x, y, h, w, lean, C, k, a = 1, pal = algPal(C)) {
  if (h <= 0) return;
  const tip = [x + lean * h, y - h], sh = h * 0.72;
  const L = [x - w / 2 + lean * sh * 0.2, y - sh], R = [x + w / 2 + lean * sh * 0.2, y - sh], M = [x + w * 0.08 + lean * sh * 0.2, y - sh * 1.02];
  g.globalAlpha = a;
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(...L); g.lineTo(...tip); g.lineTo(...R); g.lineTo(x + w / 2, y); g.closePath();
  g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(1.5, 0.45 * k); g.stroke();
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(...L); g.lineTo(...tip); g.lineTo(...M); g.lineTo(x + w * 0.08, y); g.closePath();
  g.fillStyle = pal.mid; g.fill();
  g.beginPath(); g.moveTo(x + w * 0.08, y); g.lineTo(...M); g.lineTo(...tip); g.lineTo(...R); g.lineTo(x + w / 2, y); g.closePath();
  g.fillStyle = pal.lo; g.fill();
  g.beginPath(); g.moveTo(...L); g.lineTo(...tip); g.lineTo(...M); g.closePath();
  g.fillStyle = pal.hi; g.fill();
  g.strokeStyle = pal.hi; g.lineWidth = Math.max(1, 0.12 * k); g.globalAlpha = a * 0.8;
  g.beginPath(); g.moveTo(x - w * 0.22, y - h * 0.1); g.lineTo(x - w * 0.22 + lean * sh * 0.2, y - sh * 0.9); g.stroke();
  g.globalAlpha = 1;
}
/** 사와로 선인장: 밑 (x, y), 높이 h(단위) — 둥근 줄기 + 위로 굽은 팔 두 개 + 가시 점 + 꼭대기 꽃 */
function cactus(g, x, y, h, C, k, grow, t) {
  if (grow <= 0) return;
  const H = h * grow, wv = Math.sin(t * 0.8) * 0.04; // 아주 살짝 흔들림
  g.save(); g.translate(x, y); g.rotate(wv * grow); g.lineCap = 'round';
  const trunk = (p) => { p.moveTo(0, 0); p.lineTo(0, -H * k); };
  const armL = (p) => { p.moveTo(0, -H * 0.42 * k); p.lineTo(-1.5 * k, -H * 0.42 * k); p.quadraticCurveTo(-2.1 * k, -H * 0.42 * k, -2.1 * k, -H * 0.55 * k); p.lineTo(-2.1 * k, -H * 0.74 * k); };
  const armR = (p) => { p.moveTo(0, -H * 0.56 * k); p.lineTo(1.4 * k, -H * 0.56 * k); p.quadraticCurveTo(2 * k, -H * 0.56 * k, 2 * k, -H * 0.68 * k); p.lineTo(2 * k, -H * 0.86 * k); };
  const parts = grow > 0.55 ? [trunk, armL, armR] : [trunk];
  for (const [w, c] of [[2.3, C.logoOutline], [1.7, C.ttlAlgCactusDark], [1.25, C.ttlAlgCactus]]) {
    g.strokeStyle = c; g.lineWidth = w * k;
    for (const f of parts) { g.beginPath(); f(g); g.stroke(); }
  }
  g.strokeStyle = C.ttlAlgCactusHi; g.lineWidth = 0.3 * k; // 세로 골(밝은 줄)
  g.beginPath(); g.moveTo(-0.25 * k, -0.3 * k); g.lineTo(-0.25 * k, -(H - 0.4) * k); g.stroke();
  g.fillStyle = C.ttlAlgSpine;
  for (let yy = 0.8; yy < H - 0.4; yy += 1.1) for (const sx of [-0.55, 0.5]) g.fillRect((sx - 0.07) * k, -(yy + (sx > 0 ? 0.5 : 0)) * k, 0.14 * k, 0.14 * k);
  if (grow >= 1) { // 꼭대기 꽃
    g.fillStyle = C.ttlAlgBloom;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 0.32 * k, -H * k - 0.25 * k + Math.sin(a) * 0.32 * k, 0.26 * k, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}
/** 풀 한 포기(가는 잎 몇 장) */
function tuft(g, x, y, h, C, k, a, t) {
  if (a <= 0) return;
  g.globalAlpha = a; g.lineCap = 'round';
  for (const [dx, lean, hh] of [[-0.35, -0.5, 0.75], [0, 0.1, 1], [0.32, 0.55, 0.8], [0.12, -0.15, 0.6]]) {
    const sway = Math.sin(t * 1.3 + x * 0.01 + dx * 3) * 0.12;
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(1.5, 0.42 * k);
    const path = () => { g.beginPath(); g.moveTo(x + dx * k, y); g.quadraticCurveTo(x + (dx + (lean + sway) * 0.3) * k, y - h * hh * 0.6 * k, x + (dx + lean + sway) * k, y - h * hh * k); };
    path(); g.stroke();
    g.strokeStyle = hh > 0.9 ? C.ttlAlgCactusHi : C.ttlAlgCactus; g.lineWidth = Math.max(1, 0.2 * k); path(); g.stroke();
  }
  g.globalAlpha = 1;
}
/** 솟아오름: 아래에서 위로 + 살짝 넘쳤다가 내려앉음(ease-out back) */
const riseE = (p) => (p < 1 ? 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2 : 1);

/* ───── SOULS (사막 기지 — 10.19 전엔 MINDS, 그림은 같다) ───── */
// 사암 글자가 모래에서 솟아오름 · 옅은 지층 두 줄 · O 속 노란 수정 · 양옆 모래에서 솟은 노란 수정 무리 · 다 서면 금빛이 한 줄기 지나감
function drawSouls(g, ox, oy, k, C, reveal, t) {
  const { items, W } = layoutOf('desert');
  const dp = DEPTH.desert, dx = dp.x * k, dy = dp.y * k;
  const pal = mindsPal(C);
  const all = clamp01(Math.min(...items.map((a) => reveal(a.i))));
  const after = clamp01((reveal(items.length - 1) - 1) * 2.2);
  const base = oy + 10 * k + dy;
  const cg = clamp01(reveal(0) * 1.2) * 0.35 + after * 0.65;
  // 왼쪽 수정 무리(글자 뒤)
  crystal(g, ox - 3.4 * k, base + 0.5 * k, 4.2 * cg * k, 1.4 * k, -0.34, C, k, 1, pal);
  crystal(g, ox - 1.9 * k, base + 0.4 * k, 7.6 * cg * k, 1.9 * k, 0.05, C, k, 1, pal);
  crystal(g, ox - 0.6 * k, base + 0.6 * k, 3 * cg * k, 1 * k, 0.4, C, k, 1, pal);
  // 오른쪽 수정 무리(늦게 솟음)
  const cr = ease(after);
  crystal(g, ox + (W + 0.7) * k, base + 0.6 * k, 3.6 * cr * k, 1.2 * k, -0.38, C, k, 1, pal);
  crystal(g, ox + (W + 2.1) * k, base + 0.4 * k, 6.2 * cr * k, 1.7 * k, 0.12, C, k, 1, pal);
  crystal(g, ox + (W + 3.3) * k, base + 0.6 * k, 2.6 * cr * k, 0.9 * k, 0.45, C, k, 1, pal);
  for (const a of items) {
    const p = clamp01(reveal(a.i)); if (p <= 0) continue;
    const lx = ox + a.x * k, ly = oy + (1 - riseE(p)) * 11 * k;
    g.save();
    g.beginPath(); g.rect(lx - 3 * k, oy - 4 * k, (a.g.w + 6) * k, base - oy + 4.6 * k); g.clip(); // 모래 아래는 안 보임
    extrudePoly(g, a.g, lx, ly, k, dx, dy, C.ttlMindsSide, C.ttlMindsSideDark, C.logoOutline);
    const grad = g.createLinearGradient(0, ly, 0, ly + 10 * k);
    grad.addColorStop(0, C.ttlMindsHi); grad.addColorStop(0.45, C.ttlMinds); grad.addColorStop(1, C.ttlMindsLo);
    polyPath(g, a.g, lx, ly, k); g.fillStyle = grad; g.fill('evenodd');
    g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
    g.strokeStyle = C.ttlMindsStrata; g.lineWidth = Math.max(1, 0.22 * k);
    for (const yy of [4.1 + (a.i % 2) * 0.4, 7.2 - (a.i % 3) * 0.3]) {
      g.beginPath();
      for (let x = -0.5; x <= a.g.w + 0.5; x += 0.5) g.lineTo(lx + x * k, ly + (yy + Math.sin(x * 1.1 + a.i * 2) * 0.12) * k);
      g.stroke();
    }
    g.fillStyle = C.logoShine; g.globalAlpha = 0.6; g.fillRect(lx - k, ly, (a.g.w + 2) * k, 0.34 * k); g.globalAlpha = 1;
    g.restore();
    for (const h of a.g.holes ?? []) gem(g, h, lx, ly, k, C, pal); // O 속 노란 수정
    if (after >= 1) sweepLight(g, a, lx, ly, k, W, t, 4.5, pal.hi, 0.34);
    g.restore();
    if (p < 1) { // 솟는 동안 어깨에서 흘러내리는 모래
      seed = 3 + a.i * 13;
      g.fillStyle = C.ttlMindsSand;
      for (let s2 = 0; s2 < 8; s2++) {
        const sx = lx + rnd() * a.g.w * k, fall = ((t * 3 + rnd()) % 1) * (base - ly);
        g.globalAlpha = (1 - p) * 0.8; g.fillRect(sx, ly + fall, 0.22 * k, 0.22 * k);
      }
      g.globalAlpha = 1;
    }
  }
  // 발치 모래 둔덕
  g.globalAlpha = all > 0 ? Math.max(0.6, all) : clamp01(reveal(0)) * 0.6;
  g.beginPath(); g.moveTo(ox - 4.2 * k, base + 0.8 * k);
  for (const a of items) {
    const x0 = ox + (a.x - 0.4) * k, x1 = ox + (a.x + a.g.w + 0.4) * k, h = (0.8 + (a.i % 3) * 0.2) * k;
    g.quadraticCurveTo(x0 + (x1 - x0) * 0.3, base - h, x0 + (x1 - x0) * 0.6, base - h * 0.4);
    g.quadraticCurveTo(x1, base + 0.2 * k, x1, base + 0.4 * k);
  }
  g.lineTo(ox + (W + 4.2) * k, base + 0.8 * k); g.lineTo(ox + (W + 4.2) * k, base + 1.6 * k); g.lineTo(ox - 4.2 * k, base + 1.6 * k); g.closePath();
  g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.55 * k); g.stroke();
  g.fillStyle = C.ttlMindsSand; g.fill();
  g.strokeStyle = C.ttlMindsSandDark; g.lineWidth = Math.max(1, 0.16 * k);
  g.beginPath();
  for (let x = -4; x <= W + 4; x += 0.5) g.lineTo(ox + x * k, base + (1.05 + Math.sin(x * 1.4 + t * 0.4) * 0.09) * k);
  g.stroke();
  g.globalAlpha = 1;
  // 수정 반짝 점(천천히, 1Hz 이하)
  seed = 41;
  for (let i = 0; i < 4; i++) {
    const x = ox + (i < 2 ? -2.6 + rnd() * 2 : W + 1 + rnd() * 2.4) * k, y = base - (2 + rnd() * 4) * cg * k;
    const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9);
    g.globalAlpha = after * tw * 0.9; g.fillStyle = pal.hi;
    g.beginPath(); g.moveTo(x, y - 0.7 * k); g.lineTo(x + 0.15 * k, y); g.lineTo(x, y + 0.7 * k); g.lineTo(x - 0.15 * k, y); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x - 0.7 * k, y); g.lineTo(x, y - 0.15 * k); g.lineTo(x + 0.7 * k, y); g.lineTo(x, y + 0.15 * k); g.closePath(); g.fill();
  }
  // 바람에 날리는 모래(적게)
  seed = 99;
  g.fillStyle = C.ttlMindsSand;
  for (let i = 0; i < 8; i++) {
    const y = oy + (4 + rnd() * 7) * k, sp = 0.6 + rnd();
    const x = ox + (((t * sp * 4 + rnd() * 20) % (W + 8)) - 4) * k;
    g.globalAlpha = all * 0.55; g.fillRect(x, y, 0.45 * k, 0.14 * k);
  }
  g.globalAlpha = 1;
}

/* ───── MINDS (고대 사원) ───── */
// 돌 블록 글자가 위에서 쿵 떨어져 자리 잡고(먼지) → 뒤에서 태양 원반이 떠오르고 → 이끼가 덮이고 덩굴이 늘어지고 → 오른쪽에서 돌이 굴러와 멈춘다
const dropE = (p) => (p < 1 ? 1 - (1 - p) ** 3 * (1 + 2.4 * p) : 1); // 끝에 살짝 튀었다 앉음
function drawMinds(g, ox, oy, k, C, reveal, t) {
  const { items, W } = layoutOf('temple');
  const dp = DEPTH.temple, dx = dp.x * k, dy = dp.y * k;
  const first = clamp01(reveal(0));
  const after = clamp01((reveal(items.length - 1) - 1) * 1.6);
  const base = oy + 10 * k + dy;
  // 태양 원반(글자 뒤): 떠오름 + 천천히 도는 빛살
  const sunA = ease(after);
  if (first > 0) {
    const scx = ox + (W / 2) * k, scy = oy + (6 - 7.2 * sunA) * k, sr = 4.6 * k;
    g.globalAlpha = Math.max(first * 0.5, sunA);
    g.save(); g.translate(scx, scy); g.rotate(t * 0.08);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, L = (i % 2 ? 6.4 : 7.6) * k;
      g.fillStyle = i % 2 ? C.ttlTpSunDark : C.ttlTpSun;
      g.beginPath(); g.moveTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + 0.1) * sr, Math.sin(a + 0.1) * sr); g.lineTo(Math.cos(a - 0.1) * sr, Math.sin(a - 0.1) * sr); g.closePath(); g.fill();
    }
    g.restore();
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.5 * k);
    g.beginPath(); g.arc(scx, scy, sr, 0, Math.PI * 2); g.fillStyle = C.ttlTpSun; g.fill(); g.stroke();
    g.strokeStyle = C.ttlTpSunDark; g.lineWidth = Math.max(1, 0.3 * k);
    g.beginPath(); g.arc(scx, scy, sr * 0.72, 0, Math.PI * 2); g.stroke();
    drawGlyph(g, 2, scx, scy, sr * 0.9, C.ttlTpSunDark, { width: Math.max(1, 0.35 * k) });
    g.globalAlpha = 1;
  }
  // 계단 받침(두 단)
  g.globalAlpha = Math.max(first, after);
  for (const [i, inset] of [[0, 0], [1, 1.6]]) {
    const y0 = base + (0.2 + (1 - i) * 1.4) * k - 1.4 * k;
    const x0 = ox - (3.8 - inset) * k, x1 = ox + (W + 3.8 - inset) * k;
    g.fillStyle = C.ttlTpSide; g.fillRect(x0, y0 + 0.9 * k, x1 - x0, 0.7 * k);
    g.fillStyle = C.ttlTpLo; g.fillRect(x0, y0, x1 - x0, 0.9 * k);
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(1.5, 0.3 * k); g.strokeRect(x0, y0, x1 - x0, 1.6 * k);
    g.fillStyle = C.ttlTpSeam; for (let x = x0 + 2.4 * k; x < x1; x += 3.2 * k) g.fillRect(x + (i ? 1.6 * k : 0), y0, Math.max(1, 0.14 * k), 1.6 * k);
  }
  g.globalAlpha = 1;
  for (const a of items) {
    const p = clamp01(reveal(a.i)); if (p <= 0) continue;
    const lx = ox + a.x * k, ly = oy - (1 - dropE(p)) * 13 * k;
    g.globalAlpha = clamp01(p * 4);
    extrudePoly(g, a.g, lx, ly, k, dx, dy, C.ttlTpSide, C.ttlTpSideDark, C.logoOutline);
    const grad = g.createLinearGradient(0, ly, 0, ly + 10 * k);
    grad.addColorStop(0, C.ttlTpHi); grad.addColorStop(0.5, C.ttlTp); grad.addColorStop(1, C.ttlTpLo);
    polyPath(g, a.g, lx, ly, k); g.fillStyle = grad; g.fill('evenodd');
    g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
    // 블록 줄눈(가로 두 줄 + 엇갈린 세로)
    g.fillStyle = C.ttlTpSeam;
    for (const yy of [3.3, 6.7]) g.fillRect(lx - k, ly + yy * k, (a.g.w + 2) * k, Math.max(1, 0.18 * k));
    for (let r = 0; r < 3; r++) for (let x = (r % 2 ? 1.6 : 3.4); x < a.g.w; x += 3.6) g.fillRect(lx + x * k, ly + r * 3.35 * k, Math.max(1, 0.16 * k), 3.35 * k);
    // 새긴 문양 하나(아래 블록)
    drawGlyph(g, (a.i * 3 + 1) % 8, lx + (a.g.w / 2) * k, ly + 8.35 * k, 1.9 * k, C.ttlTpCarve, { width: Math.max(1, 0.24 * k) });
    g.fillStyle = C.logoShine; g.globalAlpha *= 0.55; g.fillRect(lx - k, ly, (a.g.w + 2) * k, 0.34 * k);
    g.restore();
    g.globalAlpha = 1;
    // 쿵 떨어진 순간 먼지
    const land = reveal(a.i) - 1;
    if (land > -0.05 && land < 0.5) {
      const q = clamp01(land / 0.5);
      g.fillStyle = C.ttlTpHi; g.globalAlpha = (1 - q) * 0.55;
      for (const sgn of [-1, 1]) { g.beginPath(); g.ellipse(lx + (a.g.w / 2 + sgn * (a.g.w / 2 + q * 2.2)) * k, base - 0.6 * k, (0.8 + q * 1.4) * k, (0.4 + q * 0.4) * k, 0, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    }
    // 이끼(윗면) · 덩굴(M·N·D 오른쪽 위에서 늘어짐)
    if (after > 0 && p >= 1) {
      seed = 7 + a.i * 17;
      for (let i = 0; i < 4; i++) {
        const mx = lx + (0.6 + rnd() * (a.g.w - 1.2)) * k, mw = (0.8 + rnd() * 1.4) * k * after;
        g.fillStyle = i % 2 ? C.ttlTpMoss : C.ttlTpMossDark;
        g.beginPath(); g.ellipse(mx, ly + 0.15 * k, mw, 0.42 * k * after, 0, Math.PI, Math.PI * 2); g.fill();
      }
      if (a.i % 2 === 0) {
        const vx = lx + (a.g.w - 1.2 - (a.i % 3)) * k, len = (3 + (a.i % 3) * 1.6) * k * ease(after);
        g.strokeStyle = C.ttlTpMossDark; g.lineWidth = Math.max(1, 0.24 * k);
        g.beginPath(); g.moveTo(vx, ly); g.bezierCurveTo(vx + 0.6 * k, ly + len * 0.35, vx - 0.5 * k + Math.sin(t * 0.9 + a.i) * 0.2 * k, ly + len * 0.7, vx + 0.2 * k, ly + len); g.stroke();
        for (let j = 1; j <= 3; j++) {
          const yy = ly + (len * j) / 3.4;
          g.fillStyle = j % 2 ? C.ttlTpMoss : C.ttlTpMossDark;
          g.beginPath(); g.ellipse(vx + (j % 2 ? 0.55 : -0.55) * k, yy, 0.55 * k, 0.32 * k, j % 2 ? 0.6 : -0.6, 0, Math.PI * 2); g.fill();
        }
      }
    }
  }
  // 굴러와 멈춘 돌(오른쪽 계단 위)
  if (after > 0) {
    const R = 2.1 * k, q = ease(clamp01((after - 0.25) / 0.75));
    const bx = ox + (W + 13 - 10 * q) * k, by = base - R - 1.2 * k;
    const rot = -(1 - q) * 10 * k / R;
    g.globalAlpha = clamp01(q * 3);
    g.fillStyle = withAlpha(C.logoOutline, 0.35); g.beginPath(); g.ellipse(bx + 0.4 * k, base - 1.1 * k, R, 0.4 * k, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.fillStyle = C.ttlTpBoulder; g.fill();
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.45 * k); g.stroke();
    g.save(); g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.clip();
    g.translate(bx, by); g.rotate(rot);
    g.strokeStyle = C.ttlTpBoulderLo; g.lineWidth = Math.max(1, 0.3 * k);
    g.beginPath(); g.ellipse(0, 0, R * 0.4, R, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-R, R * 0.2); g.lineTo(R, -R * 0.1); g.stroke();
    g.fillStyle = C.ttlTpSun; g.beginPath(); g.arc(R * 0.45, -R * 0.35, R * 0.16, 0, Math.PI * 2); g.fill();
    g.restore();
    g.globalAlpha = 1;
  }
  // 떠도는 금빛 먼지(천천히)
  seed = 77;
  for (let i = 0; i < 7; i++) {
    const x = ox + (-3 + rnd() * (W + 6)) * k, y0 = oy + (2 + rnd() * 8) * k;
    const y = y0 - ((t * 0.5 + rnd()) % 1) * 3 * k;
    g.globalAlpha = after * (0.4 + 0.3 * Math.sin(t * 1.3 + i)); g.fillStyle = C.ttlTpHi;
    g.fillRect(x, y, 0.28 * k, 0.28 * k);
  }
  g.globalAlpha = 1;
}

/* ───── ALGAMOTO (외계 온실) ───── */
// 온실 유리 글자: 초록 철 틀(옆면 두께) + 반투명 유리 면 + 창살(유리판 이음) + 반사 줄 · O 두 개 속 수정 · 왼쪽 흙에서 솟은 수정 기둥
// · 오른쪽 선인장 · 글자를 타고 오르는 덩굴 잎 · 흙 화단과 풀 · 유리에 맺힌 이슬 · 떠도는 포자. 흙에서 솟아오르고, 다 서면 유리에 빛이 지나감.
function drawAlgamoto(g, ox, oy, k, C, reveal, t) {
  const { items, W } = layoutOf('greenhouse');
  const dp = DEPTH.greenhouse, dx = dp.x * k, dy = dp.y * k;
  const pal = algPal(C);
  const all = clamp01(Math.min(...items.map((a) => reveal(a.i))));
  const last = items.length - 1;
  const after = clamp01((reveal(last) - 1) * 2.2);
  const base = oy + 10 * k + dy;
  const cg = clamp01(reveal(0) * 1.2) * 0.35 + after * 0.65;
  crystal(g, ox - 3.9 * k, base + 0.5 * k, 4.4 * cg * k, 1.4 * k, -0.32, C, k, 1, pal);
  crystal(g, ox - 2.3 * k, base + 0.4 * k, 8 * cg * k, 1.9 * k, 0.06, C, k, 1, pal);
  crystal(g, ox - 0.9 * k, base + 0.6 * k, 3.2 * cg * k, 1.05 * k, 0.38, C, k, 1, pal);
  for (const a of items) {
    const p = clamp01(reveal(a.i)); if (p <= 0) continue;
    const lx = ox + a.x * k, ly = oy + (1 - riseE(p)) * 11 * k;
    g.save();
    g.beginPath(); g.rect(lx - 3 * k, oy - 4 * k, (a.g.w + 6) * k, base - oy + 4.6 * k); g.clip(); // 흙 아래는 안 보임
    // 철 틀 두께는 유리 면 바로 뒤에는 칠하지 않는다(유리 너머로 뒤 배경이 비쳐 보이게) — 면 바깥 + 구멍 안만
    g.save(); g.beginPath(); g.rect(lx - 4 * k, oy - 6 * k, (a.g.w + 8) * k, 20 * k); trace(g, a.g.outer, lx, ly, k); for (const h of a.g.holes ?? []) trace(g, h, lx, ly, k); g.clip('evenodd');
    extrudePoly(g, a.g, lx, ly, k, dx, dy, C.ttlAlgFrame, C.ttlAlgFrameDark, C.logoOutline);
    g.restore();
    // 유리 면(뒤가 비쳐 보이는 반투명) — 솟는 동안 차오름
    const grad = g.createLinearGradient(0, ly, 0, ly + 10 * k);
    grad.addColorStop(0, C.ttlAlgGlassHi); grad.addColorStop(0.4, C.ttlAlgGlass); grad.addColorStop(1, C.ttlAlgGlassLo);
    polyPath(g, a.g, lx, ly, k); g.fillStyle = grad; g.globalAlpha = 0.35 + 0.65 * p; g.fill('evenodd'); g.globalAlpha = 1;
    g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
    // 창살: 가로 두 줄 + 세로(글자마다 조금씩 다른 자리)
    g.strokeStyle = C.ttlAlgFrame; g.lineWidth = Math.max(1, 0.26 * k);
    g.beginPath();
    for (const yy of [3.5, 6.9]) { g.moveTo(lx - k, ly + yy * k); g.lineTo(lx + (a.g.w + 1) * k, ly + yy * k); }
    for (let x = 2.3 + (a.i % 2) * 0.8; x < a.g.w - 0.8; x += 3.3) { g.moveTo(lx + x * k, ly); g.lineTo(lx + x * k, ly + 10 * k); }
    g.stroke();
    // 유리 반사 두 줄(비스듬히, 고정)
    g.strokeStyle = C.ttlAlgGlassHi; g.lineCap = 'round';
    g.globalAlpha = 0.8; g.lineWidth = Math.max(1, 0.4 * k);
    g.beginPath(); g.moveTo(lx + 0.9 * k, ly + 3 * k); g.lineTo(lx + 2.3 * k, ly + 0.9 * k); g.stroke();
    g.globalAlpha = 0.3; g.lineWidth = Math.max(1, 0.9 * k); // 넓고 옅은 반사 띠(오른쪽 아래)
    g.beginPath(); g.moveTo(lx + (a.g.w - 2.6) * k, ly + 9.2 * k); g.lineTo(lx + (a.g.w - 0.6) * k, ly + 6 * k); g.stroke();
    g.globalAlpha = 0.35; g.lineWidth = Math.max(1, 0.18 * k);
    g.beginPath(); g.moveTo(lx + 1.2 * k, ly + 4.6 * k); g.lineTo(lx + 3.4 * k, ly + 1.3 * k); g.stroke();
    g.globalAlpha = 1;
    g.restore();
    // 철 틀 테두리
    polyPath(g, a.g, lx, ly, k); g.strokeStyle = C.ttlAlgFrame; g.lineWidth = Math.max(1.5, 0.5 * k); g.stroke();
    polyPath(g, a.g, lx, ly, k); g.strokeStyle = C.ttlAlgFrameHi; g.lineWidth = Math.max(1, 0.12 * k); g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1;
    if (a.g.gem) gem(g, a.g.gem, lx, ly, k, C, pal); // O 속 수정
    if (after >= 1) sweepLight(g, a, lx, ly, k, W, t, 5, C.ttlAlgCrystalHi, 0.4);
    g.restore();
    // 유리에 맺힌 이슬(다 선 뒤, 천천히 반짝)
    if (after > 0) {
      seed = 11 + a.i * 7;
      for (let d = 0; d < 2; d++) {
        const ex = lx + (0.8 + rnd() * (a.g.w - 1.6)) * k, ey = ly + (2 + rnd() * 6) * k;
        g.globalAlpha = after * (0.55 + 0.35 * Math.sin(t * 1.6 + a.i + d * 2));
        g.fillStyle = C.ttlSoulDew; g.beginPath(); g.arc(ex, ey, 0.26 * k, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  // 덩굴: 첫 글자 A 왼쪽과 가운데 M을 타고 오르는 잎(다 선 뒤 자람)
  const vineAt = [[0, 0.5, 1], [3, 0.6, -1], [last, items[last].g.w - 0.4, 1]];
  for (const [ii, vx, side] of vineAt) {
    const a = items[ii]; if (!a) continue;
    const gr = ease(after * 1.4 - (ii === last ? 0.3 : 0));
    if (gr <= 0) continue;
    const x0 = ox + (a.x + vx) * k, top = 9.6 - 7 * gr;
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(1.5, 0.5 * k); g.lineCap = 'round';
    const vine = () => { g.beginPath(); g.moveTo(x0, base); for (let y = 10; y >= top; y -= 0.4) g.lineTo(x0 + Math.sin(y * 1.3 + ii) * 0.45 * k, oy + y * k); };
    vine(); g.stroke();
    g.strokeStyle = C.ttlSoulLeaf; g.lineWidth = Math.max(1, 0.24 * k); vine(); g.stroke();
    for (let y = 9; y > top + 0.4; y -= 1.6) {
      const sw = Math.sin(t * 1.2 + y) * 0.08;
      leaf(g, x0 + Math.sin(y * 1.3 + ii) * 0.45 * k, oy + y * k, (Math.round(y) % 2 ? -1 : 1) * side * 0.7 + (side < 0 ? Math.PI : 0) + sw, 1.15, C, k);
    }
  }
  // 오른쪽 선인장
  cactus(g, ox + (W + 2.4) * k, base + 0.5 * k, 8.6, C, k, ease(after), t);
  // 흙 화단(이끼 윗줄)
  g.globalAlpha = all > 0 ? Math.max(0.6, all) : clamp01(reveal(0)) * 0.6;
  g.beginPath(); g.moveTo(ox - 4.6 * k, base + 0.5 * k);
  for (let x = -4.6; x <= W + 4.6; x += 0.8) g.lineTo(ox + x * k, base + (0.35 + Math.sin(x * 0.9) * 0.18) * k);
  g.lineTo(ox + (W + 4.6) * k, base + 1.8 * k); g.lineTo(ox - 4.6 * k, base + 1.8 * k); g.closePath();
  g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.55 * k); g.stroke();
  g.fillStyle = C.ttlAlgSoil; g.fill();
  g.strokeStyle = C.ttlAlgMoss; g.lineWidth = Math.max(1, 0.3 * k);
  g.beginPath();
  for (let x = -4.4; x <= W + 4.4; x += 0.8) g.lineTo(ox + x * k, base + (0.4 + Math.sin(x * 0.9) * 0.18) * k);
  g.stroke();
  seed = 23; g.fillStyle = C.ttlAlgSoilDark;
  for (let i = 0; i < 18; i++) g.fillRect(ox + (-4 + rnd() * (W + 8)) * k, base + (0.9 + rnd() * 0.7) * k, 0.3 * k, 0.2 * k);
  g.globalAlpha = 1;
  // 풀 포기
  const ga = clamp01(after * 1.5);
  for (const [i, off] of [[1, -0.7], [2, 9.3], [4, -0.6], [5, 9.2], [6, 8.8]]) { const a = items[i]; if (a) tuft(g, ox + (a.x + off) * k, base + 0.4 * k, 1.5, C, k, ga, t); }
  // 떠도는 포자(적게, 천천히 위로)
  seed = 57; g.fillStyle = C.ttlSoulSpore;
  for (let i = 0; i < 7; i++) {
    const x = ox + (-3 + rnd() * (W + 6)) * k, sp = 0.3 + rnd() * 0.4, ph = (t * sp + rnd()) % 1;
    const y = base - ph * 12 * k;
    g.globalAlpha = all * 0.5 * Math.sin(ph * Math.PI);
    g.beginPath(); g.arc(x + Math.sin(t + i) * 0.4 * k, y, 0.2 * k, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

/* ───── POWER FALAISE ───── */
// 작은 POWER: 굵은 선으로 그린 스텐실 글자(단위 높이 10, 폭 7)
const POWER_G = {
  P: (p) => { p.moveTo(0, 10); p.lineTo(0, 0); p.lineTo(6, 0); p.lineTo(7, 1); p.lineTo(7, 4); p.lineTo(6, 5); p.lineTo(0, 5); },
  O: (p) => { p.moveTo(1, 0); p.lineTo(6, 0); p.lineTo(7, 1); p.lineTo(7, 9); p.lineTo(6, 10); p.lineTo(1, 10); p.lineTo(0, 9); p.lineTo(0, 1); p.closePath(); },
  W: (p) => { p.moveTo(0, 0); p.lineTo(1.7, 10); p.lineTo(3.5, 4); p.lineTo(5.3, 10); p.lineTo(7, 0); },
  E: (p) => { p.moveTo(7, 0); p.lineTo(0, 0); p.lineTo(0, 10); p.lineTo(7, 10); p.moveTo(0, 5); p.lineTo(5, 5); },
  R: (p) => { p.moveTo(0, 10); p.lineTo(0, 0); p.lineTo(6, 0); p.lineTo(7, 1); p.lineTo(7, 4); p.lineTo(6, 5); p.lineTo(0, 5); p.moveTo(3.6, 5); p.lineTo(7, 10); },
};
/** 케이블 위의 점: 왼쪽 기둥(ax, ay) → 오른쪽(bx, by), 가운데가 sag만큼 처짐 */
const cablePt = (ax, ay, bx, by, sag, u) => [ax + (bx - ax) * u, ay + (by - ay) * u + sag * 4 * u * (1 - u)];
function drawFalaise(g, ox, oy, k, C, reveal, t) {
  const { items, W } = layoutOf('canyon');
  const dp = DEPTH.canyon, dx = dp.x * k, dy = dp.y * k;
  const all = clamp01(Math.min(...items.map((a) => reveal(a.i))));
  const last = items.length - 1;
  const after = clamp01((reveal(last) - 1) * 2); // 글자가 다 선 뒤 0 → 1 (케이블·POWER·곤돌라)
  const base = oy + 10 * k + dy; // 바위 바닥선
  const gapL = items[PF_SPLIT].x + items[PF_SPLIT].g.w + 0.4, gapR = items[PF_SPLIT + 1].x - 0.4; // 협곡 양끝(단위)
  const gx0 = ox + gapL * k, gx1 = ox + gapR * k, gmid = (gx0 + gx1) / 2;
  // 케이블(글자 뒤): 양끝 철탑 꼭대기 사이, 왼쪽부터 그어짐
  const ax = ox - 2.9 * k, bx = ox + (W + 2.9) * k, ay = oy - 1.6 * k, by = oy - 1.6 * k, sag = 3.4 * k;
  const ca = clamp01(after * 1.6);
  if (ca > 0) {
    for (const [w, c] of [[0.5, C.logoOutline], [0.22, C.ttlPfCable]]) {
      for (const off of [0, 0.55 * k]) {
        g.strokeStyle = c; g.lineWidth = Math.max(1, w * k); g.beginPath();
        for (let u = 0; u <= ca + 1e-6; u += 0.02) { const [x, y] = cablePt(ax, ay + off, bx, by + off, sag, Math.min(u, ca)); g.lineTo(x, y); }
        g.stroke();
      }
    }
  }
  // 철탑 둘(글자 뒤, 바깥 끝)
  const ta = clamp01(reveal(0) * 1.4);
  if (ta > 0) {
    g.globalAlpha = ta;
    for (const px of [ax, bx]) {
      g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.75 * k); g.lineCap = 'round';
      const legs = () => { g.beginPath(); g.moveTo(px - 0.9 * k, base); g.lineTo(px, ay); g.lineTo(px + 0.9 * k, base); g.moveTo(px - 0.6 * k, base - 3 * k); g.lineTo(px + 0.45 * k, base - 7 * k); g.moveTo(px + 0.6 * k, base - 3 * k); g.lineTo(px - 0.45 * k, base - 7 * k); };
      legs(); g.stroke();
      g.strokeStyle = C.ttlPfSide; g.lineWidth = Math.max(1, 0.3 * k); legs(); g.stroke();
      g.fillStyle = C.logoOutline; g.fillRect(px - 0.9 * k, ay - 0.5 * k, 1.8 * k, 0.9 * k);
      g.fillStyle = C.ttlPfPowerLo; g.fillRect(px - 0.7 * k, ay - 0.35 * k, 1.4 * k, 0.6 * k);
      g.fillStyle = C.ttlPfPower; g.beginPath(); g.arc(px, ay - 1.1 * k, 0.38 * k, 0, Math.PI * 2); g.fill(); // 표시등(켜짐)
    }
    g.globalAlpha = 1;
  }
  // 바위 땅 + 가운데 협곡(V자로 깊게 갈라짐)
  g.globalAlpha = Math.max(clamp01(reveal(0) * 2), all);
  const floor = (x0, x1, edgeIn) => {
    g.beginPath(); g.moveTo(x0, base - 0.2 * k); g.lineTo(x1, base - 0.2 * k); g.lineTo(x1 + edgeIn * k, base + 4.6 * k); g.lineTo(x0, base + 4.6 * k); g.closePath();
  };
  // 협곡 안쪽(깊은 어둠 → 아래로 갈수록 더 어둡게)
  const cg = g.createLinearGradient(0, base, 0, base + 4.8 * k);
  cg.addColorStop(0, C.ttlPfSide); cg.addColorStop(1, C.ttlPfSideDark);
  g.beginPath(); g.moveTo(gx0 - 0.6 * k, base - 0.2 * k); g.lineTo(gx1 + 0.6 * k, base - 0.2 * k); g.lineTo(gmid + 0.3 * k, base + 4.8 * k); g.lineTo(gmid - 0.3 * k, base + 4.8 * k); g.closePath();
  g.fillStyle = cg; g.fill();
  for (const [x0, x1, e] of [[ox - 4.2 * k, gx0 - 0.6 * k, 1.4], [gx1 + 0.6 * k, ox + (W + 4.2) * k, 0]]) {
    if (e) floor(x0, x1, e); else { g.beginPath(); g.moveTo(x0, base - 0.2 * k); g.lineTo(x1, base - 0.2 * k); g.lineTo(x1, base + 4.6 * k); g.lineTo(x0 - 1.4 * k, base + 4.6 * k); g.closePath(); }
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.5 * k); g.stroke();
    g.fillStyle = C.ttlPfSide; g.fill();
    g.fillStyle = C.ttlPfLo; g.fillRect(Math.min(x0, x1), base - 0.2 * k, Math.abs(x1 - x0), 0.5 * k); // 윗면
    g.strokeStyle = C.ttlPfStrata; g.lineWidth = Math.max(1, 0.2 * k);
    for (const yy of [1.4, 2.6, 3.7]) { g.beginPath(); g.moveTo(Math.min(x0, x1) + 0.4 * k, base + yy * k); g.lineTo(Math.max(x0, x1) - 0.4 * k, base + (yy + 0.15) * k); g.stroke(); }
  }
  g.globalAlpha = 1;
  // 글자: 왼쪽 절반은 왼쪽에서, 오른쪽 절반은 오른쪽에서 밀려와 협곡을 사이에 두고 선다
  for (const a of items) {
    const p = clamp01(reveal(a.i)); if (p <= 0) continue;
    const e = ease(p), dir = a.i <= PF_SPLIT ? -1 : 1;
    const lx = ox + (a.x + dir * (1 - e) * 9) * k, ly = oy;
    g.save(); g.globalAlpha = clamp01(p * 2.5);
    extrudePoly(g, a.g, lx, ly, k, dx, dy, C.ttlPfSide, C.ttlPfSideDark, C.logoOutline);
    const grad = g.createLinearGradient(0, ly, 0, ly + 10 * k);
    grad.addColorStop(0, C.ttlPfHi); grad.addColorStop(0.42, C.ttlPf); grad.addColorStop(1, C.ttlPfLo);
    polyPath(g, a.g, lx, ly, k); g.fillStyle = grad; g.fill('evenodd');
    g.save(); polyPath(g, a.g, lx, ly, k); g.clip('evenodd');
    g.strokeStyle = C.ttlPfStrata; g.lineWidth = Math.max(1, 0.24 * k); // 비스듬한 지층
    for (const yy of [3.4 + (a.i % 2) * 0.5, 6.6 - (a.i % 3) * 0.3, 8.8]) {
      g.beginPath(); g.moveTo(lx - k, ly + (yy + 0.5) * k); g.lineTo(lx + (a.g.w + 1) * k, ly + (yy - 0.5) * k); g.stroke();
    }
    g.fillStyle = C.logoShine; g.globalAlpha = 0.55; g.fillRect(lx - k, ly, (a.g.w + 2) * k, 0.34 * k);
    g.restore();
    g.restore();
  }
  // 글자 발치의 작은 수정 무리(F 왼쪽·E 오른쪽)
  const cr = ease(after);
  crystal(g, ox - 0.9 * k, base + 0.1 * k, 2.6 * cr * k, 1 * k, -0.3, C, k);
  crystal(g, ox + (W + 0.9) * k, base + 0.1 * k, 3.4 * cr * k, 1.2 * k, 0.28, C, k);
  crystal(g, ox + (W + 2) * k, base + 0.2 * k, 1.8 * cr * k, 0.8 * k, 0.45, C, k);
  // 곤돌라: 협곡 위 케이블에 매달려 천천히 오가며 살짝 흔들림
  if (after >= 1) {
    const u0 = ((gx0 + gx1) / 2 - ax) / (bx - ax);
    const u = u0 + Math.sin(t * 0.5) * 0.018;
    const [cx, cy] = cablePt(ax, ay, bx, by, sag, u);
    const sw = Math.sin(t * 1.3) * 0.06;
    g.save(); g.translate(cx, cy); g.rotate(sw);
    g.strokeStyle = C.logoOutline; g.lineWidth = Math.max(2, 0.4 * k);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 1.6 * k); g.stroke(); // 매단 팔
    g.fillStyle = C.logoOutline; g.beginPath(); g.arc(0, 0, 0.45 * k, 0, Math.PI * 2); g.fill();
    const bw = 3.8 * k, bh = 2.7 * k, by0 = 1.6 * k;
    g.fillStyle = C.logoOutline; g.fillRect(-bw / 2 - 0.25 * k, by0 - 0.25 * k, bw + 0.5 * k, bh + 0.5 * k);
    g.fillStyle = C.ttlPfGondola; g.fillRect(-bw / 2, by0, bw, bh);
    g.fillStyle = C.ttlPfPowerLo; g.fillRect(-bw / 2, by0 + bh * 0.72, bw, bh * 0.28);
    g.fillStyle = C.ttlPfSideDark; g.fillRect(-bw / 2 + 0.35 * k, by0 + 0.35 * k, bw - 0.7 * k, bh * 0.36); // 창
    g.fillStyle = C.ttlPfHi; g.globalAlpha = 0.5; g.fillRect(-bw / 2 + 0.35 * k, by0 + 0.35 * k, 0.5 * k, bh * 0.36); g.globalAlpha = 1;
    g.restore();
  }
  // POWER: 위쪽 가운데, 글자 하나씩 불이 들어오듯(밝기만 차오름)
  const ps = 0.42 * k, pw = 7 * 5 + 2.4 * 4, px0 = ox + (W / 2) * k - (pw / 2) * ps, py0 = oy - 6.4 * k;
  [...'POWER'].forEach((ch, i) => {
    const pa = clamp01(after * 2.2 - i * 0.22); if (pa <= 0) return;
    const x = px0 + i * (7 + 2.4) * ps;
    const path = () => { g.beginPath(); g.save(); g.translate(x, py0); g.scale(ps, ps); POWER_G[ch](g); g.restore(); };
    g.globalAlpha = pa; g.lineCap = 'square'; g.lineJoin = 'bevel';
    path(); g.strokeStyle = C.logoOutline; g.lineWidth = 3.4 * ps; g.stroke();
    path(); g.strokeStyle = pa < 1 ? C.ttlPfPowerLo : C.ttlPfPower; g.lineWidth = 1.9 * ps; g.stroke();
  });
  g.globalAlpha = 1; g.lineJoin = 'round';
  // 협곡에서 피어오르는 옅은 안개 몇 줄
  g.fillStyle = C.ttlPfHi;
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.25 + i * 0.25) % 1;
    g.globalAlpha = all * 0.18 * Math.sin(ph * Math.PI);
    g.fillRect(gmid - (0.6 + i * 0.25) * k, base + (4 - ph * 4.4) * k, (1.2 + i * 0.5) * k, 0.2 * k);
  }
  g.globalAlpha = 1;
}

/**
 * 맵 이름 로고. (cx, cy) = 글자 묶음 가운데, capH = 글자 높이(px).
 * opts.reveal(i) → 0..1 글자별 등장(없으면 전부 다 선 상태 — 1을 넘는 값은 '다 선 뒤' 장식(선인장·케이블 등)까지) · opts.t = 초(위성·포자·모래 같은 잔잔한 움직임)
 */
export function drawMapTitle(g, mapId, cx, cy, capH, opts = {}) {
  const kind = kindOf(mapId);
  const C = colors();
  const k = capH / 10;
  const { W } = layoutOf(kind);
  const ox = cx - (W / 2) * k, oy = cy - 5 * k;
  const reveal = opts.reveal ?? (() => 9);
  const t = opts.t ?? 0;
  g.save();
  g.lineJoin = 'round';
  if (kind === 'ship') drawSpace(g, ox, oy, k, C, reveal, t);
  else if (kind === 'greenhouse') drawAlgamoto(g, ox, oy, k, C, reveal, t);
  else if (kind === 'canyon') drawFalaise(g, ox, oy, k, C, reveal, t);
  else if (kind === 'temple') drawMinds(g, ox, oy, k, C, reveal, t);
  else drawSouls(g, ox, oy, k, C, reveal, t);
  g.restore();
}

/** 글자 i가 등장하기 시작하는 시각(ms) — 맵마다 리듬이 다르다 */
export function titleLetterDelay(mapId, i) { const kind = kindOf(mapId); return kind === 'ship' ? i * 90 : kind === 'greenhouse' ? i * 115 : kind === 'canyon' ? i * 110 : kind === 'temple' ? i * 170 : i * 150; }
export const TITLE_LETTER_DUR = { ship: 420, greenhouse: 600, desert: 600, canyon: 520, temple: 480 };
export const titleLetterCount = (mapId) => layoutOf(kindOf(mapId)).items.length;

/**
 * <canvas>에 맵 이름 로고를 붙인다(대기실). CSS 높이에 맞춰 폭을 정하고, 잔잔한 움직임을 그린다.
 * 반환 { setMap(id, {play}), destroy() } — 맵이 바뀌면 새 글자가 등장 연출로 다시 나온다.
 */
export function mountMapTitle(cv, { still = () => false } = {}) {
  const g = cv.getContext('2d');
  let mapId = 'ship', t0 = performance.now(), raf = 0, alive = true, playFrom = -1;
  const frame = (now) => {
    if (!alive) return;
    const cssH = cv.clientHeight || 48;
    const cssW = cssH * mapTitleAspect(mapId);
    if (Math.abs(parseFloat(cv.style.width || '0') - cssW) > 0.5) cv.style.width = `${cssW}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const Wp = Math.round(cssW * dpr), Hp = Math.round(cssH * dpr);
    if (cv.width !== Wp || cv.height !== Hp) { cv.width = Wp; cv.height = Hp; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, Wp, Hp);
    const { box } = layoutOf(kindOf(mapId));
    const capH = (Hp / (box.y1 - box.y0)) * 10, k = capH / 10;
    const { W } = layoutOf(kindOf(mapId));
    const cx = (-box.x0 + W / 2) * k, cy = (-box.y0 + 5) * k;
    const st = still();
    const ms = now - playFrom;
    const dur = TITLE_LETTER_DUR[kindOf(mapId)];
    const reveal = playFrom < 0 || st ? () => 9 : (i) => (ms - titleLetterDelay(mapId, i)) / dur;
    drawMapTitle(g, mapId, cx, cy, capH, { reveal, t: st ? 0 : (now - t0) / 1000 });
    if (!st) raf = requestAnimationFrame(frame);
  };
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); });
  ro.observe(cv);
  return {
    setMap(id, { play = true } = {}) {
      const changed = id !== mapId;
      mapId = id;
      if (changed && play) playFrom = performance.now();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    resume() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
