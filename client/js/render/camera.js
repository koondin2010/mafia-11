// 카메라: 내 캐릭터 중심, 부드러운 추적(lerp), 맵 경계에서 멈춤. 줌은 화면 높이 기준 약 15타일.
import { WORLD } from '/shared/constants.js';

export function createCamera() {
  return { x: 0, y: 0, scale: 1, viewW: 0, viewH: 0, snapped: false };
}

/** 화면 크기(css px)에 맞춰 줌 계산 */
export function fitCamera(cam, viewW, viewH) {
  cam.viewW = viewW;
  cam.viewH = viewH;
  cam.scale = viewH / (WORLD.VIEW_HEIGHT_TILES * WORLD.TILE);
}

function clampAxis(v, half, size) {
  if (size <= half * 2) return size / 2;
  return Math.min(size - half, Math.max(half, v));
}

export function updateCamera(cam, tx, ty, mapW, mapH, dt) {
  const halfW = cam.viewW / cam.scale / 2, halfH = cam.viewH / cam.scale / 2;
  const gx = clampAxis(tx, halfW, mapW), gy = clampAxis(ty, halfH, mapH);
  if (!cam.snapped) { cam.x = gx; cam.y = gy; cam.snapped = true; return; }
  const k = 1 - Math.exp(-dt * 12);
  cam.x += (gx - cam.x) * k;
  cam.y += (gy - cam.y) * k;
}

/** 월드(px) → 화면(css px) */
export function worldToScreen(cam, x, y) {
  return { x: (x - cam.x) * cam.scale + cam.viewW / 2, y: (y - cam.y) * cam.scale + cam.viewH / 2 };
}

/** 화면에 보이는 월드 사각형 */
export function visibleWorldRect(cam) {
  const w = cam.viewW / cam.scale, h = cam.viewH / cam.scale;
  return { x: cam.x - w / 2, y: cam.y - h / 2, w, h };
}

/** ctx에 카메라 변환 적용 (dpr 포함) */
export function applyCamera(g, cam, dpr) {
  const s = cam.scale * dpr;
  g.setTransform(s, 0, 0, s, (cam.viewW / 2 - cam.x * cam.scale) * dpr, (cam.viewH / 2 - cam.y * cam.scale) * dpr);
}
