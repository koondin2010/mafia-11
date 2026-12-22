// MAFIA 11 그린 인터페이스 그림 — 자주 보는 버튼(신고·사용·넘기기·능력)을 글씨(lettering.js)와 같은 그림체로.
// 그림체: 굵은 검은 외곽 + 아래로 살짝 뽑힌 두께 + 평평한 면 + 위쪽 밝은 띠(철판·스티커 느낌). 무엇인지 한눈에 알아보는 것이 우선 —
// 실루엣이 단순하고 크게, 세부는 두세 개만. 좌표는 100×100 상자(SVG path 문자열 → Path2D). 색은 토큰만(palette.colors()).
import { colors } from './palette.js';
import { letteringCanvas, layoutText } from './lettering.js';

const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const ring = (cx, cy, r1, r2) => circ(cx, cy, r1) + circ(cx, cy, r2);

// 색 이름 → 토큰
const FILL = (C) => ({
  steel: C.logoFace, steelHi: C.logoFaceHi, steelLo: C.logoFaceLo, iron: C.logoSide, ink: C.logoOutline,
  red: C.signRed, redLo: C.signRedLo, teal: C.signTeal, tealHi: C.signTealHi, yellow: C.signYellow, gold: C.gold,
  amber: C.logoNum, amberHi: C.logoNumHi, pink: C.signPink, pinkLo: C.signPinkLo, green: C.infect, bomb: C.bomb, fuse: C.bombFuse,
});

/* 그림 정의: [{ d, fill, rule?, flat? }] — 앞에서부터 차례로 칠한다. flat = 위 밝은 띠 없음(작은 조각) */
const ART = {
  // 신고: 확성기(입에 대는 쪽 왼쪽, 나팔 오른쪽) + 손잡이
  report: [
    { d: 'M34 62 L46 62 L44 84 L32 84 Z', fill: 'iron' },
    { d: 'M12 42 L24 42 L24 58 L12 58 Z', fill: 'steel', flat: true },
    { d: 'M24 38 L50 38 L82 18 L82 82 L50 62 L24 62 Z', fill: 'red' },
    { d: 'M78 14 L90 14 L90 86 L78 86 Z', fill: 'steel' },
  ],
  // 사용: 집게손가락을 세운 손
  use: [
    { d: 'M36 12 Q36 6 43 6 Q50 6 50 12 L50 52 L36 52 Z', fill: 'amberHi' },
    { d: 'M50 38 Q50 34 56 34 Q62 34 62 38 L62 52 L50 52 Z', fill: 'amberHi', flat: true },
    { d: 'M62 42 Q62 38 68 38 Q74 38 74 42 L74 54 L62 54 Z', fill: 'amberHi', flat: true },
    { d: 'M74 46 Q74 42 79 42 Q84 42 84 46 L84 58 L74 58 Z', fill: 'amberHi', flat: true },
    { d: 'M20 56 Q14 50 18 46 Q24 42 34 52 L36 52 L84 52 L84 76 Q84 92 66 92 L46 92 Q30 92 24 78 Z', fill: 'amberHi' },
  ],
  // 넘기기: 폭탄 + 오른쪽 화살표
  pass: [
    { d: 'M30 30 Q34 14 48 14', fill: 'fuse', stroke: 5 },
    { d: circ(32, 60, 26), fill: 'bomb' },
    { d: 'M24 30 L40 30 L40 38 L24 38 Z', fill: 'iron', flat: true },
    { d: circ(49, 13, 5), fill: 'amber', flat: true },
    { d: 'M58 52 L74 52 L74 40 L94 60 L74 80 L74 68 L58 68 Z', fill: 'amber' },
  ],
  // 칼
  blade: [
    { d: 'M30 62 L72 18 Q86 10 84 26 L42 74 Z', fill: 'steelHi' },
    { d: 'M24 56 L44 76 L38 82 L18 62 Z', fill: 'iron', flat: true },
    { d: 'M30 70 L14 86 Q10 90 14 94 L18 96 Q22 98 26 94 L40 80 Z', fill: 'red' },
  ],
  // 권총(옆모습, 총구 오른쪽)
  gun: [
    { d: 'M26 50 L46 50 L40 88 L18 88 Z', fill: 'iron' },
    { d: 'M44 54 L54 54 L54 66 Q48 72 42 66 Z', fill: 'iron', flat: true },
    { d: 'M12 28 L88 28 L88 50 L12 50 Z', fill: 'steel' },
    { d: 'M84 24 L92 24 L92 32 L84 32 Z', fill: 'steelLo', flat: true },
  ],
  gunGold: [
    { d: 'M26 50 L46 50 L40 88 L18 88 Z', fill: 'amber' },
    { d: 'M44 54 L54 54 L54 66 Q48 72 42 66 Z', fill: 'amber', flat: true },
    { d: 'M12 28 L88 28 L88 50 L12 50 Z', fill: 'gold' },
    { d: 'M84 24 L92 24 L92 32 L84 32 Z', fill: 'amber', flat: true },
  ],
  bomb: [
    { d: 'M58 28 Q64 10 80 12', fill: 'fuse', stroke: 5 },
    { d: circ(46, 58, 32), fill: 'bomb' },
    { d: 'M44 22 L64 22 L64 32 L44 32 Z', fill: 'iron', flat: true },
    { d: circ(82, 12, 6), fill: 'amber', flat: true },
  ],
  // 벤트: 철판 틀 + 가로 살 세 개
  vent: [
    { d: 'M10 18 L90 18 L90 82 L10 82 Z', fill: 'steel' },
    { d: 'M20 30 L80 30 L80 38 L20 38 Z', fill: 'ink', flat: true },
    { d: 'M20 46 L80 46 L80 54 L20 54 Z', fill: 'ink', flat: true },
    { d: 'M20 62 L80 62 L80 70 L20 70 Z', fill: 'ink', flat: true },
  ],
  // 호루라기
  whistle: [
    { d: ring(20, 40, 11, 5), fill: 'iron', rule: 'evenodd', flat: true },
    { d: 'M28 34 L70 34 L70 52 L28 52 Z', fill: 'yellow' },
    { d: circ(66, 60, 22), fill: 'yellow' },
    { d: 'M40 38 L54 38 L54 44 L40 44 Z', fill: 'ink', flat: true },
  ],
  // 돋보기
  magnifier: [
    { d: 'M58 64 L66 56 L90 80 L82 88 Z', fill: 'iron' },
    { d: circ(40, 40, 30), fill: 'steel' },
    { d: circ(40, 40, 20), fill: 'tealHi' },
  ],
  // 눈(추적)
  eyeTrack: [
    { d: 'M6 50 Q50 10 94 50 Q50 90 6 50 Z', fill: 'steelHi' },
    { d: circ(50, 50, 18), fill: 'pink' },
    { d: circ(50, 50, 8), fill: 'ink', flat: true },
  ],
  // 멀리 가리키는 화살표
  arrowFar: [
    { d: 'M14 78 L58 34 L48 24 L86 14 L76 52 L66 42 L22 86 Z', fill: 'amber' },
  ],
  // 유령 세기
  ghostCount: [
    { d: 'M20 88 L20 46 Q20 14 50 14 Q80 14 80 46 L80 88 L70 80 L60 88 L50 80 L40 88 L30 80 Z', fill: 'steelHi' },
    { d: circ(38, 46, 7), fill: 'ink', flat: true },
    { d: circ(62, 46, 7), fill: 'ink', flat: true },
  ],
  // 삼키기: 크게 벌린 입
  mouth: [
    { d: 'M8 50 Q50 0 92 50 Q50 100 8 50 Z', fill: 'pink' },
    { d: 'M20 50 Q50 18 80 50 Q50 82 20 50 Z', fill: 'ink', flat: true },
    { d: 'M34 30 L42 30 L40 40 L34 38 Z', fill: 'steelHi', flat: true },
    { d: 'M58 30 L66 30 L66 38 L60 40 Z', fill: 'steelHi', flat: true },
  ],
  // 감염: 초록 방울 + 거품
  biohazard: [
    { d: 'M48 8 Q50 8 52 10 Q82 46 82 64 Q82 92 50 92 Q18 92 18 64 Q18 46 48 8 Z', fill: 'green' },
    { d: circ(40, 66, 7), fill: 'ink', flat: true },
    { d: circ(60, 56, 5), fill: 'ink', flat: true },
  ],
  // 조준경(저격)
  scope: [
    { d: ring(50, 50, 38, 26), fill: 'red', rule: 'evenodd' },
    { d: 'M46 6 L54 6 L54 36 L46 36 Z M46 64 L54 64 L54 94 L46 94 Z M6 46 L36 46 L36 54 L6 54 Z M64 46 L94 46 L94 54 L64 54 Z', fill: 'steelHi', flat: true },
    { d: circ(50, 50, 4), fill: 'red', flat: true },
  ],
  dot: [{ d: circ(50, 50, 22), fill: 'steelHi' }],
};
export const hasArt = (id) => !!ART[id];

const pathCache = new Map();
const P = (d) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };

/** g에 그림 하나(px 크기 size, 왼쪽 위 x,y). 반투명 등은 호출 쪽 globalAlpha */
export function drawArt(g, id, x, y, size) {
  const parts = ART[id];
  if (!parts) return;
  const C = colors();
  const F = FILL(C);
  const k = size / 100;
  const out = 7, dep = 6;
  g.save();
  g.translate(x, y); g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // ① 두께(아래로) + 외곽 — 전체를 한 번에 먼저 깔아서 조각 사이 틈이 없다
  g.strokeStyle = C.logoOutline; g.fillStyle = C.logoOutline;
  for (const dy of [dep, dep / 2, 0]) {
    g.save(); g.translate(0, dy);
    for (const p of parts) {
      if (p.stroke) { g.lineWidth = p.stroke + out * 2; g.stroke(P(p.d)); continue; }
      g.lineWidth = out * 2; g.stroke(P(p.d)); g.fill(P(p.d), p.rule ?? 'nonzero');
    }
    g.restore();
  }
  // ② 면 + 위 밝은 띠 + 아래 그늘
  for (const p of parts) {
    const path = P(p.d);
    if (p.stroke) { g.strokeStyle = F[p.fill]; g.lineWidth = p.stroke; g.stroke(path); continue; }
    g.fillStyle = F[p.fill]; g.fill(path, p.rule ?? 'nonzero');
    if (p.flat) continue;
    g.save(); g.clip(path, p.rule ?? 'nonzero');
    const bb = bounds(p.d);
    g.globalAlpha = 0.42; g.fillStyle = C.logoShine; g.fillRect(0, bb[1], 100, (bb[3] - bb[1]) * 0.28);
    g.globalAlpha = 0.22; g.fillStyle = C.logoOutline; g.fillRect(0, bb[1] + (bb[3] - bb[1]) * 0.7, 100, 100);
    g.restore();
  }
  g.restore();
}
// 경로 문자열의 숫자로 대충 세로 범위(밝은 띠 높이용)
const bbCache = new Map();
function bounds(d) {
  let b = bbCache.get(d);
  if (b) return b;
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
  let y0 = 100, y1 = 0;
  // M/L/Q 좌표만 쌍으로 — 원(a 명령)은 상자 전체로
  if (/a/.test(d)) { y0 = 0; y1 = 100; } else for (let i = 1; i < n.length; i += 2) { y0 = Math.min(y0, n[i]); y1 = Math.max(y1, n[i]); }
  b = [0, y0, 100, y1];
  bbCache.set(d, b);
  return b;
}

/**
 * 버튼 얼굴 캔버스: 그림(있으면) + 아래 그린 글씨(label, 있으면). sizeCss = 캔버스 한 변(CSS px).
 * opts.word = 그림 대신 큰 글씨(KILL), opts.tone = 글씨 색, opts.small = 그림 + 작은 글씨
 */
export function faceCanvas({ art, label, word, tone = 'steel', sizeCss }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const S = Math.round(sizeCss * dpr);
  const cv = document.createElement('canvas');
  cv.className = 'art-face';
  cv.setAttribute('aria-hidden', 'true');
  cv.width = S; cv.height = S;
  cv.style.width = cv.style.height = `${sizeCss}px`;
  const g = cv.getContext('2d');
  const put = (text, cy, h) => {
    const em = layoutText(text).width;
    const size = Math.min(h, (S * 0.94) / (em + 0.3));
    const r = letteringCanvas(text, size, { tone, depth: 0.1 });
    g.drawImage(r.cv, (S - em * size) / 2 - r.ox, cy - size / 2 - r.oy);
  };
  if (word) { put(word, S * 0.5, S * 0.42); return cv; }
  const artS = label ? S * 0.62 : S * 0.82;
  if (art) drawArt(g, art, (S - artS) / 2, label ? S * 0.04 : (S - artS) / 2 - S * 0.02, artS);
  if (label) put(label, S * 0.8, S * 0.25);
  return cv;
}
