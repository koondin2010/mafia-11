// 크리스마스 깜짝 장식(기간 한정 — 화면에 날짜는 쓰지 않는다).
//   첫 화면: 위쪽에 빨강·초록·하양 줄 전구(늘어진 전선 두 줄, 천천히 깜빡) + 내리는 눈 + 바닥 눈 둔덕
//   인게임: 맵마다 기본 스폰(긴급 테이블) 옆에 트리 + 선물 상자 — 그림만, 충돌·시야와 무관
// 색은 토큰(--xmas-*, --snow)만. glow·blur 없음, 깜빡임은 0.5Hz 이하, reduced-motion이면 정지.
import { canvasDpr, getPref } from '../prefs.js';
import { colors } from './palette.js';
import { reducedMotion } from '../audio.js';

/** 지금부터 한 달쯤(2027-01-19 0시 UTC 전까지) */
export const XMAS = Date.now() < Date.UTC(2027, 0, 19);

const BULB_KEYS = ['xmasRed', 'xmasGreen', 'xmasWhite'];

/* ───────── 첫 화면 ───────── */

let cv = null, g = null, raf = 0, running = false, last = 0, time = 0, flakes = [], W = 0, H = 0;
const still = () => reducedMotion() || getPref('lowSpec');

function resize() {
  const dpr = canvasDpr();
  W = cv.clientWidth; H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round((W * H) / (getPref('lowSpec') ? 16000 : 7000));
  flakes = Array.from({ length: n }, () => newFlake(true));
}

function newFlake(anywhere) {
  const r = 0.8 + Math.random() ** 2 * 2.6;
  return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, r, vy: 14 + r * 11 + Math.random() * 8, sway: 6 + Math.random() * 14, ph: Math.random() * 6.28 };
}

/** 늘어진 전선(2차 곡선) 위 점 */
const qpt = (a, c, b, t) => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

function drawGarland(C, y0, sag, span, offset, bulbR, idx0) {
  let idx = idx0;
  for (let x0 = -offset; x0 < W; x0 += span) {
    const a = { x: x0, y: y0 }, b = { x: x0 + span, y: y0 }, c = { x: x0 + span / 2, y: y0 + sag * 2 };
    g.strokeStyle = C.xmasWire; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(c.x, c.y, b.x, b.y); g.stroke();
    const n = Math.max(4, Math.round(span / (bulbR * 7.5)));
    for (let i = 1; i < n; i++) {
      const p = qpt(a, c, b, i / n);
      drawBulb(C, p.x, p.y, bulbR, idx++);
    }
  }
}

function drawBulb(C, x, y, r, i) {
  const key = BULB_KEYS[i % 3];
  // 천천히 숨쉬듯 밝아졌다 어두워짐(0.35~0.5Hz, 이웃끼리 엇갈림)
  const lit = still() ? 1 : 0.62 + 0.38 * Math.sin(time * 2 * Math.PI * (0.35 + (i % 4) * 0.04) + i * 1.7);
  g.fillStyle = C.xmasCap;
  g.fillRect(x - r * 0.45, y, r * 0.9, r * 0.7);
  g.globalAlpha = lit;
  g.fillStyle = C[key];
  g.beginPath(); g.ellipse(x, y + r * 1.55, r * 0.78, r * 1.05, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = lit * 0.7;
  g.fillStyle = C.snow;
  g.beginPath(); g.ellipse(x - r * 0.28, y + r * 1.25, r * 0.2, r * 0.34, -0.3, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
}

function drawDrift(C) {
  const h = Math.max(10, H * 0.035);
  g.fillStyle = C.snow;
  g.globalAlpha = 0.9;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 20; x += 20) {
    const y = H - h * (0.55 + 0.25 * Math.sin(x * 0.011) + 0.2 * Math.sin(x * 0.027 + 1.3));
    g.lineTo(x, y);
  }
  g.lineTo(W, H); g.closePath(); g.fill();
  g.globalAlpha = 1;
}

function drawTitle(dt) {
  if (!W) return;
  const C = colors();
  g.clearRect(0, 0, W, H);
  // 눈
  g.fillStyle = C.snow;
  for (const f of flakes) {
    if (dt) {
      f.y += f.vy * dt;
      f.x += Math.sin(time * 0.7 + f.ph) * f.sway * dt;
      if (f.y > H + 6) Object.assign(f, newFlake(false));
      if (f.x < -6) f.x = W + 4; else if (f.x > W + 6) f.x = -4;
    }
    g.globalAlpha = f.r > 2 ? 0.9 : 0.6;
    g.beginPath(); g.arc(f.x, f.y, f.r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  drawDrift(C);
  // 줄 전구 두 줄(뒤 줄은 작게, 반 칸 엇갈려)
  const span = Math.max(180, Math.min(300, W / 4.5));
  const u = Math.min(W, H);
  drawGarland(C, -2, Math.max(16, H * 0.05), span, span / 2, Math.max(3.2, u * 0.0085), 1);
  drawGarland(C, -2, Math.max(10, H * 0.03), span, 0, Math.max(3.8, u * 0.0105), 0);
}

function loop(ts) {
  if (!running) return;
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
  last = ts; time += dt;
  if (!document.hidden) drawTitle(dt);
  raf = requestAnimationFrame(loop);
}

/** 첫 화면 캔버스 시작/정지 (XMAS가 아니면 숨김) */
export function setXmasTitle(on) {
  if (!cv) {
    cv = document.getElementById('xmas-fx');
    if (!cv) return;
    g = cv.getContext('2d');
    new ResizeObserver(() => { if (!cv.classList.contains('hidden')) { resize(); drawTitle(0); } }).observe(cv);
  }
  const show = on && XMAS;
  cv.classList.toggle('hidden', !show);
  if (!show) { running = false; cancelAnimationFrame(raf); return; }
  resize();
  drawTitle(0);
  if (still()) { running = false; return; }
  if (!running) { running = true; last = 0; raf = requestAnimationFrame(loop); }
}

/* ───────── 인게임: 스폰 옆 트리 + 선물 ───────── */

/** 트리 자리(타일): 긴급 테이블 오른쪽 위 대각선 — 테이블(4×4)과 스폰 원(4.5타일) 사이 */
export function xmasTreeSpot(map) {
  const e = map?.emergency;
  return e ? { x: e.x + 3.15, y: e.y - 1.35 } : null;
}

function box(g, C, x, y, w, h, d, key, ribbonKey) {
  // 3/4 시점 상자: 윗면(d) + 정면(h)
  g.fillStyle = C[key];
  g.fillRect(x, y + d, w, h);
  g.fillStyle = C[key];
  g.fillRect(x, y, w, d);
  g.fillStyle = C.snow; g.globalAlpha = 0.28; g.fillRect(x, y, w, d); g.globalAlpha = 1; // 윗면 밝게
  g.fillStyle = C.void; g.globalAlpha = 0.16; g.fillRect(x + w * 0.62, y + d, w * 0.38, h); g.globalAlpha = 1; // 정면 오른쪽 그늘
  // 리본(세로 + 윗면 가로) + 매듭
  g.fillStyle = C[ribbonKey];
  const rw = Math.max(2, w * 0.14);
  g.fillRect(x + w / 2 - rw / 2, y, rw, d + h);
  g.fillRect(x, y + d / 2 - rw / 3, w, rw * 0.66);
  g.beginPath();
  g.ellipse(x + w / 2 - rw * 0.9, y - rw * 0.2, rw * 0.9, rw * 0.55, -0.5, 0, Math.PI * 2);
  g.ellipse(x + w / 2 + rw * 0.9, y - rw * 0.2, rw * 0.9, rw * 0.55, 0.5, 0, Math.PI * 2);
  g.fill();
}

function star(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

/** 월드 좌표(applyCamera 상태)에서 그린다. 플레이어보다 먼저 — 사람은 늘 트리 앞에 */
export function drawXmasSpawn(g, map, ts, time, C, stillMode) {
  if (!XMAS) return;
  const spot = xmasTreeSpot(map);
  if (!spot) return;
  const bx = spot.x * ts, by = spot.y * ts; // 트리 발치 가운데
  const Wd = ts * 1.75;
  // 바닥 그림자
  g.fillStyle = C.void; g.globalAlpha = 0.28;
  g.beginPath(); g.ellipse(bx, by + ts * 0.08, Wd * 0.62, ts * 0.3, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  // 줄기 + 화분
  g.fillStyle = C.xmasTrunk;
  g.fillRect(bx - ts * 0.13, by - ts * 0.42, ts * 0.26, ts * 0.42);
  g.fillStyle = C.xmasRed;
  g.fillRect(bx - ts * 0.32, by - ts * 0.24, ts * 0.64, ts * 0.32);
  g.fillStyle = C.void; g.globalAlpha = 0.2; g.fillRect(bx + ts * 0.08, by - ts * 0.24, ts * 0.24, ts * 0.32); g.globalAlpha = 1;
  // 잎 세 단(왼쪽 밝게, 오른쪽 그늘)
  const tiers = [[0.36, 1.0, 1.0], [0.95, 0.8, 0.82], [1.5, 0.6, 0.66]]; // [바닥 높이(타일), 폭 비율, 단 높이(타일)]
  for (const [lift, wf, th] of tiers) {
    const y0 = by - ts * lift, w = Wd * wf, top = y0 - ts * th;
    g.fillStyle = C.xmasTree;
    g.beginPath(); g.moveTo(bx - w / 2, y0); g.lineTo(bx, top); g.lineTo(bx + w / 2, y0); g.closePath(); g.fill();
    g.fillStyle = C.xmasTreeDark;
    g.beginPath(); g.moveTo(bx, top); g.lineTo(bx + w / 2, y0); g.lineTo(bx + w * 0.08, y0); g.closePath(); g.fill();
    // 끝에 얹힌 눈
    g.fillStyle = C.snow; g.globalAlpha = 0.85;
    g.beginPath(); g.ellipse(bx - w * 0.3, y0 - ts * 0.04, w * 0.14, ts * 0.06, 0.25, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  // 장식 공 + 작은 전구(천천히 깜빡)
  const balls = [[-0.42, 0.55, 'xmasRed'], [0.3, 0.7, 'xmasWhite'], [-0.1, 1.15, 'xmasGold'], [0.32, 1.28, 'xmasRed'], [-0.3, 1.62, 'xmasWhite'], [0.12, 1.88, 'xmasRed'], [-0.05, 2.25, 'xmasWhite']];
  balls.forEach(([dx, dy, key], i) => {
    g.fillStyle = C[key];
    g.beginPath(); g.arc(bx + dx * ts, by - dy * ts, ts * 0.1, 0, Math.PI * 2); g.fill();
    const lit = stillMode ? 1 : 0.55 + 0.45 * Math.sin(time * 2 * Math.PI * 0.4 + i * 2.1);
    g.globalAlpha = lit;
    g.fillStyle = C[BULB_KEYS[i % 3]];
    g.beginPath(); g.arc(bx + (dx * -0.8 + 0.06) * ts, by - (dy + 0.18) * ts, ts * 0.055, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  });
  // 꼭대기 별
  g.fillStyle = C.xmasGold;
  star(g, bx, by - ts * 2.2 - ts * 0.1, ts * 0.24);
  // 선물 상자 셋(발치 왼쪽·오른쪽·앞)
  box(g, C, bx - ts * 1.25, by - ts * 0.3, ts * 0.62, ts * 0.42, ts * 0.18, 'xmasGreen', 'xmasRed');
  box(g, C, bx + ts * 0.55, by - ts * 0.22, ts * 0.52, ts * 0.36, ts * 0.16, 'xmasRed', 'xmasWhite');
  box(g, C, bx - ts * 0.42, by + ts * 0.06, ts * 0.7, ts * 0.3, ts * 0.16, 'xmasWhite', 'xmasGreen');
}
