// 이동·충돌 핵심 — 서버(movement.js)와 클라(예측)가 같은 함수를 써서 결과가 어긋나지 않게 한다.
// 단위: px. 플레이어는 반지름 r의 원, 막힌 타일은 TILE×TILE 사각형(AABB).
import { WORLD, TILE_CODE } from './constants.js';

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
  return { width: map.width, height: map.height, ts: map.tileSize ?? WORLD.TILE, solid, opaque };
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
function resolve(grid, p, r) {
  const ts = grid.ts;
  const x0 = Math.floor((p.x - r) / ts), x1 = Math.floor((p.x + r) / ts);
  const y0 = Math.floor((p.y - r) / ts), y1 = Math.floor((p.y + r) / ts);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolidTile(grid, tx, ty)) continue;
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
