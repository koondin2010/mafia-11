// 사막 에어록·질식 화면 요소 (표시 전용 — 판정은 server/systems/air.js).
//   drawAirlockPoints : 산소통 끼우는 곳(산소 장비실) · 바깥 해치 앞 작업 지점(지금 쓸 수 있는 쪽만 앰버 1Hz)
//   drawHatchOpen     : 해치가 열렸다 닫히는 문짝(누군가 통과할 때 — 서버 hatchFx, 내 통과)
//   drawSandPiles     : 질식 자리 모래 더미 — 위에서 모래가 쏟아지며 쌓였다가(1.6초) 그대로 남는 장식(신고 불가)
//   drawTransitShade  : 내가 해치를 지나는 순간 화면이 어두워졌다 밝아진다
//   drawSuffocation   : 산소가 떨어진 3초 — 가장자리가 붉게 어두워지며 맥박처럼 웅웅(1.4Hz 이하, 움직임 줄이기면 고정)
import { AIR } from '/shared/constants.js';
import { withAlpha } from './render/palette.js';

const TAU = Math.PI * 2;
const SAND_GROW_MS = 1600;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (k) => k * k * (3 - 2 * k);
function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; }
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }

/** 에어록 작업 지점 두 곳. usable = 'out'|'in'|null (지금 내가 쓸 수 있는 쪽) · self = 내 위치 px(가까우면 '출구' 글자 숨김 — E 안내가 대신) */
export function drawAirlockPoints(g, map, ts, time, C, usable, self = null) {
  for (const o of map.objects ?? []) {
    if (o.type !== 'airlock') continue;
    const x = o.x * ts, y = o.y * ts;
    const live = usable === o.side;
    const on = live && Math.floor(time * 2) % 2 === 0; // 1Hz
    if (o.side === 'out') {
      // 산소통 거치대: 바닥 판 + 세워 둔 산소통 + 표시등
      rr(g, x - ts * 0.42, y - ts * 0.18, ts * 0.84, ts * 0.5, 3);
      g.fillStyle = C.mapPropDark; g.fill();
      g.strokeStyle = live ? C.accent : C.mapPropEdge; g.lineWidth = live ? 1.5 : 1; g.stroke();
      for (const dx of [-0.2, 0.08]) {
        rr(g, x + dx * ts - 4, y - ts * 0.5, 9, ts * 0.62, 4);
        g.fillStyle = C.mgMetal; g.fill();
        g.fillStyle = C.mapHazard; g.fillRect(x + dx * ts - 4, y - ts * 0.38, 9, 3);
        g.fillStyle = C.mgMetalDark; g.fillRect(x + dx * ts - 1.5, y - ts * 0.58, 4, 4);
      }
      g.fillStyle = on ? C.accent : live ? C.mapLamp : C.line;
      g.beginPath(); g.arc(x + ts * 0.3, y + ts * 0.04, ts * 0.08, 0, TAU); g.fill();
    } else {
      // 바깥 해치 앞: 모래에 박힌 손잡이 기둥 + 표시등
      g.fillStyle = C.mgMetalDark; g.fillRect(x - 3, y - ts * 0.55, 6, ts * 0.65);
      rr(g, x - ts * 0.2, y - ts * 0.72, ts * 0.4, ts * 0.26, 3);
      g.fillStyle = C.mapPropDark; g.fill();
      g.strokeStyle = live ? C.accent : C.mapPropEdge; g.lineWidth = live ? 1.5 : 1; g.stroke();
      g.fillStyle = on ? C.accent : live ? C.mapLamp : C.line;
      g.beginPath(); g.arc(x, y - ts * 0.59, ts * 0.06, 0, TAU); g.fill();
      g.fillStyle = C.mgSandDark; g.beginPath(); g.ellipse(x, y + ts * 0.1, ts * 0.22, ts * 0.07, 0, 0, TAU); g.fill();
    }
    if (live && !(self && Math.hypot(self.x - x, self.y - y) < ts * 2)) { // 처음 하는 사람도 알아보게 지금 쓸 수 있는 쪽 위에 짧은 글자
      const text = o.side === 'out' ? '출구' : '입구';
      g.font = `700 ${Math.round(ts * 0.36)}px ${C.font || 'sans-serif'}`;
      g.textAlign = 'center'; g.textBaseline = 'bottom';
      const w = g.measureText(text).width + ts * 0.3, ty = y - ts * 0.82;
      rr(g, x - w / 2, ty - ts * 0.46, w, ts * 0.5, 3);
      g.fillStyle = withAlpha(C.bg0, 0.8); g.fill();
      g.strokeStyle = C.accent; g.lineWidth = 1; g.stroke();
      g.fillStyle = C.accent; g.fillText(text, x, ty - ts * 0.04);
    }
  }
}

/** 해치 문짝이 위아래로 갈라져 열렸다 닫힌다. open 0..1 */
export function drawHatchOpen(g, p, ts, open, C) {
  if (open <= 0.001) return;
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const gap = (h - 8) * 0.5 * open;
  const cy = y + h / 2;
  g.fillStyle = C.void; g.fillRect(x + 4, cy - gap, w - 8, gap * 2);
  g.fillStyle = C.mapLamp; g.globalAlpha = 0.35 * open; g.fillRect(x + 6, cy - gap * 0.6, w - 12, gap * 1.2); g.globalAlpha = 1;
  g.fillStyle = C.mapHazard; g.fillRect(x + 2, cy - gap - 3, w - 4, 3); g.fillRect(x + 2, cy + gap, w - 4, 3);
}

/** 연출 시각(ms 경과) → 문 열림 0..1 (0.25초 열림 · 유지 · 0.3초 닫힘) */
export function hatchOpenAt(ms, total = 1300) {
  if (ms < 0 || ms > total) return 0;
  if (ms < 250) return ease(ms / 250);
  if (ms > total - 300) return ease((total - ms) / 300);
  return 1;
}

/** 모래 더미: 쌓이는 동안 위에서 알갱이 줄기가 떨어지고, 다 쌓이면 둔덕 + 잔물결 + 작은 돌 */
export function drawSandPiles(g, piles, now, C, { still = false, cull = null } = {}) {
  for (const [id, s] of piles) {
    if (cull && !cull(s.x, s.y)) continue;
    const k = still ? 1 : clamp01((now - s.at) / SAND_GROW_MS);
    const grow = ease(k);
    const seed = hash(id.length, Math.round(s.x) + Math.round(s.y) * 7);
    const rx = 20 * (0.35 + 0.65 * grow), ry = 11 * (0.3 + 0.7 * grow);
    // 그림자 + 둔덕(세 겹)
    g.fillStyle = C.mgSandDark; g.globalAlpha = 0.5;
    g.beginPath(); g.ellipse(s.x + 2, s.y + 3, rx + 3, ry * 0.7, 0, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = C.mgSandDark;
    g.beginPath(); g.ellipse(s.x, s.y, rx, ry, 0, Math.PI, TAU); g.lineTo(s.x + rx, s.y); g.ellipse(s.x, s.y, rx, ry * 0.35, 0, 0, Math.PI); g.fill();
    g.fillStyle = C.mgSand;
    g.beginPath(); g.ellipse(s.x - 1, s.y - ry * 0.08, rx * 0.82, ry * 0.82, 0, Math.PI, TAU); g.fill();
    g.fillStyle = C.mgSandLight;
    g.beginPath(); g.ellipse(s.x - rx * 0.25, s.y - ry * 0.42, rx * 0.34, ry * 0.3, 0, 0, TAU); g.fill();
    // 바람 무늬 두 줄 + 작은 돌
    if (grow > 0.6) {
      g.strokeStyle = C.mgSandDark; g.lineWidth = 1; g.globalAlpha = (grow - 0.6) / 0.4;
      for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(s.x + 2, s.y - ry * (0.15 + i * 0.25), rx * (0.6 - i * 0.18), ry * 0.18, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      g.fillStyle = C.mapRockSeam;
      for (let i = 0; i < 3; i++) { const h2 = hash(seed, i); g.beginPath(); g.arc(s.x - rx * 0.6 + (h2 % (rx * 1.2)), s.y - 1 + ((h2 >> 8) % 4), 1.2 + (h2 % 2), 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    }
    // 쏟아지는 알갱이(쌓이는 동안만)
    if (k < 1) {
      const top = s.y - 46;
      for (let i = 0; i < 22; i++) {
        const h2 = hash(seed + i, 3);
        const ph = ((now / 420 + (h2 % 100) / 100) % 1);
        const gx = s.x + ((h2 >> 4) % 26) - 13 + Math.sin(ph * 3 + i) * 2 * (1 - grow);
        const gy = top + ph * (46 - ry * grow * 0.8);
        g.fillStyle = i % 3 ? C.mgSand : C.mgSandLight;
        g.globalAlpha = (1 - k) * 0.9;
        g.fillRect(gx, gy, 1.6, 2.4);
      }
      g.globalAlpha = 1;
    }
  }
}

/** 내 해치 통과: 문 반대편으로 넘어가는 순간(TRANSIT_SWAP_MS) 앞뒤로 화면이 어두워진다. 화면 좌표 */
export function drawTransitShade(g, w, h, transit, now, C) {
  if (!transit) return;
  const e = now - transit.at;
  const d = Math.abs(e - AIR.TRANSIT_SWAP_MS);
  const a = clamp01(1 - (d - 120) / 380);
  if (a <= 0) return;
  g.globalAlpha = a * 0.92;
  g.fillStyle = C.void;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
}

/** 질식 3초: 붉게 좁아지는 테두리 + 맥박(1.4Hz). k = 0..1 진행. 화면 좌표 */
export function drawSuffocation(g, w, h, k, time, C, still) {
  if (k == null) return;
  const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * TAU * 1.4);
  const inner = Math.min(w, h) * (0.62 - 0.4 * k - 0.05 * pulse);
  const grd = g.createRadialGradient(w / 2, h / 2, Math.max(10, inner), w / 2, h / 2, Math.max(w, h) * 0.75);
  grd.addColorStop(0, withAlpha(C.alarm, 0));
  grd.addColorStop(0.55, withAlpha(C.alarm, 0.35));
  grd.addColorStop(1, withAlpha(C.void, 0.95));
  g.globalAlpha = 0.45 + 0.45 * k;
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.12 + 0.3 * k;
  g.fillStyle = C.void;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
}

/** 질식 중 카메라 흔들림(웅웅): 확대·기울기·좌우 흔들림 값. 움직임 줄이기면 0 */
export function suffocationSway(k, time, still) {
  if (k == null || still) return { zoom: 1, rot: 0, dx: 0, dy: 0 };
  const a = 0.25 + 0.75 * k;
  return {
    zoom: 1 + 0.045 * a * Math.sin(time * TAU * 1.1),
    rot: 0.022 * a * Math.sin(time * TAU * 0.7),
    dx: 9 * a * Math.sin(time * TAU * 0.55),
    dy: 5 * a * Math.cos(time * TAU * 0.8),
  };
}
