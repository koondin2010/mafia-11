// 이동·충돌 핵심 — 서버(movement.js)와 클라(예측)가 같은 함수를 써서 결과가 어긋나지 않게 한다.
// 단위: px. 플레이어는 반지름 r의 원, 막힌 타일은 TILE×TILE 사각형(AABB).
// 대각선·곡선 벽(shared/shapes.js)은 바닥 칸 안의 볼록 다각형으로 따로 막는다.
import { WORLD, TILE_CODE } from './constants.js';
import { mapShapes } from './shapes.js';
import { propPoly } from './propShapes.js';

/**
 * 타일 데이터 → 충돌/시야용 그리드
 * @param {{width:number,height:number,tileSize?:number,tiles:string|Uint8Array}} map
 */
export function makeGrid(map) {
  const n = map.width * map.height;
  const solid = new Uint8Array(n); // 이동 차단: 우주·벽·소품
  const opaque = new Uint8Array(n); // 시야 차단: 우주·벽 (소품은 낮아서 시야 통과)
  const code = (i) => (typeof map.tiles === 'string' ? map.tiles[i] : String(map.tiles[i]));
  for (let i = 0; i < n; i++) {
    const c = code(i);
    solid[i] = c === TILE_CODE.ROOM || c === TILE_CODE.HALL ? 0 : 1;
    opaque[i] = c === TILE_CODE.VOID || c === TILE_CODE.WALL ? 1 : 0;
  }
  const ts = map.tileSize ?? WORLD.TILE;
  // 반쯤 막힌 칸: 그리드상 바닥(시야·길찾기 그대로) + 벽 쪽 다각형. shape[i] = 1이면 그런 칸(바닥 칸만)
  const shapes = map.tiles && map.roomGrid ? mapShapes(map) : { cuts: new Map(), roundK: new Map() };
  const shape = new Uint8Array(n);
  const cuts = new Map();
  for (const [i, c] of shapes.cuts) {
    if (solid[i]) continue; // 소품 칸 등은 원래 막힘 — 그림에만 쓴다
    shape[i] = 1;
    cuts.set(i, { poly: c.poly.map(([x, y]) => [x * ts, y * ts]), nx: c.n[0], ny: c.n[1], d: c.d * ts, x0: c.x * ts, y0: c.y * ts, x1: (c.x + 1) * ts, y1: (c.y + 1) * ts, area: c.area });
  }
  // 둥근·얇은 소품(shared/propShapes.js): 칸 전체 대신 발자국 안 다각형만 막는다. propSoft[i] = 1이면 그런 소품 칸
  const propSoft = new Uint8Array(n);
  const propCols = new Map(); // 칸 → [{poly(px), cx, cy}]
  for (const p of map.props ?? []) {
    const poly = propPoly(p);
    if (!poly) continue;
    const col = { poly: poly.map(([x, y]) => [x * ts, y * ts]), cx: (p.x + p.w / 2) * ts, cy: (p.y + p.h / 2) * ts };
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) {
        const i = y * map.width + x;
        if (code(i) !== TILE_CODE.PROP) continue;
        solid[i] = 0; propSoft[i] = 1;
        (propCols.get(i) ?? propCols.set(i, []).get(i)).push(col);
      }
    }
  }
  return { width: map.width, height: map.height, ts, solid, opaque, shape, cuts, shapes, propSoft, propCols };
}

/** 원(p, r)을 볼록 다각형(반쯤 막힌 칸의 벽 쪽 = 칸 ∩ 현 너머)에서 밀어낸다 */
function pushOutPoly(p, r, c) {
  const depth = c.nx * p.x + c.ny * p.y - c.d; // > 0이면 현 너머(벽 쪽)
  if (depth > 0 && p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1) {
    // 중심이 벽 쪽 안: 현을 넘어 바닥 쪽으로
    p.x -= c.nx * (depth + r);
    p.y -= c.ny * (depth + r);
    return;
  }
  const poly = c.poly;
  let bx = 0, by = 0, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [qx, qy] = poly[(i + 1) % poly.length];
    const ex = qx - ax, ey = qy - ay, l2 = ex * ex + ey * ey;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.y - ay) * ey) / l2)) : 0;
    const cx = ax + ex * t, cy = ay + ey * t;
    const d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d2 < best) { best = d2; bx = cx; by = cy; }
  }
  if (best >= r * r) return;
  const d = Math.sqrt(best);
  if (d > 1e-9) { p.x += ((p.x - bx) / d) * (r - d); p.y += ((p.y - by) / d) * (r - d); }
  else { p.x -= c.nx * r; p.y -= c.ny * r; }
}

/** 원(p, r)을 볼록 다각형(둥근·얇은 소품)에서 밀어낸다 — 중심이 안이면 가장 얕은 변 쪽으로 */
function pushOutConvex(p, r, col) {
  const poly = col.poly;
  let inside = true, bestIn = -Infinity, inNx = 0, inNy = 0;
  let bx = 0, by = 0, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [qx, qy] = poly[(i + 1) % poly.length];
    const ex = qx - ax, ey = qy - ay, l = Math.hypot(ex, ey) || 1;
    let nx = ey / l, ny = -ex / l; // 변의 바깥 법선(가운데에서 멀어지는 쪽)
    if (nx * (ax - col.cx) + ny * (ay - col.cy) < 0) { nx = -nx; ny = -ny; }
    const sd = nx * (p.x - ax) + ny * (p.y - ay);
    if (sd > 0) inside = false;
    if (sd > bestIn) { bestIn = sd; inNx = nx; inNy = ny; }
    const t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.y - ay) * ey) / (l * l)));
    const cx = ax + ex * t, cy = ay + ey * t, d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d2 < best) { best = d2; bx = cx; by = cy; }
  }
  if (inside) { p.x += inNx * (r - bestIn); p.y += inNy * (r - bestIn); return true; }
  if (best >= r * r) return false;
  const d = Math.sqrt(best);
  p.x += ((p.x - bx) / d) * (r - d); p.y += ((p.y - by) / d) * (r - d);
  return true;
}

/** 원이 막힌 칸·반쯤 막힌 칸의 벽 쪽과 겹치지 않는가 (스폰 자리 찾기 등) */
export function circleFree(grid, x, y, r) {
  const ts = grid.ts;
  for (let ty = Math.floor((y - r) / ts); ty <= Math.floor((y + r) / ts); ty++) {
    for (let tx = Math.floor((x - r) / ts); tx <= Math.floor((x + r) / ts); tx++) {
      if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height || grid.solid[ty * grid.width + tx]) return false;
      const c = grid.cuts?.get(ty * grid.width + tx);
      if (c) { const p = { x, y }; pushOutPoly(p, r, c); if (p.x !== x || p.y !== y) return false; }
      for (const col of grid.propCols?.get(ty * grid.width + tx) ?? []) if (pushOutConvex({ x, y }, r, col)) return false;
    }
  }
  return true;
}

/**
 * 두 점(px) 사이 직선이 시야 차단 타일(벽·우주)을 지나는지 — Amanatides & Woo 타일 DDA
 */
export function hasLineOfSight(grid, x0, y0, x1, y1) {
  const ts = grid.ts;
  let tx = Math.floor(x0 / ts), ty = Math.floor(y0 / ts);
  const ex = Math.floor(x1 / ts), ey = Math.floor(y1 / ts);
  const dx = x1 - x0, dy = y1 - y0;
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(ts / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(ts / dy) : Infinity;
  let tMaxX = dx !== 0 ? ((stepX > 0 ? (tx + 1) * ts - x0 : x0 - tx * ts) / Math.abs(dx)) : Infinity;
  let tMaxY = dy !== 0 ? ((stepY > 0 ? (ty + 1) * ts - y0 : y0 - ty * ts) / Math.abs(dy)) : Infinity;
  const opaque = (x, y) => x < 0 || y < 0 || x >= grid.width || y >= grid.height || grid.opaque[y * grid.width + x] === 1;
  for (let guard = 0; guard < 4096; guard++) {
    if (opaque(tx, ty)) return false;
    if ((tx === ex && ty === ey) || Math.min(tMaxX, tMaxY) > 1) return true; // 선분이 이 타일 안에서 끝남
    if (tMaxX < tMaxY) { tMaxX += tDeltaX; tx += stepX; }
    else { tMaxY += tDeltaY; ty += stepY; }
  }
  return false;
}

export function isSolidTile(grid, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return true;
  return grid.solid[ty * grid.width + tx] === 1;
}

/** 원(x,y,r)과 겹치는 막힌 타일에서 밀어낸다(법선 방향 → 벽 따라 미끄러짐). */
function resolveOnce(grid, p, r) {
  let near = false;
  const ts = grid.ts;
  const x0 = Math.floor((p.x - r) / ts), x1 = Math.floor((p.x + r) / ts);
  const y0 = Math.floor((p.y - r) / ts), y1 = Math.floor((p.y + r) / ts);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolidTile(grid, tx, ty)) {
        const c = grid.cuts?.get(ty * grid.width + tx);
        if (c) { pushOutPoly(p, r, c); near = true; }
        const cols = grid.propCols?.get(ty * grid.width + tx);
        if (cols) { for (const col of cols) pushOutConvex(p, r, col); near = true; }
        continue;
      }
      const left = tx * ts, top = ty * ts;
      const cx = Math.max(left, Math.min(p.x, left + ts));
      const cy = Math.max(top, Math.min(p.y, top + ts));
      let nx = p.x - cx, ny = p.y - cy;
      const d2 = nx * nx + ny * ny;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        const push = r - d;
        p.x += (nx / d) * push;
        p.y += (ny / d) * push;
      } else {
        // 중심이 타일 안: 가장 얕은 축으로 밀어낸다
        const pl = p.x - left, pr = left + ts - p.x, pt = p.y - top, pb = top + ts - p.y;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pl) p.x = left - r; else if (m === pr) p.x = left + ts + r;
        else if (m === pt) p.y = top - r; else p.y = top + ts + r;
      }
    }
  }
  return near;
}

/** 막힌 칸 + 반쯤 막힌 칸. 대각선과 소품·벽이 만드는 좁은 쐐기에서는 한 번에 안 풀려서, 근처에 다각형이 있으면 최대 3번 */
function resolve(grid, p, r) {
  for (let pass = 0; pass < 3; pass++) {
    const x = p.x, y = p.y;
    if (!resolveOnce(grid, p, r)) return;
    if (Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6) return;
  }
}

/**
 * (dx, dy)만큼 이동 — 서브스텝(터널링 방지) + 축 분리 해소(벽 미끄러짐)
 * @param {{x:number,y:number}} p  제자리 수정
 */
export function moveCircle(grid, p, dx, dy, r = WORLD.PLAYER_RADIUS) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / WORLD.MAX_SUBSTEP));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    p.x += sx;
    resolve(grid, p, r);
    p.y += sy;
    resolve(grid, p, r);
  }
  return p;
}

/** 입력 벡터 정규화: 길이 0이면 (0,0), 아니면 길이 1 (대각 이동도 같은 속도) */
export function normalizeInput(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { dx: 0, dy: 0 };
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return { dx: 0, dy: 0 };
  return { dx: dx / len, dy: dy / len };
}

/** 초당 이동 속도(px) */
export function speedPx(moveSpeed = 1) {
  return WORLD.BASE_SPEED_TILES * WORLD.TILE * moveSpeed;
}

/** 유령 이동: 벽·소품 무시, 맵 경계 안에서만 */
export function moveFree(grid, p, dx, dy, r = WORLD.PLAYER_RADIUS) {
  const maxX = grid.width * grid.ts - r, maxY = grid.height * grid.ts - r;
  p.x = Math.min(maxX, Math.max(r, p.x + dx));
  p.y = Math.min(maxY, Math.max(r, p.y + dy));
  return p;
}

/**
 * 한 번의 시뮬레이션 스텝: 정규화된 입력 × 속도 × dt. 서버 판정과 클라 예측이 같은 함수를 쓴다.
 * @param {boolean} ghost  유령이면 벽 충돌 없이 이동
 */
export function stepPlayer(grid, p, dx, dy, dt, moveSpeed = 1, ghost = false) {
  const v = normalizeInput(dx, dy);
  if (!v.dx && !v.dy) return p;
  const s = speedPx(moveSpeed) * dt;
  return ghost ? moveFree(grid, p, v.dx * s, v.dy * s) : moveCircle(grid, p, v.dx * s, v.dy * s);
}
