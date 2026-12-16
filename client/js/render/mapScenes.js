// 맵 장면 — 대기실 배경(고른 맵)과 맵 시작 연출(mapIntro.js)이 같이 쓰는 그림.
//   ship       : 별 두 겹 · 오른쪽 아래 고리 행성 · 지나가는 우주선 (연출: 워프 별줄기가 점으로 줄며 도착 → 배가 들어옴)
//   greenhouse : 보랏빛 외계 밤하늘 · 큰 달과 작은 초록 달 · 언덕 · 유리 돔 · 흔들리는 외계 식물(끝에 빛나는 봉오리) · 떠오르는 포자
//                (연출: 돔 뼈대가 그려지고 · 씨앗이 떨어져 싹이 자라고 · 봉오리가 차례로 켜짐)
//   desert     : 노을 하늘 · 줄무늬 해 · 모래 언덕 세 겹 · 왼쪽 언덕 위 기지 실루엣(도는 레이더·빨간 표시등) · 앞 언덕 선인장 실루엣·반짝이는 수정 · 날리는 모래
//                (연출: 해가 언덕 뒤에서 떠오르고 · 바람이 한 번 크게 분다)
//   canyon     : 보라 하늘 · 큰 고리 행성 · 가운데가 갈라진 절벽 세 겹 · 양쪽 절벽 위 기지 불빛 · 협곡을 건너는 케이블과 곤돌라 · 안개 · 수정 먼지
//                (연출: 행성이 떠오르고 절벽이 양쪽으로 벌어지며 케이블이 그어지고 곤돌라가 들어옴)
// drawMapScene(g, mapId, w, h, t, { intro?: 초, lite?: 저사양 }) — 매 프레임 전체를 칠한다. 색은 전부 토큰.
import { colors, withAlpha } from './palette.js';

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (p) => 1 - (1 - clamp01(p)) ** 3;
const easeIO = (p) => { const x = clamp01(p); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };

/* ───── 우주선 ───── */
function drawShipSilhouette(g, C, x, y, s, t) {
  g.save(); g.translate(x, y); g.scale(s, s);
  // 엔진 불꽃(단색 삼각형, 천천히 길이만 바뀜)
  const fl = 14 + Math.sin(t * 5) * 3;
  g.fillStyle = withAlpha(C.sceneShipWarp, 0.55);
  g.beginPath(); g.moveTo(-60, -5); g.lineTo(-60 - fl, 0); g.lineTo(-60, 5); g.closePath(); g.fill();
  g.fillStyle = C.accent;
  g.beginPath(); g.moveTo(-60, -3); g.lineTo(-60 - fl * 0.55, 0); g.lineTo(-60, 3); g.closePath(); g.fill();
  // 선체
  g.fillStyle = C.mapHull; g.strokeStyle = C.mapHullEdge; g.lineWidth = 1.5 / s;
  g.beginPath(); g.moveTo(-62, -6); g.lineTo(-48, -11); g.lineTo(-12, -12); g.lineTo(-5, -21); g.lineTo(12, -21); g.lineTo(17, -12); g.lineTo(46, -9); g.lineTo(66, 0);
  g.lineTo(46, 8); g.lineTo(10, 11); g.lineTo(4, 17); g.lineTo(-14, 17); g.lineTo(-18, 11); g.lineTo(-48, 10); g.lineTo(-62, 6); g.closePath();
  g.fill(); g.stroke();
  g.strokeStyle = C.mapHullSeam; g.lineWidth = 1 / s;
  for (const sx of [-30, 0, 28]) { g.beginPath(); g.moveTo(sx, -11); g.lineTo(sx + 2, 10); g.stroke(); }
  // 창문 줄(불 켜짐)
  g.fillStyle = C.mapLamp;
  for (let i = -40; i < 40; i += 9) g.fillRect(i, -4, 5, 3);
  // 함교 창
  g.fillStyle = C.sceneShipWarp; g.fillRect(-1, -18, 9, 4);
  // 항법등(왼쪽 빨강 · 오른쪽 초록, 1초에 한 번 바뀜 — 깜빡임 3회/초 미만)
  const on = Math.floor(t) % 2 === 0;
  g.fillStyle = on ? C.ttlSpaceNavL : withAlpha(C.ttlSpaceNavL, 0.3); g.beginPath(); g.arc(-8, 16, 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = !on ? C.ttlSpaceNavR : withAlpha(C.ttlSpaceNavR, 0.3); g.beginPath(); g.arc(8, -20, 2, 0, Math.PI * 2); g.fill();
  g.restore();
}

function sceneShip(g, C, w, h, t, o) {
  g.fillStyle = C.bg0; g.fillRect(0, 0, w, h);
  const n = o.lite ? 60 : Math.round((w * h) / 6500);
  const cx = w / 2, cy = h * 0.46;
  const warp = o.intro != null ? clamp01(1 - o.intro / 1.4) : 0; // 1 → 0: 워프에서 빠져나옴
  seed = 11;
  for (let i = 0; i < n; i++) {
    const layer = i % 3 === 0 ? 1 : 0;
    const x0 = rnd() * w, y0 = rnd() * h;
    const x = (((x0 - t * (layer ? 4 : 1.5)) % w) + w) % w, y = y0;
    if (warp > 0) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      const L = warp * warp * Math.min(w, h) * 0.35 * (0.4 + d / w);
      g.strokeStyle = withAlpha(C.sceneShipWarp, 0.25 + 0.5 * layer);
      g.lineWidth = layer ? 1.6 : 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (dx / d) * L, y + (dy / d) * L); g.stroke();
    }
    g.fillStyle = C.text1; g.globalAlpha = layer ? 0.42 : 0.2;
    g.fillRect(x, y, layer ? 1.4 : 1, layer ? 1.4 : 1);
    g.globalAlpha = 1;
  }
  // 고리 행성(오른쪽 아래)
  const r = Math.max(w, h) * 0.3, px = w * 0.96, py = h * 1.12;
  g.fillStyle = C.sceneShipPlanet; g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.clip();
  g.strokeStyle = C.sceneShipPlanetLine; g.lineWidth = 2;
  for (const k of [0.5, 0.68, 0.84]) { g.beginPath(); g.ellipse(px, py, r * k, r * k * 0.22, -0.2, Math.PI, Math.PI * 2); g.stroke(); }
  g.restore();
  g.strokeStyle = C.lineStrong; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, r, Math.PI * 1.05, Math.PI * 1.6); g.stroke();
  g.strokeStyle = C.accentLine; g.lineWidth = 1.2; g.beginPath(); g.ellipse(px, py, r * 1.35, r * 0.22, -0.2, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
  // 우주선
  const s = Math.min(w, h) / 420;
  if (o.intro != null) {
    const p = easeIO((o.intro - 0.7) / 1.5);
    if (o.intro > 0.7) drawShipSilhouette(g, C, -w * 0.2 + p * w * 0.62 + Math.max(0, o.intro - 2.2) * w * 0.02, h * 0.86 - p * h * 0.04, s * 1.5, t);
  } else {
    const per = 26, k = (t % per) / per;
    drawShipSilhouette(g, C, w + 160 * s - k * (w + 320 * s), h * 0.2 + Math.sin(t * 0.7) * 3, s * 0.7, t);
  }
}

/* ───── 외계 온실 ───── */
function plant(g, C, x, base, hgt, sway, bulbOn, i) {
  const tipX = x + sway, tipY = base - hgt;
  g.strokeStyle = C.sceneGhPlant; g.lineWidth = Math.max(3, hgt * 0.05); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x - hgt * 0.15 + sway * 0.4, base - hgt * 0.55, tipX, tipY); g.stroke();
  // 잎 두 장(위로 말린 프론드)
  g.fillStyle = C.sceneGhPlant;
  for (const [f, side] of [[0.42, -1], [0.62, 1]]) {
    const lx = x + (tipX - x) * f * f, ly = base - hgt * f;
    g.beginPath(); g.moveTo(lx, ly);
    g.quadraticCurveTo(lx + side * hgt * 0.28, ly - hgt * 0.06, lx + side * hgt * 0.32, ly - hgt * 0.2);
    g.quadraticCurveTo(lx + side * hgt * 0.14, ly - hgt * 0.05, lx, ly); g.fill();
  }
  // 끝의 봉오리(빛나는 대신 밝은 단색 + 테두리)
  const r = Math.max(3, hgt * 0.045);
  g.fillStyle = C.sceneGhPlant; g.beginPath(); g.arc(tipX, tipY, r * 1.35, 0, Math.PI * 2); g.fill();
  if (bulbOn > 0) {
    g.fillStyle = withAlpha(C.sceneGhBulb, 0.22 * bulbOn); g.beginPath(); g.arc(tipX, tipY, r * 2.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = withAlpha(C.sceneGhBulb, 0.95 * bulbOn); g.beginPath(); g.arc(tipX, tipY, r, 0, Math.PI * 2); g.fill();
  }
  g.lineCap = 'butt';
  return i;
}

function sceneGreenhouse(g, C, w, h, t, o) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, C.sceneGhSkyTop); sky.addColorStop(1, C.sceneGhSkyBot);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const u = Math.min(w, h);
  seed = 23;
  g.fillStyle = C.text1;
  for (let i = 0; i < (o.lite ? 30 : 70); i++) { g.globalAlpha = 0.1 + rnd() * 0.2; g.fillRect(rnd() * w, rnd() * h * 0.6, 1, 1); }
  g.globalAlpha = 1;
  // 달 두 개
  const mx = w * 0.78, my = h * 0.24, mr = u * 0.13;
  g.fillStyle = C.sceneGhMoon; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.sceneGhMoonDark;
  for (const [ax, ay, ar] of [[-0.35, -0.2, 0.22], [0.3, 0.25, 0.16], [0.05, 0.45, 0.1], [0.42, -0.35, 0.09]]) { g.beginPath(); g.arc(mx + ax * mr, my + ay * mr, ar * mr, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = withAlpha(C.sceneGhSkyTop, 0.35); g.beginPath(); g.arc(mx + mr * 0.35, my - mr * 0.1, mr * 0.95, 0, Math.PI * 2); g.fill(); // 그늘 진 쪽
  g.fillStyle = C.sceneGhMoon2; g.beginPath(); g.arc(w * 0.62, h * 0.13, u * 0.028, 0, Math.PI * 2); g.fill();
  // 먼 언덕
  g.fillStyle = withAlpha(C.sceneGhHill, 0.75);
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 12) g.lineTo(x, h * 0.74 + Math.sin(x * 0.006 + 1) * h * 0.04 + Math.sin(x * 0.017) * h * 0.012);
  g.lineTo(w, h); g.closePath(); g.fill();
  // 유리 돔(오른쪽) — 연출에서는 뼈대가 차례로 그려진다
  const dx = w * 0.8, dy = h * 0.9, rx = w * 0.16, ry = h * 0.26;
  const build = o.intro != null ? ease((o.intro - 0.2) / 1.2) : 1;
  g.fillStyle = withAlpha(C.sceneGhDome, 0.55 + 0.35 * build); g.beginPath(); g.ellipse(dx, dy, rx, ry, 0, Math.PI, Math.PI * 2); g.fill();
  g.strokeStyle = C.sceneGhDomeLine; g.lineWidth = 1.5;
  for (let i = 1; i < 6; i++) { // 세로 뼈대
    const k = i / 6; if (k > build + 0.05) break;
    g.beginPath(); g.ellipse(dx, dy, rx * Math.abs(Math.cos(k * Math.PI)), ry, 0, Math.PI, Math.PI * 2); g.stroke();
  }
  for (const k of [0.35, 0.65]) { g.beginPath(); g.ellipse(dx, dy - ry * k, rx * Math.sqrt(1 - k * k), ry * 0.06, 0, Math.PI, Math.PI * 2 * Math.min(1, build + 0.5)); g.stroke(); }
  g.beginPath(); g.ellipse(dx, dy, rx, ry, 0, Math.PI, Math.PI + Math.PI * build); g.stroke();
  seed = 5;
  for (let i = 0; i < 7; i++) { // 불 켜진 창
    const a = Math.PI + 0.3 + rnd() * (Math.PI - 0.6), rr = 0.3 + rnd() * 0.5;
    g.fillStyle = withAlpha(C.sceneGhWindow, (0.35 + 0.3 * Math.sin(t * 0.8 + i) ** 2) * build);
    g.fillRect(dx + Math.cos(a) * rx * rr, dy + Math.sin(a) * ry * rr, 4, 3);
  }
  // 외계 식물
  const base = h * 0.98;
  const plants = [[0.06, 0.36], [0.14, 0.24], [0.23, 0.42], [0.33, 0.2], [0.42, 0.3], [0.58, 0.26], [0.66, 0.4]];
  plants.forEach(([fx, fh], i) => {
    const sway = Math.sin(t * 0.7 + i * 1.7) * fh * h * 0.04;
    const on = o.intro != null ? clamp01((o.intro - 1.0 - i * 0.12) / 0.3) : 0.75 + 0.25 * Math.sin(t * 0.9 + i) ** 2;
    plant(g, C, w * fx, base, fh * h, sway, on, i);
  });
  // 연출: 가운데 씨앗이 떨어져 싹이 자란다
  if (o.intro != null) {
    const sx = w * 0.5, ground = h * 0.97;
    const fall = clamp01(o.intro / 0.55);
    if (o.intro < 0.62) { g.fillStyle = C.sceneGhBulb; g.beginPath(); g.ellipse(sx, h * 0.25 + (ground - h * 0.25) * fall * fall, 4, 5, 0, 0, Math.PI * 2); g.fill(); }
    const grow = ease((o.intro - 0.6) / 1.1);
    if (grow > 0) {
      const hg = grow * h * 0.33, sway = Math.sin(t * 1.1) * 6;
      g.strokeStyle = C.ttlSoulLo; g.lineWidth = Math.max(4, u * 0.012); g.lineCap = 'round';
      g.beginPath(); g.moveTo(sx, ground); g.bezierCurveTo(sx + 30, ground - hg * 0.4, sx - 30, ground - hg * 0.7, sx + sway, ground - hg); g.stroke();
      g.lineCap = 'butt';
      const leafAt = (f, side) => {
        const lx = sx + Math.sin(f * 3) * 18, ly = ground - hg * f, L = u * 0.06 * ease((grow - f) / 0.3);
        if (L <= 0) return;
        g.fillStyle = C.ttlSoul; g.beginPath(); g.moveTo(lx, ly);
        g.quadraticCurveTo(lx + side * L * 0.5, ly - L * 0.4, lx + side * L, ly - L * 0.1);
        g.quadraticCurveTo(lx + side * L * 0.5, ly + L * 0.1, lx, ly); g.fill();
      };
      leafAt(0.3, 1); leafAt(0.5, -1); leafAt(0.7, 1);
      if (grow > 0.9) { g.fillStyle = C.ttlSoulBloom; g.beginPath(); g.arc(sx + sway, ground - hg, u * 0.012 * ease((grow - 0.9) / 0.1), 0, Math.PI * 2); g.fill(); }
    }
  }
  // 바닥 띠 + 떠오르는 포자
  g.fillStyle = C.sceneGhHill; g.fillRect(0, h * 0.97, w, h * 0.03 + 1);
  seed = 77;
  for (let i = 0; i < (o.lite ? 18 : 46); i++) {
    const x0 = rnd() * w, sp = 8 + rnd() * 18, ph = rnd() * 100, r = 1 + rnd() * 2;
    const y = h - (((t + (o.intro ?? 0) * 0.6) * sp + ph * 9) % (h * 1.1));
    const x = x0 + Math.sin(t * 0.5 + ph) * 14;
    g.fillStyle = withAlpha(C.sceneGhSpore, 0.25 + 0.45 * Math.sin(t * 0.8 + ph) ** 2);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
}

/* ───── 사막 기지 ───── */
function duneY(x, w, h, base, amp, f, ph) { return h * base + Math.sin(x * f / w * 6.283 + ph) * h * amp + Math.sin(x * f * 2.3 / w * 6.283 + ph * 1.7) * h * amp * 0.35; }

function sceneDesert(g, C, w, h, t, o) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.8);
  sky.addColorStop(0, C.sceneDsSkyTop); sky.addColorStop(0.62, C.sceneDsSkyMid); sky.addColorStop(1, C.sceneDsSkyBot);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const u = Math.min(w, h);
  seed = 31;
  g.fillStyle = C.text1;
  for (let i = 0; i < (o.lite ? 20 : 45); i++) { g.globalAlpha = 0.08 + rnd() * 0.2; g.fillRect(rnd() * w, rnd() * h * 0.35, 1, 1); }
  g.globalAlpha = 1;
  // 줄무늬 해 — 아래쪽으로 갈수록 가로 홈이 굵어짐
  const horizon = h * 0.74, sr = u * 0.24;
  const rise = o.intro != null ? easeIO(o.intro / 1.7) : 1;
  const sy = horizon - sr * 0.3 + (1 - rise) * sr * 1.3;
  g.save();
  g.beginPath(); g.rect(0, 0, w, horizon + 2); g.clip();
  g.fillStyle = C.sceneDsSun; g.beginPath(); g.arc(w * 0.5, sy, sr, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.sceneDsSunBand;
  for (let i = 0; i < 7; i++) {
    const by = sy - sr * 0.12 + i * sr * 0.15, bh = sr * (0.03 + i * 0.016);
    g.fillRect(w * 0.5 - sr, by, sr * 2, bh);
  }
  g.restore();
  // 모래 언덕 세 겹(뒤 → 앞, 조금씩 다른 속도로 흐름)
  const layers = [[C.sceneDsDune1, 0.72, 0.03, 1.3, 3], [C.sceneDsDune2, 0.8, 0.035, 0.9, 7], [C.sceneDsDune3, 0.9, 0.03, 0.7, 13]];
  layers.forEach(([col, base, amp, f, spd], li) => {
    const off = t * spd + (o.intro != null ? (1 - rise) * 40 * (li + 1) : 0);
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, duneY(x + off, w, h, base, amp, f, li * 2));
    g.lineTo(w, h); g.closePath(); g.fill();
    // 바람 맞은 능선 밝은 줄
    g.strokeStyle = withAlpha(C.sceneDsSand, 0.18); g.lineWidth = 1.5;
    g.beginPath(); for (let x = 0; x <= w + 10; x += 10) g.lineTo(x, duneY(x + off, w, h, base, amp, f, li * 2) + 1); g.stroke();
    if (li === 1) { // 가운데 언덕 위 기지 실루엣
      const bx = w * 0.2, by = duneY(bx + off, w, h, base, amp, f, li * 2) + 4, s = u / 300;
      g.fillStyle = C.sceneDsBase;
      g.fillRect(bx - 34 * s, by - 16 * s, 30 * s, 16 * s); g.fillRect(bx - 6 * s, by - 24 * s, 26 * s, 24 * s); g.fillRect(bx + 20 * s, by - 12 * s, 22 * s, 12 * s);
      g.fillRect(bx + 4 * s, by - 46 * s, 3 * s, 22 * s); // 탑
      const dw = Math.abs(Math.cos(t * 0.8)) * 10 * s + 2 * s; // 도는 레이더 접시
      g.beginPath(); g.ellipse(bx + 5.5 * s, by - 48 * s, dw, 5 * s, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(bx + 30 * s, by - 34 * s, 1.5 * s, 22 * s); // 안테나
      const on = Math.floor(t) % 2 === 0;
      g.fillStyle = on ? C.sceneDsLight : withAlpha(C.sceneDsLight, 0.25); g.beginPath(); g.arc(bx + 30.7 * s, by - 35 * s, 2.2 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = withAlpha(C.sceneGhWindow, 0.7); g.fillRect(bx - 28 * s, by - 11 * s, 4 * s, 3 * s); g.fillRect(bx + 2 * s, by - 18 * s, 4 * s, 3 * s); // 창 불빛
    }
    if (li === 2) { // 앞 언덕: 모래에 박힌 노란 수정(천천히 반짝)
      const s = u / 300;
      seed = 77;
      for (let i = 0; i < 8; i++) {
        const cx = w * (0.06 + rnd() * 0.88), cy = duneY(cx + off, w, h, base, amp, f, li * 2) + 10 * s + rnd() * 30 * s;
        const tw = 0.5 + 0.5 * Math.sin(t * 1.1 + i * 1.7); // 약 0.2Hz
        const r = (3.5 + rnd() * 4.5) * s;
        g.fillStyle = withAlpha(C.ttlMindsCrystal, 0.6); g.beginPath(); g.moveTo(cx, cy - r * 1.6); g.lineTo(cx + r * 0.7, cy); g.lineTo(cx - r * 0.7, cy); g.closePath(); g.fill();
        g.fillStyle = withAlpha(C.ttlMindsCrystalHi, 0.15 + tw * 0.6);
        g.beginPath(); g.moveTo(cx, cy - r * 3.2 * tw); g.lineTo(cx + r * 0.25, cy - r * 1.2); g.lineTo(cx + r * 1.6 * tw, cy - r * 1.1); g.lineTo(cx + r * 0.25, cy - r); g.lineTo(cx, cy + r * 1.2 * tw - r); g.lineTo(cx - r * 0.25, cy - r); g.lineTo(cx - r * 1.6 * tw, cy - r * 1.1); g.lineTo(cx - r * 0.25, cy - r * 1.2); g.closePath(); g.fill();
      }
    }
  });
  // 날리는 모래 줄(오른쪽 → 왼쪽). 연출 중간에 한 번 크게 분다
  const gust = o.intro != null ? Math.max(0, Math.sin(clamp01((o.intro - 0.5) / 1.4) * Math.PI)) : 0;
  seed = 57;
  const n = (o.lite ? 12 : 26) + Math.round(gust * 22);
  for (let i = 0; i < n; i++) {
    const y = h * (0.55 + rnd() * 0.45), sp = (90 + rnd() * 160) * (1 + gust * 2), len = 8 + rnd() * 26 + gust * 30;
    const x = w + 40 - ((t * sp + rnd() * 2000) % (w + 80));
    g.strokeStyle = withAlpha(C.sceneDsSand, 0.14 + rnd() * 0.2 + gust * 0.14); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y - len * 0.05); g.stroke();
  }
}

/* ───── 협곡 기지 ───── */
/** 절벽 안쪽 면의 x: 위에서 아래로 계단처럼 툭툭 튀어나온 바위 턱(같은 seed면 같은 모양) */
function ledgeX(y, top, h, edge, side, ph, unit) {
  const k = Math.floor((y - top) / (h * 0.055));
  const jag = Math.sin(k * 12.9898 + ph) * 43758.5453; // 결정적 잡음
  const r = jag - Math.floor(jag);
  return edge + side * ((r - 0.5) * unit * 1.6 + ((y - top) / h) * unit * 2.2); // 아래로 갈수록 살짝 벌어짐(안쪽이 패임)
}
/** 한쪽 절벽 덩어리: 평평한 메사 윗면 + 계단 턱 안쪽 면 + 지층 줄 + 안쪽 면 빛 */
function cliffMass(g, C, w, h, { side, top, edge, col, face, ph, unit, drift }) {
  const outer = side < 0 ? -10 : w + 10, e = edge + side * drift;
  g.beginPath(); g.moveTo(outer, top);
  g.lineTo(e - side * unit * 0.8, top); g.lineTo(e, top + unit * 0.6); // 모서리 살짝 깎임
  for (let y = top + unit; y <= h + 6; y += h * 0.0275) g.lineTo(ledgeX(y, top, h, e, side, ph, unit), y);
  g.lineTo(outer, h + 6); g.closePath();
  g.fillStyle = col; g.fill();
  g.save(); g.clip();
  // 안쪽 면(협곡 쪽) 띠: 행성빛을 받아 살짝 밝음
  g.fillStyle = face;
  g.beginPath(); g.moveTo(e, top + unit * 0.6);
  for (let y = top + unit; y <= h + 6; y += h * 0.0275) g.lineTo(ledgeX(y, top, h, e, side, ph, unit), y);
  for (let y = h + 6; y >= top + unit; y -= h * 0.0275) g.lineTo(ledgeX(y, top, h, e, side, ph, unit) - side * unit * 2.4, y);
  g.closePath(); g.fill();
  // 지층(가로 줄, 바깥으로 갈수록 옅게)
  g.strokeStyle = withAlpha(C.sceneCnSkyTop, 0.28); g.lineWidth = 1;
  for (let j = 1; j < 7; j++) {
    const yy = top + (h - top) * (j / 7) + Math.sin(j * 3.1 + ph) * unit * 0.3;
    g.beginPath(); g.moveTo(outer, yy + j); g.lineTo(e + side * unit * 3, yy); g.stroke();
  }
  // 윗면 가장자리 밝은 선
  g.fillStyle = withAlpha(C.sceneCnPlanet, 0.22); g.fillRect(Math.min(outer, e), top, Math.abs(e - outer), 1.5);
  g.restore();
}
function sceneCanyon(g, C, w, h, t, o) {
  const u = Math.min(w, h * 1.6), s = u / 300;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, C.sceneCnSkyTop); sky.addColorStop(1, C.sceneCnSkyBot);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  seed = 41;
  for (let i = 0; i < (o.lite ? 40 : 90); i++) {
    const x = rnd() * w, y = rnd() * h * 0.55, a = 0.2 + rnd() * 0.5;
    g.fillStyle = withAlpha(C.sceneCnPlanet, a * 0.6); g.fillRect(x, y, 1.2, 1.2);
  }
  // 고리 행성(오른쪽 위) — 연출 때 떠오름
  const rise = o.intro != null ? easeIO(o.intro / 1.8) : 1;
  const px = w * 0.8, py = h * 0.2 + (1 - rise) * h * 0.25, pr = u * 0.11;
  g.strokeStyle = withAlpha(C.sceneCnPlanet, 0.4); g.lineWidth = Math.max(1.5, 2.4 * s);
  g.beginPath(); g.ellipse(px, py, pr * 1.8, pr * 0.34, -0.3, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); // 고리 뒤쪽
  g.save();
  g.fillStyle = C.sceneCnPlanet; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.clip();
  g.fillStyle = C.sceneCnPlanetDark; g.beginPath(); g.arc(px + pr * 0.5, py + pr * 0.4, pr * 1.05, 0, Math.PI * 2); g.fill();
  g.fillStyle = withAlpha(C.sceneCnPlanetDark, 0.45);
  for (const [dy, hh] of [[-0.5, 0.08], [-0.15, 0.12], [0.28, 0.06]]) g.fillRect(px - pr, py + dy * pr, pr * 2, hh * pr);
  g.restore();
  g.strokeStyle = withAlpha(C.sceneCnPlanet, 0.75);
  g.beginPath(); g.ellipse(px, py, pr * 1.8, pr * 0.34, -0.3, Math.PI * -0.02, Math.PI * 1.02); g.stroke(); // 고리 앞쪽
  const cx = w * 0.5;
  const open = o.intro != null ? 1 - easeIO(o.intro / 2.2) : 0; // 연출: 절벽이 양쪽으로 벌어짐
  // 먼 메사 띠(끊기지 않는 지평선, 뷰트 몇 개)
  g.fillStyle = C.sceneCnCliff1; g.beginPath(); g.moveTo(0, h);
  const fy = h * 0.56;
  for (const [x0, x1, hh] of [[0, 0.12, 0], [0.12, 0.2, 0.05], [0.2, 0.42, 0.01], [0.42, 0.47, 0.07], [0.47, 0.66, 0], [0.66, 0.74, 0.045], [0.74, 1.01, 0.01]]) {
    g.lineTo(w * x0, fy - h * hh); g.lineTo(w * x1, fy - h * hh);
  }
  g.lineTo(w, h); g.closePath(); g.fill();
  // 협곡 바닥 깊은 어둠 + 아래에서 피어오르는 옅은 안개 빛
  const deep = g.createLinearGradient(0, h * 0.6, 0, h);
  deep.addColorStop(0, withAlpha(C.sceneCnCliff3, 0)); deep.addColorStop(1, C.sceneCnSkyTop);
  g.fillStyle = deep; g.fillRect(0, h * 0.6, w, h * 0.4);
  // 가운데 절벽(기지·케이블이 걸린 겹)
  const unit = u * 0.018;
  const midTop = h * 0.5, midGap = w * 0.13 + open * w * 0.05;
  const L = { side: -1, top: midTop, edge: cx - midGap, col: C.sceneCnCliff2, face: withAlpha(C.sceneCnPlanetDark, 0.35), ph: 1, unit, drift: 0 };
  const R = { side: 1, top: midTop + h * 0.02, edge: cx + midGap, col: C.sceneCnCliff2, face: withAlpha(C.sceneCnPlanetDark, 0.22), ph: 5, unit, drift: 0 };
  cliffMass(g, C, w, h, L); cliffMass(g, C, w, h, R);
  // 절벽 위 기지(왼쪽·오른쪽 승강장) + 불빛
  const base = (bx, by, side) => {
    g.fillStyle = C.sceneCnCliff2;
    g.fillRect(bx - 22 * s, by - 12 * s, 44 * s, 12 * s); g.fillRect(bx - 8 * s, by - 22 * s, 16 * s, 10 * s);
    g.fillRect(bx - side * 16 * s, by - 36 * s, 2 * s, 24 * s); // 안테나
    g.fillStyle = withAlpha(C.sceneCnLight, 0.85);
    for (let k = 0; k < 5; k++) g.fillRect(bx - 18 * s + k * 8 * s, by - 8 * s, 3.5 * s, 2.5 * s);
    const on = 0.5 + 0.5 * Math.sin(t * Math.PI); // 0.5Hz
    g.fillStyle = withAlpha(C.sceneCnLight, 0.3 + on * 0.6); g.beginPath(); g.arc(bx - side * 15 * s, by - 37 * s, 2.2 * s, 0, Math.PI * 2); g.fill();
    // 케이블 철탑
    const gx = bx + side * 30 * s;
    g.strokeStyle = C.sceneCnCliff2; g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(gx - 5 * s, by); g.lineTo(gx, by - 26 * s); g.lineTo(gx + 5 * s, by); g.stroke();
    return { x: gx, y: by - 26 * s };
  };
  const pa = base(L.edge - 36 * s, L.top, -1), pb = base(R.edge + 36 * s, R.top, 1);
  // 케이블 + 곤돌라
  const draw = o.intro != null ? ease((o.intro - 0.4) / 1.2) : 1;
  const sag = h * 0.06;
  const at = (q) => [pa.x + (pb.x - pa.x) * q, pa.y + (pb.y - pa.y) * q + sag * 4 * q * (1 - q)];
  g.strokeStyle = C.sceneCnCable; g.lineWidth = Math.max(1, 1.3 * s);
  for (const off of [0, 3 * s]) {
    g.beginPath();
    for (let q = 0; q <= draw + 1e-6; q += 0.02) { const [x, y] = at(Math.min(q, draw)); g.lineTo(x, y + off); }
    g.stroke();
  }
  if (draw >= 1) {
    const q = o.intro != null ? 0.06 + ease((o.intro - 1.6) / 2.2) * 0.4 : 0.5 - 0.42 * Math.cos((t / 16) * Math.PI * 2);
    const [gx, gy] = at(Math.max(0.05, Math.min(0.95, q)));
    g.save(); g.translate(gx, gy); g.rotate(Math.sin(t * 1.4) * 0.05);
    g.strokeStyle = C.sceneCnCable; g.lineWidth = Math.max(1, 1.5 * s); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 6 * s); g.stroke();
    g.fillStyle = C.sceneCnCable; g.fillRect(-8 * s, 5.5 * s, 16 * s, 11 * s);
    g.fillStyle = C.ttlPfGondola; g.fillRect(-7 * s, 6.5 * s, 14 * s, 9 * s);
    g.fillStyle = withAlpha(C.sceneCnLight, 0.9); g.fillRect(-5.5 * s, 8 * s, 11 * s, 3 * s);
    g.restore();
  }
  // 협곡 안 안개: 부드러운 띠 두 개가 천천히 흐름
  for (let i = 0; i < 2; i++) {
    const y = h * (0.74 + i * 0.1), hh = h * 0.08;
    const mx = cx + Math.sin(t * 0.15 + i * 2) * w * 0.03;
    const mg = g.createRadialGradient(mx, y, 0, mx, y, w * 0.2);
    mg.addColorStop(0, C.sceneCnMist); mg.addColorStop(1, withAlpha(C.sceneCnSkyBot, 0));
    g.fillStyle = mg; g.fillRect(mx - w * 0.2, y - hh, w * 0.4, hh * 2);
  }
  // 앞 절벽(가장 어둡고 크게, 화면 양옆을 막아 깊이감)
  const nearGap = w * 0.26 + open * w * 0.08;
  cliffMass(g, C, w, h, { side: -1, top: h * 0.72, edge: cx - nearGap, col: C.sceneCnCliff3, face: withAlpha(C.sceneCnPlanetDark, 0.18), ph: 9, unit: unit * 1.3, drift: 0 });
  cliffMass(g, C, w, h, { side: 1, top: h * 0.76, edge: cx + nearGap, col: C.sceneCnCliff3, face: withAlpha(C.sceneCnPlanetDark, 0.12), ph: 3, unit: unit * 1.3, drift: 0 });
  // 앞 절벽 위 수정 몇 개(천천히 반짝)
  seed = 77;
  for (let i = 0; i < 4; i++) {
    const left = i < 2, cxr = left ? w * (0.06 + rnd() * 0.12) : w * (0.82 + rnd() * 0.12), cyr = h * (left ? 0.72 : 0.76);
    const r = (4 + rnd() * 4) * s, tw = 0.5 + 0.5 * Math.sin(t * 1.1 + i * 1.7);
    g.fillStyle = withAlpha(C.ttlAlgCrystal, 0.55 + tw * 0.25);
    g.beginPath(); g.moveTo(cxr, cyr - r * 2.2); g.lineTo(cxr + r * 0.6, cyr); g.lineTo(cxr - r * 0.6, cyr); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(cxr + r * 0.9, cyr - r * 1.3); g.lineTo(cxr + r * 1.3, cyr); g.lineTo(cxr + r * 0.5, cyr); g.closePath(); g.fill();
  }
  // 떠오르는 수정 먼지
  seed = 87;
  for (let i = 0; i < (o.lite ? 6 : 14); i++) {
    const x = cx + (rnd() - 0.5) * w * 0.5, sp = 4 + rnd() * 8, y = h - ((t * sp + rnd() * h) % (h * 0.6));
    g.fillStyle = withAlpha(C.ttlAlgCrystalHi, 0.2 + rnd() * 0.3); g.fillRect(x, y, 1.6, 1.6);
  }
}

/* ───── 고대 사원 ───── */
// 노을 하늘 · 큰 해 · 가운데 계단 피라미드(꼭대기 신전·횃불 둘) · 양옆 밀림 세 겹(흔들리는 잎) · 피어오르는 안개 · 반딧불.
// 시작 연출: 앞 밀림이 양옆으로 갈라지며 피라미드가 드러나고, 해가 피라미드 뒤에서 떠오른다.
function canopy(g, w, h, col, base, amp, ph, t, side, open, lite) {
  // side -1 = 왼쪽 덩어리, 1 = 오른쪽, 0 = 전체 띠. open(0~1) = 양옆으로 밀려남
  const step = lite ? 22 : 14;
  g.fillStyle = col; g.beginPath(); g.moveTo(-20, h);
  for (let x = -20; x <= w + 20; x += step) {
    let y = h * base + Math.sin(x * 0.013 + ph) * h * amp + Math.sin(x * 0.041 + ph * 2) * h * amp * 0.5 + Math.sin(t * 0.7 + x * 0.02) * 2;
    if (side) { const mid = w / 2, d = (x - mid) / (w / 2); y += Math.max(0, 1 - Math.abs(d) * (1.6 - open)) * h * 0.5 * open; }
    g.lineTo(x, y);
  }
  g.lineTo(w + 20, h); g.closePath(); g.fill();
  // 잎 덩이 윗줄(둥근 혹)
  for (let x = -10; x <= w + 10; x += step * 2.2) {
    let y = h * base + Math.sin(x * 0.013 + ph) * h * amp + Math.sin(x * 0.041 + ph * 2) * h * amp * 0.5;
    if (side) { const mid = w / 2, d = (x - mid) / (w / 2); y += Math.max(0, 1 - Math.abs(d) * (1.6 - open)) * h * 0.5 * open; }
    g.beginPath(); g.arc(x + Math.sin(t * 0.8 + x) * 1.5, y + 2, step * 0.9, 0, Math.PI * 2); g.fill();
  }
}
function sceneTemple(g, C, w, h, t, o) {
  const u = Math.min(w, h);
  const sky = g.createLinearGradient(0, 0, 0, h * 0.8);
  sky.addColorStop(0, C.sceneTpSkyTop); sky.addColorStop(1, C.sceneTpSkyBot);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const intro = o.intro;
  const rise = intro != null ? easeIO(intro / 1.8) : 1;
  const open = intro != null ? easeIO((intro - 0.2) / 1.3) : 1;
  // 해(피라미드 뒤)
  const horizon = h * 0.7, sr = u * 0.2;
  const sy = horizon - sr * 0.9 + (1 - rise) * sr * 1.6;
  g.fillStyle = withAlpha(C.sceneTpSun, 0.18); g.beginPath(); g.arc(w / 2, sy, sr * 1.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.sceneTpSun; g.beginPath(); g.arc(w / 2, sy, sr, 0, Math.PI * 2); g.fill();
  // 먼 밀림 띠
  canopy(g, w, h, C.sceneTpJungle3, 0.66, 0.025, 0.4, t, 0, 1, o.lite);
  // 계단 피라미드(5단) + 꼭대기 신전
  const pw = u * 0.95, ph = u * 0.42, px = w / 2, pb = h * 0.82;
  const steps = 5, sh = ph / (steps + 1.3);
  for (let i = 0; i < steps; i++) {
    const ww = pw * (1 - i * 0.16), y = pb - (i + 1) * sh;
    g.fillStyle = C.sceneTpStoneLo; g.fillRect(px - ww / 2, y, ww, sh);
    g.fillStyle = C.sceneTpStone; g.fillRect(px - ww / 2, y, ww, sh * 0.32);
    g.fillStyle = withAlpha(C.sceneTpJungle1, 0.55); // 단마다 덮인 풀
    seed = 11 + i;
    for (let k = 0; k < 6; k++) { const gx = px - ww / 2 + rnd() * ww; g.beginPath(); g.ellipse(gx, y + 1, ww * (0.03 + rnd() * 0.04), sh * 0.16, 0, Math.PI, Math.PI * 2); g.fill(); }
  }
  // 가운데 계단
  g.fillStyle = withAlpha(C.sceneTpStone, 0.65);
  g.beginPath(); g.moveTo(px - pw * 0.07, pb); g.lineTo(px - pw * 0.04, pb - steps * sh); g.lineTo(px + pw * 0.04, pb - steps * sh); g.lineTo(px + pw * 0.07, pb); g.closePath(); g.fill();
  g.strokeStyle = withAlpha(C.sceneTpStoneLo, 0.7); g.lineWidth = 1;
  for (let i = 1; i < steps * 3; i++) { const yy = pb - (i * sh) / 3, hw = pw * (0.07 - (0.03 * i) / (steps * 3)); g.beginPath(); g.moveTo(px - hw, yy); g.lineTo(px + hw, yy); g.stroke(); }
  // 꼭대기 신전 + 어두운 문
  const ty = pb - steps * sh, tw = pw * 0.18;
  g.fillStyle = C.sceneTpStoneLo; g.fillRect(px - tw / 2, ty - sh * 1.3, tw, sh * 1.3);
  g.fillStyle = C.sceneTpStone; g.fillRect(px - tw / 2 - 3, ty - sh * 1.45, tw + 6, sh * 0.25);
  g.fillStyle = C.sceneTpJungle3; g.fillRect(px - tw * 0.16, ty - sh * 0.9, tw * 0.32, sh * 0.9);
  // 횃불 둘(크기만 일렁임)
  for (const d of [-1, 1]) {
    const fx = px + d * tw * 0.42, fy = ty - sh * 0.2, f = 0.85 + 0.15 * Math.sin(t * 5 + d * 2) * Math.sin(t * 3.1);
    g.fillStyle = withAlpha(C.sceneTpFire, 0.22); g.beginPath(); g.arc(fx, fy - 6, 10 * f * (u / 400), 0, Math.PI * 2); g.fill();
    g.fillStyle = C.sceneTpFire; g.beginPath(); g.ellipse(fx, fy - 5 * (u / 400), 3 * (u / 400), 7 * f * (u / 400), 0, 0, Math.PI * 2); g.fill();
  }
  // 밀림 두 겹(시작 연출에서 양옆으로 갈라짐)
  canopy(g, w, h, C.sceneTpJungle2, 0.74, 0.03, 2.1, t, 1, open, o.lite);
  canopy(g, w, h, C.sceneTpJungle1, 0.86, 0.035, 4.2, t, 1, open, o.lite);
  // 늘어진 덩굴(위 양옆)
  g.strokeStyle = C.sceneTpJungle3; g.lineWidth = 2;
  seed = 23;
  for (let i = 0; i < 6; i++) {
    const x = i < 3 ? rnd() * w * 0.18 : w - rnd() * w * 0.18, len = h * (0.12 + rnd() * 0.22);
    g.beginPath(); g.moveTo(x, -4); g.quadraticCurveTo(x + Math.sin(t * 0.6 + i) * 6, len * 0.6, x + 2, len); g.stroke();
  }
  // 안개(천천히 흐름) + 반딧불
  for (let i = 0; i < 3; i++) {
    const x = ((t * (8 + i * 4) + i * 300) % (w + 400)) - 200;
    g.fillStyle = C.sceneTpMist; g.beginPath(); g.ellipse(x, h * (0.72 + i * 0.06), w * 0.25, h * 0.04, 0, 0, Math.PI * 2); g.fill();
  }
  seed = 61;
  for (let i = 0; i < (o.lite ? 8 : 18); i++) {
    const x = rnd() * w + Math.sin(t * 0.5 + i) * 12, y = h * (0.6 + rnd() * 0.35) + Math.cos(t * 0.4 + i * 1.3) * 8;
    g.fillStyle = withAlpha(C.sceneTpSun, 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2)));
    g.fillRect(x, y, 2, 2);
  }
}

export function drawMapScene(g, mapId, w, h, t, o = {}) {
  const C = colors();
  g.save();
  if (mapId === 'greenhouse') sceneGreenhouse(g, C, w, h, t, o);
  else if (mapId === 'desert') sceneDesert(g, C, w, h, t, o);
  else if (mapId === 'canyon') sceneCanyon(g, C, w, h, t, o);
  else if (mapId === 'temple') sceneTemple(g, C, w, h, t, o);
  else sceneShip(g, C, w, h, t, o);
  g.restore();
}
