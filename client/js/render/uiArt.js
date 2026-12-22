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
    { d: 'M34 62 L46 62 L44 82 L32 82 Z', fill: 'iron', flat: true },
    { d: 'M16 40 L48 40 L80 20 L80 80 L48 60 L16 60 Z', fill: 'red' },
    { d: 'M86 30 Q94 50 86 70', fill: 'steelHi', stroke: 6 },
  ],

  // 사용: 집게손가락을 세운 손
  use: [
    { d: 'M24 52 Q24 44 32 44 L74 44 Q84 44 84 54 L84 72 Q84 92 62 92 L46 92 Q24 92 24 72 Z', fill: 'amberHi' },
    { d: 'M24 14 Q24 6 32 6 Q40 6 40 14 L40 56 L24 56 Z', fill: 'amberHi' },
    { d: 'M48 56 L48 46 M62 56 L62 46 M76 58 L76 50', fill: 'amber', stroke: 4 },
  ],


  // 넘기기: 폭탄 + 오른쪽 화살표
  pass: [
    { d: 'M30 30 Q34 16 46 16', fill: 'fuse', stroke: 5 },
    { d: circ(32, 60, 26), fill: 'bomb' },
    { d: circ(48, 15, 5), fill: 'amber', flat: true },
    { d: 'M60 52 L72 52 L72 42 L90 60 L72 78 L72 68 L60 68 Z', fill: 'amber' },
  ],

  // 칼
  blade: [
    { d: 'M34 60 L74 20 Q88 12 82 28 L42 68 Z', fill: 'steelHi' },
    { d: 'M26 56 L44 74', fill: 'iron', stroke: 8 },
    { d: 'M32 70 L16 86', fill: 'red', stroke: 14 },
  ],

  // 권총(옆모습, 총구 오른쪽)
  gun: [
    { d: 'M24 48 L46 48 L40 86 L18 86 Z', fill: 'iron', flat: true },
    { d: 'M12 26 L82 26 Q90 26 90 34 L90 42 Q90 50 82 50 L12 50 Z', fill: 'steel' },
    { d: circ(74, 38, 4), fill: 'red', flat: true },
  ],

  gunGold: [
    { d: 'M24 48 L46 48 L40 86 L18 86 Z', fill: 'amber', flat: true },
    { d: 'M12 26 L82 26 Q90 26 90 34 L90 42 Q90 50 82 50 L12 50 Z', fill: 'gold' },
    { d: circ(74, 38, 4), fill: 'red', flat: true },
  ],

  bomb: [
    { d: 'M56 30 Q62 12 78 14', fill: 'fuse', stroke: 5 },
    { d: circ(46, 60, 32), fill: 'bomb' },
    { d: circ(80, 14, 6), fill: 'amber', flat: true },
  ],

  // 벤트: 철판 틀 + 가로 살 세 개
  vent: [
    { d: 'M14 20 L86 20 L86 80 L14 80 Z', fill: 'steel' },
    { d: 'M28 36 L72 36 M28 50 L72 50 M28 64 L72 64', fill: 'ink', stroke: 6 },
  ],

  // 호루라기
  whistle: [
    { d: 'M18 40 L64 40', fill: 'yellow', stroke: 18 },
    { d: circ(62, 60, 22), fill: 'yellow' },
    { d: circ(18, 40, 7), fill: 'iron', flat: true },
  ],

  // 돋보기
  magnifier: [
    { d: 'M60 62 L84 86', fill: 'iron', stroke: 14 },
    { d: circ(42, 42, 30), fill: 'steel' },
    { d: circ(42, 42, 19), fill: 'tealHi' },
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
    { d: 'M10 50 Q50 4 90 50 Q50 96 10 50 Z', fill: 'pink' },
    { d: 'M24 50 Q50 24 76 50 Q50 76 24 50 Z', fill: 'ink', flat: true },
  ],

  // 감염: 초록 방울 + 거품
  biohazard: [
    { d: 'M50 10 Q84 46 84 64 Q84 92 50 92 Q16 92 16 64 Q16 46 50 10 Z', fill: 'green' },
  ],

  // 조준경(저격)
  scope: [
    { d: ring(50, 50, 36, 24), fill: 'red', rule: 'evenodd' },
    { d: 'M50 8 L50 30 M50 70 L50 92 M8 50 L30 50 M70 50 L92 50', fill: 'steelHi', stroke: 7 },
  ],

  dot: [{ d: circ(50, 50, 22), fill: 'steelHi' }],
};
export const hasArt = (id) => !!ART[id];

const pathCache = new Map();
const P = (d) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };

/** g에 그림 하나(px 크기 size, 왼쪽 위 x,y). 만화풍: 굵은 외곽 + 아래 두께 + 통통한 단색 면 + 하얀 윤기 하나 */
export function drawArt(g, id, x, y, size) {
  const parts = ART[id];
  if (!parts) return;
  const C = colors();
  const F = FILL(C);
  const k = size / 100;
  const out = 8, dep = 6, puff = 5; // puff = 면을 같은 색 선으로 부풀려 모서리를 둥글게
  g.save();
  g.translate(x, y); g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // ① 두께(아래로) + 외곽 — 한 번에 깔아서 조각 사이 틈이 없다
  g.strokeStyle = C.logoOutline; g.fillStyle = C.logoOutline;
  for (const dy of [dep, dep / 2, 0]) {
    g.save(); g.translate(0, dy);
    for (const p of parts) {
      g.lineWidth = (p.stroke ?? puff) + out * 2;
      g.stroke(P(p.d));
      if (!p.stroke) g.fill(P(p.d), p.rule ?? 'nonzero');
    }
    g.restore();
  }
  // ② 면(통통하게) + 윤기
  for (const p of parts) {
    const path = P(p.d);
    g.strokeStyle = F[p.fill]; g.fillStyle = F[p.fill];
    g.lineWidth = p.stroke ?? (p.rule === 'evenodd' ? 0 : puff);
    if (g.lineWidth) g.stroke(path);
    if (p.stroke) continue;
    g.fill(path, p.rule ?? 'nonzero');
    if (p.flat) continue;
    const [x0, y0, x1, y1] = bounds(p.d);
    const w = x1 - x0, h = y1 - y0;
    g.save(); g.clip(path, p.rule ?? 'nonzero');
    g.fillStyle = C.logoShine; g.globalAlpha = 0.9;
    g.beginPath(); g.ellipse(x0 + w * 0.3, y0 + h * 0.24, Math.max(3, w * 0.16), Math.max(2.5, h * 0.09), -0.5, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.restore();
}
// 경로 문자열의 좌표로 대충 상자(윤기 자리용) — 원(a 명령)은 중심·반지름으로
const bbCache = new Map();
function bounds(d) {
  let b = bbCache.get(d);
  if (b) return b;
  const c = d.match(/^M(-?[\d.]+) (-?[\d.]+)a([\d.]+)/);
  if (c) { const r = +c[3], cx = +c[1] + r, cy = +c[2]; b = [cx - r, cy - r, cx + r, cy + r]; }
  else {
    const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    b = [100, 100, 0, 0];
    for (let i = 0; i + 1 < n.length; i += 2) { b[0] = Math.min(b[0], n[i]); b[1] = Math.min(b[1], n[i + 1]); b[2] = Math.max(b[2], n[i]); b[3] = Math.max(b[3], n[i + 1]); }
  }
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
