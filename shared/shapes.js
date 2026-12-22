// 반쯤 막힌 칸(대각선·곡선 벽) — 서버 판정(physics)·클라 예측·그림·봇·맵 검증이 모두 같은 결과를 쓴다.
// 맵 데이터(타일·방)만으로 결정적으로 계산한다. 칸 단위 그리드는 그대로 두고,
// "바닥 칸 일부만 벽"인 칸에 한 줄(현)로 자른 볼록 다각형을 붙인다(그 칸은 그리드상 바닥 = 시야·길찾기 그대로).
//  - 대각선: 방 모서리를 45° 계단으로 깎은 곳(계단이 3칸 이상 이어질 때만) → 계단 칸을 반으로 잘라 곧은 대각선 벽
//  - 곡선: 둥근 방(shape 'round') → 방의 계단 안에 꼭 맞는 타원을 따라 칸마다 현으로 자름
// 좌표는 타일 단위. 다각형의 벽 쪽은 n·p > d.
import { TILE_CODE } from './constants.js';

const MIN_RUN = 3; // 대각선으로 바꿀 계단 최소 길이(칸)
const MIN_AREA = 0.02; // 이보다 얇은 조각은 무시(1px 미만)
const SAMPLES = 1440;

const codeOf = (map) => (typeof map.tiles === 'string' ? (i) => map.tiles[i] : (i) => String(map.tiles[i]));
const roomOf = (map) => (typeof map.roomGrid === 'string'
  ? (i) => { const c = map.roomGrid.charCodeAt(i); return c === 46 ? -1 : c - 97; }
  : (i) => map.roomGrid[i]);

/** 단위 칸 [x,x+1]×[y,y+1]을 반평면 n·p ≥ d 로 자른 다각형(벽 쪽) */
function clipSquare(x, y, n, d) {
  const sq = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
  const out = [];
  const f = (p) => n[0] * p[0] + n[1] * p[1] - d;
  for (let i = 0; i < 4; i++) {
    const a = sq[i], b = sq[(i + 1) % 4], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const area = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };

/** 다각형이 칸의 변(side: 0 위·1 오른쪽·2 아래·3 왼쪽)에 닿은 길이 */
export function touchLen(poly, x, y, side) {
  const on = (p) => (side === 0 ? Math.abs(p[1] - y) < 1e-6 : side === 1 ? Math.abs(p[0] - x - 1) < 1e-6 : side === 2 ? Math.abs(p[1] - y - 1) < 1e-6 : Math.abs(p[0] - x) < 1e-6);
  let len = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (on(a) && on(b)) len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

function makeCut(x, y, a, b, outward, kind) {
  // 현 a→b, 벽 쪽 법선 n(outward 방향), 그 칸을 자른 다각형
  let n = [b[1] - a[1], a[0] - b[0]];
  const len = Math.hypot(n[0], n[1]);
  if (len < 1e-9) return null;
  n = [n[0] / len, n[1] / len];
  if (n[0] * outward[0] + n[1] * outward[1] < 0) n = [-n[0], -n[1]];
  const d = n[0] * a[0] + n[1] * a[1];
  const poly = clipSquare(x, y, n, d);
  if (poly.length < 3 || area(poly) < MIN_AREA) return null;
  // 현은 그림(벽 정면)을 위해 왼쪽 → 오른쪽 순서로
  const [p, q] = a[0] <= b[0] ? [a, b] : [b, a];
  return { x, y, a: p, b: q, n, d, poly, kind, area: area(poly) };
}

/**
 * @param {{width:number,height:number,tiles:string|ArrayLike<number>,roomGrid:string|ArrayLike<number>,rooms:Array}} map
 * @returns {{ cuts: Map<number, object>, roundK: Map<number, {ka,kb,cx,cy,rx,ry}> }}
 */
export function mapShapes(map) {
  const W = map.width, H = map.height;
  const code = codeOf(map), room = roomOf(map);
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const c = (x, y) => (inb(x, y) ? code(y * W + x) : TILE_CODE.VOID);
  const open = (x, y) => { const t = c(x, y); return t === TILE_CODE.ROOM || t === TILE_CODE.HALL; };
  const solid = (x, y) => { const t = c(x, y); return t === TILE_CODE.WALL || t === TILE_CODE.VOID; };
  const floorish = (x, y) => open(x, y) || c(x, y) === TILE_CODE.PROP;
  const cuts = new Map();
  const roundK = new Map();
  const roundIdx = new Set();
  (map.rooms ?? []).forEach((r, ri) => { if (r.shape === 'round') roundIdx.add(r.index ?? ri); });

  // ── 곡선: 둥근 방
  (map.rooms ?? []).forEach((r, ri0) => {
    if (r.shape !== 'round') return;
    const ri = r.index ?? ri0;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, A = r.w / 2, B = r.h / 2;
    // 방 계단 안에 꼭 맞는 타원(가로·세로 배율 따로) — 곡선이 벽·바깥·낭떠러지 칸을 지나지 않아야 한다(소품 칸은 가구라 괜찮다).
    // 타원 식 f = (dx/rx)² + (dy/ry)²은 축마다 따로라 칸(사각형) 위 최솟값·최댓값을 바로 구한다: 곡선이 칸을 지남 ⇔ min < 1 < max
    const M = 0.03; // 여유
    const blocked = [];
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      const tt = c(x, y);
      if (tt === TILE_CODE.WALL || tt === TILE_CODE.VOID || tt === TILE_CODE.CHASM) blocked.push([x - M - cx, y - M - cy, x + 1 + M - cx, y + 1 + M - cy]);
    }
    const fits = (ka, kb) => {
      const rx = ka * A, ry = kb * B;
      for (const [x0, y0, x1, y1] of blocked) {
        const nx = x0 > 0 ? x0 : x1 < 0 ? x1 : 0, ny = y0 > 0 ? y0 : y1 < 0 ? y1 : 0;
        const fx = Math.max(x0 * x0, x1 * x1), fy = Math.max(y0 * y0, y1 * y1);
        const lo = (nx / rx) ** 2 + (ny / ry) ** 2, hi = fx / (rx * rx) + fy / (ry * ry);
        if (lo < 1 && hi > 1) return false;
      }
      return true;
    };
    let best = null;
    for (let ka = 0.86; ka <= 1.0001; ka += 0.01) {
      if (!fits(ka, 0.6)) continue;
      let lo = 0.6, hi = 1.0;
      if (fits(ka, hi)) lo = hi;
      else for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (fits(ka, m)) lo = m; else hi = m; }
      if (!best || ka * lo > best[0] * best[1]) best = [ka, lo];
    }
    if (!best) return;
    const [ka, kb] = best;
    roundK.set(ri, { ka, kb, cx, cy, rx: ka * A, ry: kb * B });
    const pt = (t) => [cx + ka * A * Math.cos(t), cy + kb * B * Math.sin(t)];
    // 곡선을 칸 경계에서 잘라 칸마다 [들어온 점, 나간 점] 조각을 모은다
    const pieces = new Map(); // tile idx → [[enter, exit], ...]
    let cur = null, curTile = -1;
    const tileOf = (p) => [Math.floor(p[0]), Math.floor(p[1])];
    const flush = (exitPt) => { if (curTile < 0) return; if (!pieces.has(curTile)) pieces.set(curTile, []); pieces.get(curTile).push([cur, exitPt]); };
    let prev = pt(0);
    { const [tx, ty] = tileOf(prev); curTile = ty * W + tx; cur = prev; }
    const startTile = curTile;
    for (let i = 1; i <= SAMPLES; i++) {
      const p = pt((i / SAMPLES) * Math.PI * 2);
      // prev→p 사이 칸 경계 교차점(세로선·가로선)을 순서대로
      const hits = [];
      const [x0, y0] = prev, [x1, y1] = p;
      for (let gx = Math.min(Math.floor(x0), Math.floor(x1)) + 1; gx <= Math.max(Math.floor(x0), Math.floor(x1)); gx++) hits.push((gx - x0) / (x1 - x0));
      for (let gy = Math.min(Math.floor(y0), Math.floor(y1)) + 1; gy <= Math.max(Math.floor(y0), Math.floor(y1)); gy++) hits.push((gy - y0) / (y1 - y0));
      hits.sort((u, v) => u - v);
      for (const t of hits) {
        const q = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
        flush(q);
        const mid = [x0 + (x1 - x0) * Math.min(1, t + 1e-6), y0 + (y1 - y0) * Math.min(1, t + 1e-6)];
        const [tx, ty] = tileOf(mid);
        curTile = ty * W + tx; cur = q;
      }
      prev = p;
    }
    // 시작 칸으로 돌아왔으면 첫 조각과 이어 붙인다
    if (curTile === startTile && pieces.has(startTile)) { const arr = pieces.get(startTile); arr[0] = [cur, arr[0][1]]; }
    else flush(prev);
    // 낭떠러지와 맞닿은 둥근 방(협곡 메사)은 곡선을 만들지 않는다 — 가장자리가 벽이 아니라 조각만 남는다
    let nearChasm = false;
    for (let y = r.y - 1; y <= r.y + r.h && !nearChasm; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) if (c(x, y) === TILE_CODE.CHASM) { nearChasm = true; break; }
    if (nearChasm) { roundK.delete(ri); return; }
    const mine = new Map();
    for (const [i, arr] of pieces) {
      const x = i % W, y = (i / W) | 0;
      if (room(i) !== ri || c(x, y) !== TILE_CODE.ROOM) continue;
      const a = arr[0][0], b = arr[arr.length - 1][1];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const cut = makeCut(x, y, a, b, [mid[0] - cx, mid[1] - cy], 'curve');
      if (!cut) continue;
      // 벽 쪽이 복도·다른 방 바닥에 닿으면(출입구) 막지 않는다
      const nb = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]];
      let mouth = false;
      for (let s = 0; s < 4; s++) {
        if (touchLen(cut.poly, x, y, s) < 0.05) continue;
        const [nx, ny] = nb[s];
        if (open(nx, ny) && room(ny * W + nx) !== ri) mouth = true;
      }
      if (!mouth) mine.set(i, cut);
    }
    // 출입구 옆에 1~2칸만 남은 곡선 토막은 빼고(곧은 계단과 섞여 이상해 보임) 3칸 이상 이어진 곡선만
    const seen = new Set();
    for (const i of mine.keys()) {
      if (seen.has(i)) continue;
      const comp = [i]; seen.add(i);
      for (let k = 0; k < comp.length; k++) {
        const x = comp[k] % W, y = (comp[k] / W) | 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const j = (y + oy) * W + x + ox;
          if (!seen.has(j) && mine.has(j)) { seen.add(j); comp.push(j); }
        }
      }
      if (comp.length >= MIN_RUN) for (const j of comp) cuts.set(j, mine.get(j));
    }
  });

  // ── 대각선: 45° 계단(둥근 방 제외)
  const DIAG = [ // 벽 모서리 · 벽이어야 할 두 이웃 · 바닥이어야 할 두 이웃 · 계단 방향 · 현(왼→오)
    { s: [[-1, 0], [0, -1], [-1, -1]], o: [[1, 0], [0, 1]], dir: [1, -1], a: [0, 1], b: [1, 0], out: [-1, -1] }, // 왼쪽 위
    { s: [[1, 0], [0, -1], [1, -1]], o: [[-1, 0], [0, 1]], dir: [1, 1], a: [0, 0], b: [1, 1], out: [1, -1] }, // 오른쪽 위
    { s: [[-1, 0], [0, 1], [-1, 1]], o: [[1, 0], [0, -1]], dir: [1, 1], a: [0, 0], b: [1, 1], out: [-1, 1] }, // 왼쪽 아래
    { s: [[1, 0], [0, 1], [1, 1]], o: [[-1, 0], [0, -1]], dir: [1, -1], a: [0, 1], b: [1, 0], out: [1, 1] }, // 오른쪽 아래
  ];
  for (const D of DIAG) {
    // 소품 칸도 계단의 한 칸으로 센다(소품 칸은 원래 막힌 칸 — 판정은 그대로, 그림에서 소품 뒤로 대각선이 이어진다)
    const isC = (x, y) => floorish(x, y) && !roundIdx.has(room(y * W + x)) && D.s.every(([ox, oy]) => solid(x + ox, y + oy)) && D.o.every(([ox, oy]) => floorish(x + ox, y + oy));
    const seen = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (seen.has(y * W + x) || !isC(x, y)) continue;
      // 계단 시작점으로 거슬러 올라간 뒤 끝까지
      let sx = x, sy = y;
      while (isC(sx - D.dir[0], sy - D.dir[1])) { sx -= D.dir[0]; sy -= D.dir[1]; }
      const run = [];
      for (let qx = sx, qy = sy; isC(qx, qy); qx += D.dir[0], qy += D.dir[1]) { run.push([qx, qy]); seen.add(qy * W + qx); }
      if (run.length < MIN_RUN) continue;
      for (const [qx, qy] of run) {
        if (cuts.has(qy * W + qx)) continue;
        const cut = makeCut(qx, qy, [qx + D.a[0], qy + D.a[1]], [qx + D.b[0], qy + D.b[1]], D.out, 'diag');
        if (cut) cuts.set(qy * W + qx, cut);
      }
    }
  }
  return { cuts, roundK };
}

/** 점 p가 다각형(볼록) 안인가 */
export function inConvex(poly, px, py) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const cr = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    if (Math.abs(cr) < 1e-12) continue;
    const s = cr > 0 ? 1 : -1;
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}
