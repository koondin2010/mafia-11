// MAFIA 11 로고 — 글꼴이 아니라 직접 설계한 글자 도형을 Canvas로 그린다(에셋 없음).
// 우주선 선체에 붙은 철판 글자처럼: 모서리 깎인 블록 글자 + 아래로 뽑힌 두께(면마다 명암) + 윗면 광택 띠
// + 철판 이음새 · 리벳 · 긁힌 자국, "11"은 앰버 금속. "I" 윗머리의 작은 빨간 표시등이 하나 있다(누군가는 승무원이 아니다).
// 색은 전부 토큰(--logo-*). mountLogo(canvas)는 CSS 높이에 맞춰 DPR 해상도로 다시 그린다.
import { colors } from './palette.js';

/* 글자 도형 — 단위: 글자 높이 10. 바깥 윤곽(시계 방향)과 구멍. 모든 글자가 왼쪽 위·오른쪽 아래 모서리를 깎는다 */
const GLYPHS = {
  M: { w: 9.6, outer: [[0, 1.1], [1.1, 0], [2.8, 0], [4.8, 3.5], [6.8, 0], [8.5, 0], [9.6, 1.1], [9.6, 9], [8.6, 10], [7, 10], [7, 4.7], [5.6, 7.1], [4, 7.1], [2.6, 4.7], [2.6, 10], [0, 10]] },
  A: { w: 8.8, outer: [[0, 2.3], [2.3, 0], [6.5, 0], [8.8, 2.3], [8.8, 9], [7.8, 10], [6.2, 10], [6.2, 7.5], [2.6, 7.5], [2.6, 10], [0, 10]],
    holes: [[[2.6, 3], [3.4, 2.5], [5.4, 2.5], [6.2, 3], [6.2, 5.1], [2.6, 5.1]]] },
  F: { w: 7.4, outer: [[0, 1.1], [1.1, 0], [7.4, 0], [7.4, 2.5], [2.6, 2.5], [2.6, 4], [6.4, 4], [6.4, 6.4], [2.6, 6.4], [2.6, 10], [0, 10]] },
  I: { w: 2.6, outer: [[0, 1.1], [1.1, 0], [2.6, 0], [2.6, 9], [1.6, 10], [0, 10]] },
  1: { w: 4.4, outer: [[0, 3.5], [0, 1.8], [1.8, 0], [4.4, 0], [4.4, 9], [3.4, 10], [1.8, 10], [1.8, 3.5]] },
};
/** 등장 연출 시간(ms): 글자 i는 i*STEP(+11은 NUM_DELAY) 뒤부터 DUR 동안 올라오고, 표시등은 LAMP_AT에 켜진다 */
export const LOGO_PLAY = { STEP: 70, DUR: 480, NUM_DELAY: 90, LAMP_AT: 70 * 7 + 480 + 120 };
/** 글자 i가 거의 다 올라온(ease-out으로 95%) 시각 ms — 오프닝 글자 소리 자리 */
export const logoLandMs = (i) => i * LOGO_PLAY.STEP + (i >= 5 ? LOGO_PLAY.NUM_DELAY : 0) + LOGO_PLAY.DUR * 0.62;
const WORD = [['M', 0], ['A', 0], ['F', 0], ['I', 0], ['A', 0], ['1', 1], ['1', 1]]; // [글자, 숫자 색 여부]
const GAP = 1.15, SPACE = 2.3, NUM_GAP = 0.95;
const DEPTH = { x: 0.38, y: 1.25 }; // 두께 방향(오른쪽 아래) — 글자 높이 10 기준
const OUTLINE = 0.42; // 바깥 테두리 두께(단위)

// 글자 배치(왼쪽 x) — 한 번만 계산
const LAYOUT = (() => {
  let x = 0;
  return WORD.map(([ch, num], i) => {
    if (i === 5) x += SPACE - GAP; // "MAFIA" 와 "11" 사이
    else if (i === 6) x += NUM_GAP - GAP;
    const at = { ch, num: !!num, x, g: GLYPHS[ch] };
    x += GLYPHS[ch].w + GAP;
    return at;
  });
})();
const WORD_W = LAYOUT[LAYOUT.length - 1].x + LAYOUT[LAYOUT.length - 1].g.w;
/** 로고 전체 크기(글자 높이 1 기준 배수) — 테두리·두께 포함 */
export const LOGO_ASPECT = (WORD_W + DEPTH.x + OUTLINE * 2) / (10 + DEPTH.y + OUTLINE * 2);

const pip = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inGlyph = (gl, x, y) => pip(gl.outer, x, y) && !(gl.holes ?? []).some((h) => pip(h, x, y));
const area = (pts) => pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + (x * y2 - x2 * y); }, 0);

function tracePoly(g, pts, ox, oy, k) {
  pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](ox + x * k, oy + y * k));
  g.closePath();
}
function glyphPath(g, gl, ox, oy, k) {
  g.beginPath();
  tracePoly(g, gl.outer, ox, oy, k);
  for (const h of gl.holes ?? []) tracePoly(g, h, ox, oy, k);
}

let seedS = 1;
const rnd = () => ((seedS = (seedS * 16807) % 2147483647) / 2147483647);

/**
 * 로고를 그린다. (x, y) = 앞면 글자의 왼쪽 위, capH = 글자 높이(px).
 * opts.reveal(i) → 0..1 : 글자별 등장 진행(아래에서 올라오며 나타남). 없으면 전부 1.
 * opts.lamp 0..1 : "I"의 빨간 표시등 밝기(기본 1).
 */
export function drawLogo(g, x, y, capH, opts = {}) {
  const C = colors();
  const k = capH / 10;
  const dx = DEPTH.x * k, dy = DEPTH.y * k;
  const detail = capH >= 26; // 작은 크기에선 리벳·긁힘 생략
  const reveal = opts.reveal ?? (() => 1);
  const lamp = opts.lamp ?? 1;
  const items = LAYOUT.map((a, i) => {
    const p = Math.max(0, Math.min(1, reveal(i)));
    const e = 1 - (1 - p) ** 3;
    return { ...a, p, ox: x + a.x * k, oy: y + (1 - e) * capH * 0.35 };
  }).filter((a) => a.p > 0);

  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // ① 바깥 테두리(앞면 + 두께 실루엣) — 어떤 배경에서도 글자가 떠 보이게
  for (const a of items) {
    g.globalAlpha = a.p;
    g.strokeStyle = C.logoOutline; g.fillStyle = C.logoOutline; g.lineWidth = OUTLINE * 2 * k;
    for (const [ox, oy] of [[a.ox, a.oy], [a.ox + dx, a.oy + dy]]) {
      g.beginPath(); tracePoly(g, a.g.outer, ox, oy, k); g.stroke(); g.fill();
    }
    // 앞면과 뒷면 사이도 메운다(두께 띠 전체)
    g.beginPath();
    const n = a.g.outer.length;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = a.g.outer[i], [x2, y2] = a.g.outer[(i + 1) % n];
      g.moveTo(a.ox + x1 * k, a.oy + y1 * k); g.lineTo(a.ox + x2 * k, a.oy + y2 * k);
      g.lineTo(a.ox + x2 * k + dx, a.oy + y2 * k + dy); g.lineTo(a.ox + x1 * k + dx, a.oy + y1 * k + dy); g.closePath();
    }
    g.fill();
  }

  // ② 두께 옆면 — 앞을 향한 변만, 면 방향마다 명암(아래 면은 어둡게, 오른쪽 면은 중간)
  for (const a of items) {
    g.globalAlpha = a.p;
    const polys = [{ pts: a.g.outer, hole: false }, ...(a.g.holes ?? []).map((pts) => ({ pts, hole: true }))];
    const quads = [];
    for (const { pts, hole } of polys) {
      const cw = area(pts) > 0; // 화면 좌표(y 아래)에서 양수 = 시계 방향
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n];
        // 재료 바깥을 향한 법선: 시계 방향 윤곽의 바깥 = (dy, -dx). 구멍은 반대
        let nx = y2 - y1, ny = -(x2 - x1);
        if (!cw) { nx = -nx; ny = -ny; }
        if (hole) { nx = -nx; ny = -ny; }
        const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
        if (nx * DEPTH.x + ny * DEPTH.y <= 0.02) continue; // 두께 방향 반대쪽 면은 안 보임
        const shade = ny > 0.7 ? 0 : nx > 0.7 ? 1 : 2; // 0 아래 면 · 1 오른쪽 면 · 2 비스듬한 면
        quads.push({ x1, y1, x2, y2, shade, my: (y1 + y2) / 2 });
      }
    }
    quads.sort((p, q) => p.my - q.my);
    const cols = a.num ? [C.logoNumSideDark, C.logoNumSide, C.logoNumSide] : [C.logoSideDark, C.logoSide, C.logoSideMid];
    for (const q of quads) {
      g.fillStyle = cols[q.shade];
      g.beginPath();
      g.moveTo(a.ox + q.x1 * k, a.oy + q.y1 * k); g.lineTo(a.ox + q.x2 * k, a.oy + q.y2 * k);
      g.lineTo(a.ox + q.x2 * k + dx, a.oy + q.y2 * k + dy); g.lineTo(a.ox + q.x1 * k + dx, a.oy + q.y1 * k + dy);
      g.closePath(); g.fill();
      if (detail) { g.strokeStyle = C.logoOutline; g.globalAlpha = a.p * 0.35; g.lineWidth = 0.6; g.stroke(); g.globalAlpha = a.p; }
    }
  }

  // ③ 앞면 — 위가 밝은 금속(세로 명암) · 윗부분 광택 띠 · 이음새 · 리벳 · 긁힘 · 테두리 베벨
  for (const a of items) {
    g.globalAlpha = a.p;
    const top = a.oy, bot = a.oy + capH;
    const grad = g.createLinearGradient(0, top, 0, bot);
    if (a.num) { grad.addColorStop(0, C.logoNumHi); grad.addColorStop(0.55, C.logoNum); grad.addColorStop(1, C.logoNumLo); }
    else { grad.addColorStop(0, C.logoFaceHi); grad.addColorStop(0.55, C.logoFace); grad.addColorStop(1, C.logoFaceLo); }
    glyphPath(g, a.g, a.ox, a.oy, k);
    g.fillStyle = grad; g.fill('evenodd');
    g.save();
    glyphPath(g, a.g, a.ox, a.oy, k); g.clip('evenodd');
    // 윗부분 광택 띠(비스듬히)
    g.fillStyle = a.num ? C.logoNumShine : C.logoShine;
    g.beginPath(); g.moveTo(a.ox - capH, top + capH * 0.16); g.lineTo(a.ox + capH * 2, top - capH * 0.1); g.lineTo(a.ox + capH * 2, top + capH * 0.02); g.lineTo(a.ox - capH, top + capH * 0.3); g.closePath(); g.fill();
    // 철판 이음새(가로 한 줄) + 그 아래 어두운 띠
    g.fillStyle = C.logoSeam; g.fillRect(a.ox - 2, top + capH * 0.62, a.g.w * k + 4, Math.max(1, capH * 0.025));
    g.fillStyle = C.logoShade; g.fillRect(a.ox - 2, top + capH * 0.645, a.g.w * k + 4, capH * 0.36);
    // 베벨: 윤곽을 안쪽으로 비켜 그려 위·왼쪽은 밝은 선, 아래·오른쪽은 어두운 선
    g.lineWidth = Math.max(1, capH * 0.035);
    g.strokeStyle = a.num ? C.logoNumShine : C.logoShine;
    g.save(); g.translate(capH * 0.02, capH * 0.025); glyphPath(g, a.g, a.ox, a.oy, k); g.stroke(); g.restore();
    g.strokeStyle = C.logoSeam;
    g.save(); g.translate(-capH * 0.02, -capH * 0.025); glyphPath(g, a.g, a.ox, a.oy, k); g.stroke(); g.restore();
    if (detail) {
      // 리벳: 글자마다 위아래 모서리 근처(도형 안쪽인 곳만)
      seedS = 97 + a.x * 13;
      const rv = capH * 0.032;
      for (const [rx, ry] of [[0.9, 1.4], [a.g.w - 0.8, 1.2], [0.9, 8.8], [a.g.w - 1.3, 8.6]]) {
        if (!inGlyph(a.g, rx, ry)) continue;
        const px = a.ox + rx * k, py = a.oy + ry * k;
        g.fillStyle = C.logoSeam; g.beginPath(); g.arc(px + rv * 0.5, py + rv * 0.6, rv * 1.15, 0, Math.PI * 2); g.fill();
        g.fillStyle = a.num ? C.logoNumShine : C.logoShine; g.beginPath(); g.arc(px, py, rv, 0, Math.PI * 2); g.fill();
      }
      // 긁힌 자국 두세 줄(시드 고정)
      g.strokeStyle = a.num ? C.logoNumShine : C.logoShine; g.lineWidth = Math.max(0.7, capH * 0.012); g.globalAlpha = a.p * 0.55;
      for (let s = 0; s < 3; s++) {
        const sx = a.ox + rnd() * a.g.w * k, sy = top + capH * (0.25 + rnd() * 0.6), len = capH * (0.12 + rnd() * 0.18);
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + len, sy - len * (0.15 + rnd() * 0.3)); g.stroke();
      }
      g.globalAlpha = a.p;
    }
    g.restore();
  }

  // ④ "I" 윗머리의 빨간 표시등 — 하나만 다르다
  const iAt = items.find((a) => a.ch === 'I');
  if (iAt && lamp > 0) {
    const lx = iAt.ox + 1.45 * k, ly = iAt.oy + 0.95 * k, lw = 1.5 * k, lh = 0.62 * k;
    g.globalAlpha = iAt.p;
    g.fillStyle = C.logoOutline; g.fillRect(lx - lw / 2 - k * 0.12, ly - lh / 2 - k * 0.12, lw + k * 0.24, lh + k * 0.24);
    g.fillStyle = C.mafia; g.globalAlpha = iAt.p * (0.25 + 0.75 * lamp); g.fillRect(lx - lw / 2, ly - lh / 2, lw, lh);
    g.fillStyle = C.logoShine; g.globalAlpha = iAt.p * lamp * 0.8; g.fillRect(lx - lw / 2 + k * 0.12, ly - lh / 2 + k * 0.1, lw * 0.4, lh * 0.28);
  }
  g.restore();
}

/**
 * <canvas data-logo> 에 로고를 붙인다. CSS가 정한 높이에 맞춰 폭을 정하고, 크기가 바뀌면 다시 그린다.
 * 반환: { play(onDone?) — 글자가 하나씩 올라오는 등장(reduced-motion이면 즉시), redraw() }
 */
export function mountLogo(cv, { hidden = false, still = false } = {}) {
  const g = cv.getContext('2d');
  let reveal = hidden ? () => 0 : () => 1;
  let lamp = hidden ? 0 : 1;
  const draw = () => {
    const cssH = cv.clientHeight || parseFloat(getComputedStyle(cv).height) || 48;
    const cssW = cssH * LOGO_ASPECT;
    cv.style.width = `${cssW}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const capH = H / (10 + DEPTH.y + OUTLINE * 2) * 10;
    const pad = (OUTLINE * capH) / 10;
    drawLogo(g, pad, pad, capH, { reveal, lamp });
  };
  const ro = new ResizeObserver(draw);
  ro.observe(cv);
  draw();
  return {
    redraw: draw,
    play(onDone) {
      if (still) { reveal = () => 1; lamp = 1; draw(); onDone?.(); return; }
      const t0 = performance.now();
      const { STEP, DUR, NUM_DELAY, LAMP_AT } = LOGO_PLAY;
      const tick = (now) => {
        const ms = now - t0;
        reveal = (i) => (ms - i * STEP - (i >= 5 ? NUM_DELAY : 0)) / DUR;
        // 표시등: 꺼져 있다가 한 번 켜짐(한 번뿐, 깜빡임 반복 없음)
        lamp = ms < LAMP_AT ? 0 : Math.min(1, (ms - LAMP_AT) / 160);
        draw();
        if (ms < LAMP_AT + 200) requestAnimationFrame(tick); else onDone?.();
      };
      requestAnimationFrame(tick);
    },
    destroy() { ro.disconnect(); },
  };
}
