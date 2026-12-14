// 첫 화면·대기실 배경. 별 2겹(아주 느린 흐름) 위에, 첫 화면(mode 'title')에서만:
//   왼쪽 아래 큰 행성 테두리 · 무중력으로 천천히 떠도는 승무원 둘과 유령 하나 · 가끔 멀리 지나가는 우주선
// 전부 Canvas 도형 + 토큰 색. 저사양·reduced-motion이면 정지 1회 렌더.
import { canvasDpr, getPref } from '../prefs.js';
import { colors } from './palette.js';
import { drawCharacterPose, colorHex } from './character.js';
import { reducedMotion } from '../audio.js';
import { drawMapScene } from './mapScenes.js';

let cv, g, stars = [], raf = 0, running = false, last = 0, time = 0, mode = 'room';
let floaters = [];
let ship = { x: -1, y: 0, next: 4 };
// 대기실(mode 'room'): 방 설정의 맵 장면(mapScenes.js) — 맵이 바뀌면 0.7초 교차 페이드
let sceneMap = 'ship', prevMap = null, fadeT = 1;
const FADE_S = 0.7;

function seedStars(w, h) {
  const n = Math.round((w * h) / 9000);
  stars = Array.from({ length: n }, (_, i) => ({
    x: Math.random() * w, y: Math.random() * h,
    layer: i % 3 === 0 ? 1 : 0, // 0 = 먼 별, 1 = 가까운 별
  }));
}

function seedFloaters(w, h) {
  const u = Math.min(w, h);
  floaters = [
    { color: 'cobalt', pose: 'alive', x: w * 0.4, y: h * 0.2, r: u * 0.028, vx: 6, vy: 2.5, rot: 0.3, vr: 0.12 },
    { color: 'amber', pose: 'alive', x: w * 0.56, y: h * 0.7, r: u * 0.02, vx: 4, vy: -2, rot: -0.6, vr: -0.08 },
    { color: 'silver', pose: 'ghost', x: w * 0.48, y: h * 0.86, r: u * 0.024, vx: -3, vy: -1.5, rot: 0, vr: 0 },
  ];
}

function resize() {
  const dpr = canvasDpr();
  const w = cv.clientWidth, h = cv.clientHeight;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  seedStars(w, h);
  seedFloaters(w, h);
  draw(0);
}

function drawPlanet(C, w, h) {
  const r = Math.max(w, h) * 0.42, cx = -r * 0.18, cy = h + r * 0.62;
  g.fillStyle = C.bg1; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.strokeStyle = C.line; g.lineWidth = 1.5;
  for (const k of [0.55, 0.72, 0.86]) { g.beginPath(); g.ellipse(cx, cy, r * k, r * k * 0.2, 0.18, Math.PI, Math.PI * 2); g.stroke(); }
  g.restore();
  g.strokeStyle = C.lineStrong; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.45, Math.PI * 1.95); g.stroke();
  // 고리
  g.strokeStyle = C.accentLine; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, r * 1.32, r * 0.2, 0.18, Math.PI * 1.03, Math.PI * 1.97); g.stroke();
}

function drawShip(C, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = C.mapHull; g.strokeStyle = C.mapHullEdge; g.lineWidth = 1.5 / s;
  g.beginPath(); g.moveTo(-60, 0); g.lineTo(-48, -9); g.lineTo(-10, -11); g.lineTo(-4, -19); g.lineTo(10, -19); g.lineTo(14, -11); g.lineTo(46, -8); g.lineTo(64, 0); g.lineTo(46, 7); g.lineTo(-48, 9); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = C.mapLamp; g.globalAlpha = 0.8;
  for (let i = -36; i < 40; i += 12) g.fillRect(i, -4, 6, 3);
  g.globalAlpha = 0.6; g.beginPath(); g.moveTo(-60, -4); g.lineTo(-78, 0); g.lineTo(-60, 4); g.closePath(); g.fill();
  g.globalAlpha = 1; g.restore();
}

function draw(dt) {
  const w = cv.clientWidth, h = cv.clientHeight;
  const C = colors();
  time += dt;
  g.clearRect(0, 0, w, h);
  if (mode === 'room') {
    fadeT = Math.min(1, fadeT + dt / FADE_S);
    const lite = getPref('lowSpec');
    if (prevMap && fadeT < 1) drawMapScene(g, prevMap, w, h, time, { lite });
    g.globalAlpha = prevMap ? fadeT : 1;
    drawMapScene(g, sceneMap, w, h, time, { lite });
    g.globalAlpha = 1;
    if (fadeT >= 1) prevMap = null;
    return;
  }
  g.fillStyle = C.text1;
  for (const s of stars) {
    s.x -= dt * (s.layer ? 3 : 1.2);
    if (s.x < 0) s.x += w;
    g.globalAlpha = s.layer ? 0.32 : 0.16;
    const r = s.layer ? 1.1 : 0.8;
    g.fillRect(s.x, s.y, r, r);
  }
  g.globalAlpha = 1;
  if (mode !== 'title') return;
  drawPlanet(C, w, h);
  // 멀리 지나가는 우주선 (약 30초마다, 화면 위쪽을 천천히 가로지름)
  if (ship.x < 0) { ship.next -= dt; if (ship.next <= 0) { ship.x = w + 120; ship.y = h * (0.08 + Math.random() * 0.14); } }
  else { ship.x -= dt * 34; drawShip(C, ship.x, ship.y + Math.sin(time * 0.8) * 2, Math.min(w, h) / 900); if (ship.x < -160) { ship.x = -1; ship.next = 26 + Math.random() * 10; } }
  // 떠도는 승무원(벽에 닿으면 반대로)
  for (const f of floaters) {
    f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
    if ((f.x < w * 0.34 && f.vx < 0) || (f.x > w * 0.62 && f.vx > 0)) f.vx *= -1; // 브랜드 글과 입력 판 사이 빈 하늘에서만
    if ((f.y < f.r * 2 && f.vy < 0) || (f.y > h - f.r * 2 && f.vy > 0)) f.vy *= -1;
    g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.globalAlpha = f.pose === 'ghost' ? 0.8 : 0.55;
    drawCharacterPose(g, 0, 0, f.r, colorHex(f.color), f.vx > 0 ? 1 : -1, false, 0, f.pose, time);
    g.restore();
  }
  g.globalAlpha = 1;
}

function loop(t) {
  if (!running) return;
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
  last = t;
  draw(dt);
  raf = requestAnimationFrame(loop);
}

export function initStars(canvas) {
  cv = canvas; g = cv.getContext('2d');
  new ResizeObserver(resize).observe(cv);
}

/** 대기실 배경 맵 장면 — 바뀌면 교차 페이드(reduced-motion·저사양이면 바로 바뀐 그림 한 장) */
export function setStarsMap(mapId) {
  const id = mapId ?? 'ship';
  if (id === sceneMap) return;
  prevMap = sceneMap; sceneMap = id; fadeT = 0;
  if (!running && cv) { fadeT = 1; prevMap = null; draw(0); }
}

/** on: 보이기 · m: 'title'(행성·떠도는 승무원·지나가는 배) | 'room'(별만) */
export function setStarsActive(on, m = 'room') {
  mode = m;
  cv.classList.toggle('hidden', !on);
  const still = getPref('lowSpec') || reducedMotion();
  if (on && !running && !still) { running = true; last = 0; raf = requestAnimationFrame(loop); }
  if (on && still) { running = false; resize(); }
  if (!on) { running = false; cancelAnimationFrame(raf); }
}
