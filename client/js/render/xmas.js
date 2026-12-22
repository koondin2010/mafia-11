// 크리스마스 깜짝 장식(매년 12월·1월 — 화면에 날짜는 쓰지 않는다).
//   첫 화면: 위쪽에 빨강·초록·하양 줄 전구(늘어진 전선 두 줄, 천천히 깜빡) + 내리는 눈 + 바닥 눈 둔덕
//   인게임: 허브 벽 옆 트리 + 방 곳곳 선물 상자 + 바닥에 드문드문 눈 — 그림만, 충돌·시야와 무관
// 색은 토큰(--xmas-*, --snow)만. glow·blur 없음, 깜빡임은 0.5Hz 이하, reduced-motion이면 정지.
import { canvasDpr, getPref } from '../prefs.js';
import { colors } from './palette.js';
import { reducedMotion } from '../audio.js';
import { TILE_CODE } from '/shared/constants.js';
import { placeFloorItems } from './mapDecor.js';

/** 매년 12월·1월 내내(보는 사람 기기의 날짜 기준) */
const MONTH = new Date().getMonth();
export const XMAS = MONTH === 11 || MONTH === 0;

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

/* ───────── 인게임 배치(맵마다 한 번 계산, 결정적) ───────── */

const placed = new WeakMap();
const FLOOR = new Set([TILE_CODE.ROOM, TILE_CODE.HALL]);
const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function xmasLayout(map) { return layout(map); }

function layout(map) {
  if (placed.has(map)) return placed.get(map);
  const W = map.width, Hh = map.height;
  const code = (x, y) => (x >= 0 && y >= 0 && x < W && y < Hh ? map.tileCodes[y * W + x] : TILE_CODE.VOID);
  const busy = new Set();
  const mark = (x, y, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) busy.add(`${x + i},${y + j}`); };
  for (const o of map.objects ?? []) if (o.x != null) mark(Math.floor(o.x) - 1, Math.floor(o.y) - 1, 3, 3); // 미션·벤트·승강 지점 둘레는 비움
  for (const s of map.stations ?? []) mark(Math.floor(s.x) - 1, Math.floor(s.y) - 1, 3, 3);
  for (const p of map.props ?? []) mark(p.x, p.y, p.w, p.h);
  for (const it of placeFloorItems(map)) if (!it.flat) mark(it.x, it.y, it.w, it.h);
  for (const d of map.doors ?? []) for (const [x, y] of d.tiles) mark(x - 1, y - 1, 3, 3);
  for (const i of map.grid?.shapes?.cuts.keys() ?? []) mark(i % W, Math.floor(i / W)); // 대각선·곡선 벽 칸
  const free = (x, y) => code(x, y) === TILE_CODE.ROOM && !busy.has(`${x},${y}`);
  const wallAbove = (x, y) => !FLOOR.has(code(x, y - 1)) && code(x, y - 1) !== TILE_CODE.PROP;
  const roomOf = (x, y) => map.roomGrid[y * W + x];

  // 트리: 허브에서 위쪽 벽에 붙은 빈 칸(양옆도 비어 있음) 중 긴급 테이블에서 가장 가까운 곳 — 테이블 바로 위 칸은 피함
  const e = map.emergency, hub = map.rooms.findIndex((r) => r.id === map.hubRoomId);
  let tree = null, best = Infinity;
  for (let y = 1; y < Hh; y++) for (let x = 1; x < W - 1; x++) {
    if (roomOf(x, y) !== hub || !free(x, y) || !free(x - 1, y) || !free(x + 1, y) || !wallAbove(x, y)) continue;
    const dx = x + 0.5 - e.x, dy = y + 0.5 - e.y;
    if (Math.abs(dx) < 3) continue; // 테이블 정면 위는 비워 둔다
    const d = dx * dx + dy * dy;
    if (d < best) { best = d; tree = { x: x + 0.5, y: y + 0.9 }; }
  }
  if (!tree) { // 위쪽 벽이 없는 허브(협곡 메사): 가장자리(옆이 바닥이 아닌 칸) 중 테이블에서 떨어진 가장 가까운 곳
    for (let y = 1; y < Hh; y++) for (let x = 1; x < W - 1; x++) {
      if (roomOf(x, y) !== hub || !free(x, y)) continue;
      const edge = !FLOOR.has(code(x - 1, y)) || !FLOOR.has(code(x + 1, y)) || !FLOOR.has(code(x, y - 1)) || !FLOOR.has(code(x, y + 1));
      const dx = x + 0.5 - e.x, dy = y + 0.5 - e.y, d = dx * dx + dy * dy;
      if (edge && d >= 20 && d < best) { best = d; tree = { x: x + 0.5, y: y + 0.9 }; }
    }
  }
  if (tree) mark(Math.floor(tree.x) - 2, Math.floor(tree.y) - 1, 5, 3);

  // 선물: 방마다 한 곳씩(벽 쪽 빈 칸을 결정적으로), 전체 방의 절반쯤 + 트리 발치 둘
  const gifts = [];
  const keys = [['xmasRed', 'xmasWhite'], ['xmasGreen', 'xmasRed'], ['xmasWhite', 'xmasGreen'], ['xmasGold', 'xmasRed']];
  if (tree) {
    gifts.push({ x: tree.x - 1.05, y: tree.y - 0.1, s: 0.95, k: 1 }, { x: tree.x + 0.95, y: tree.y, s: 0.8, k: 0 });
  }
  map.rooms.forEach((r, ri) => {
    if (ri === hub || hash(ri, 7, map.width) > 0.55) return;
    const cand = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (roomOf(x, y) !== ri || !free(x, y)) continue;
      const nearWall = !FLOOR.has(code(x - 1, y)) || !FLOOR.has(code(x + 1, y)) || wallAbove(x, y);
      if (nearWall) cand.push([x, y]);
    }
    if (!cand.length) return;
    const [x, y] = cand[Math.floor(hash(ri, 3, map.height) * cand.length)];
    mark(x, y);
    const n = hash(x, y, 5) < 0.45 ? 2 : 1;
    gifts.push({ x: x + 0.5, y: y + 0.75, s: 1, k: Math.floor(hash(x, y, 9) * 4) });
    if (n === 2) {
      const nx = free(x + 1, y) ? x + 1 : free(x - 1, y) ? x - 1 : null;
      if (nx != null) { mark(nx, y); gifts.push({ x: nx + 0.45, y: y + 0.82, s: 0.75, k: Math.floor(hash(nx, y, 9) * 4) }); }
    }
  });
  gifts.forEach((g) => { g.keys = keys[g.k % 4]; });
  gifts.sort((a, b) => a.y - b.y);

  // 바닥 눈: 칸마다 결정적으로 드문드문, 벽 밑에는 조금 더(쌓인 듯)
  const snow = [];
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    if (!FLOOR.has(code(x, y)) || map.grid?.shapes?.cuts.has(y * W + x)) continue;
    const p = wallAbove(x, y) ? 0.42 : 0.13;
    if (hash(x, y, 1) >= p) continue;
    const blobs = 3 + Math.floor(hash(x, y, 2) * 3);
    const parts = [];
    for (let i = 0; i < blobs; i++) parts.push([hash(x, y, 10 + i), wallAbove(x, y) ? 0.1 + hash(x, y, 20 + i) * 0.25 : hash(x, y, 20 + i), 0.13 + hash(x, y, 30 + i) * 0.2]);
    snow.push({ x, y, parts });
  }
  const out = { tree, gifts, snow };
  placed.set(map, out);
  return out;
}

function drawTree(g, C, bx, by, ts, time, stillMode, shadow = true) {
  const Wd = ts * 1.75;
  if (shadow) {
    g.fillStyle = C.void; g.globalAlpha = 0.28;
    g.beginPath(); g.ellipse(bx, by + ts * 0.08, Wd * 0.62, ts * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = C.xmasTrunk;
  g.fillRect(bx - ts * 0.13, by - ts * 0.42, ts * 0.26, ts * 0.42);
  g.fillStyle = C.xmasRed;
  g.fillRect(bx - ts * 0.32, by - ts * 0.24, ts * 0.64, ts * 0.32);
  g.fillStyle = C.void; g.globalAlpha = 0.2; g.fillRect(bx + ts * 0.08, by - ts * 0.24, ts * 0.24, ts * 0.32); g.globalAlpha = 1;
  const tiers = [[0.36, 1.0, 1.0], [0.95, 0.8, 0.82], [1.5, 0.6, 0.66]]; // [바닥 높이(타일), 폭 비율, 단 높이(타일)]
  for (const [lift, wf, th] of tiers) {
    const y0 = by - ts * lift, w = Wd * wf, top = y0 - ts * th;
    g.fillStyle = C.xmasTree;
    g.beginPath(); g.moveTo(bx - w / 2, y0); g.lineTo(bx, top); g.lineTo(bx + w / 2, y0); g.closePath(); g.fill();
    g.fillStyle = C.xmasTreeDark;
    g.beginPath(); g.moveTo(bx, top); g.lineTo(bx + w / 2, y0); g.lineTo(bx + w * 0.08, y0); g.closePath(); g.fill();
    g.fillStyle = C.snow; g.globalAlpha = 0.85;
    g.beginPath(); g.ellipse(bx - w * 0.3, y0 - ts * 0.04, w * 0.14, ts * 0.06, 0.25, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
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
  g.fillStyle = C.xmasGold;
  star(g, bx, by - ts * 2.3, ts * 0.24);
}

/** 바닥 눈(맵 바로 위, 소품·사람 아래) — 화면 안 칸만 */
export function drawXmasFloor(g, map, ts, C, view) {
  if (!XMAS || !map?.tileCodes) return;
  const { snow } = layout(map);
  g.fillStyle = C.snow;
  for (const s of snow) {
    if (s.x + 1 < view.x0 / ts || s.x > view.x1 / ts || s.y + 1 < view.y0 / ts || s.y > view.y1 / ts) continue;
    for (const [fx, fy, r] of s.parts) {
      g.globalAlpha = 0.42;
      g.beginPath(); g.ellipse((s.x + 0.15 + fx * 0.7) * ts, (s.y + 0.15 + fy * 0.7) * ts, r * ts * 1.3, r * ts * 0.75, 0, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** 트리·선물(월드 좌표, applyCamera 상태). 플레이어보다 먼저 — 사람은 늘 앞에. 그림만, 충돌·시야와 무관 */
export function drawXmasSpawn(g, map, ts, time, C, stillMode) {
  if (!XMAS || !map?.tileCodes) return;
  const { tree, gifts } = layout(map);
  if (tree) drawTree(g, C, tree.x * ts, tree.y * ts, ts, time, stillMode);
  for (const p of gifts) {
    const w = ts * 0.58 * p.s, h = ts * 0.36 * p.s, d = ts * 0.17 * p.s;
    const x = p.x * ts - w / 2, y = p.y * ts - h - d;
    g.fillStyle = C.void; g.globalAlpha = 0.25;
    g.beginPath(); g.ellipse(p.x * ts, p.y * ts, w * 0.62, ts * 0.1, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    box(g, C, x, y, w, h, d, p.keys[0], p.keys[1]);
  }
}

/**
 * 트리는 구조물이 아니라 장식이라 시야(안개)와 상관없이 늘 보인다 — 안개를 그린 뒤 한 번 더 얹는다.
 * 사람은 늘 트리 앞이라, 화면에 보이는 사람(이름표 포함) 자리는 지운 뒤 얹는다(따로 그린 캔버스에서 destination-out).
 * @param {{x:number,y:number}[]} people 이번 프레임에 그린 다른 사람들의 월드 좌표
 */
let over = null;
export function drawXmasTreeOver(g, map, ts, time, C, stillMode, people, view) {
  if (!XMAS || !map?.tileCodes) return;
  const { tree } = layout(map);
  if (!tree) return;
  const bx = tree.x * ts, by = tree.y * ts;
  if (bx + ts * 2 < view.x0 || bx - ts * 2 > view.x1 || by + ts < view.y0 || by - ts * 3 > view.y1) return;
  const cw = g.canvas.width, ch = g.canvas.height;
  if (!over) over = document.createElement('canvas');
  if (over.width !== cw || over.height !== ch) { over.width = cw; over.height = ch; }
  const o = over.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, cw, ch);
  o.setTransform(g.getTransform());
  drawTree(o, C, bx, by, ts, time, stillMode, false);
  o.globalCompositeOperation = 'destination-out';
  o.fillStyle = C.void;
  const R = 13; // playerRender BODY_R
  for (const p of people) {
    if (Math.abs(p.x - bx) > ts * 4 || Math.abs(p.y - by) > ts * 4) continue;
    o.fillRect(p.x - R * 1.35, p.y - R * 2.25, R * 2.7, R * 3.6); // 몸·모자·발판
    o.fillRect(p.x - ts * 2, p.y - R * 2.25 - 13, ts * 4, 13); // 이름표
  }
  o.globalCompositeOperation = 'source-over';
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(over, 0, 0);
  g.restore();
}
