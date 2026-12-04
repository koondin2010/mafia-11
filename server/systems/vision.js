// 시야 필터링 — 스냅샷에 넣을 다른 플레이어를 서버가 결정한다(보안의 핵심).
// 조건: 수신자 시야 반경 안 + 타일 DDA 직선이 벽에 막히지 않음.
import { WORLD } from '../../shared/constants.js';

/** 직업의 visionSetting 속성 → 설정값(타일). 직업 ID로 분기하지 않는다. */
export function visionRadiusTiles(role, settings) {
  return settings[role.visionSetting];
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

export function canSee(grid, viewer, target, radiusTiles) {
  const r = radiusTiles * WORLD.TILE;
  const dx = target.x - viewer.x, dy = target.y - viewer.y;
  if (dx * dx + dy * dy > r * r) return false;
  return hasLineOfSight(grid, viewer.x, viewer.y, target.x, target.y);
}
