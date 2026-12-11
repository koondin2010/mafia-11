// 시야 마스크 — 내 위치에서 레이캐스트(기본 96개, 저사양 48개)로 벽에 막히는 가시 폴리곤을 구하고,
// 오프스크린 캔버스에서 그 영역만 지워(페더링) 화면 위에 덮는다.
// ※ 연출일 뿐 보안은 서버 시야 필터가 담당한다(보이지 않는 플레이어는 애초에 오지 않는다).
import { colors } from './palette.js';
import { worldToScreen } from './camera.js';

const WALL_BLEED = 6; // 벽 면이 살짝 보이도록 레이 끝을 벽 안쪽으로

/** (x,y)에서 angle 방향으로 opaque 타일에 닿는 거리(최대 maxDist) — 타일 DDA */
function castRay(grid, x, y, ax, ay, maxDist) {
  const ts = grid.ts;
  let tx = Math.floor(x / ts), ty = Math.floor(y / ts);
  const stepX = ax > 0 ? 1 : -1, stepY = ay > 0 ? 1 : -1;
  const tDX = ax !== 0 ? Math.abs(ts / ax) : Infinity, tDY = ay !== 0 ? Math.abs(ts / ay) : Infinity;
  let tMX = ax !== 0 ? (stepX > 0 ? (tx + 1) * ts - x : x - tx * ts) / Math.abs(ax) : Infinity;
  let tMY = ay !== 0 ? (stepY > 0 ? (ty + 1) * ts - y : y - ty * ts) / Math.abs(ay) : Infinity;
  let t = 0, yStep = false;
  while (t < maxDist) {
    if (tMX < tMY) { t = tMX; tMX += tDX; tx += stepX; yStep = false; } else { t = tMY; tMY += tDY; ty += stepY; yStep = true; }
    if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height || grid.opaque[ty * grid.width + tx]) {
      // 위쪽 벽은 정면(벽면 장식이 걸린 면)이 보이도록 타일 하나만큼 더 비춘다
      // (부딪힌 그 벽 타일 안에서만 — 옆으로 비스듬한 레이가 선체 쪽으로 새지 않게 다음 경계까지만)
      const bleed = yStep && stepY < 0 && ay < -0.5 ? Math.max(WALL_BLEED, Math.min(tMX, tMY) - t - 1) : WALL_BLEED;
      return Math.min(maxDist, t + bleed);
    }
  }
  return maxDist;
}

export function createFog() {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  let pts = new Float32Array(0);
  let rays = 0;
  return {
    /**
     * @param {CanvasRenderingContext2D} out  메인 캔버스(변환 초기화 상태에서 호출)
     */
    draw(out, grid, cam, px, py, radiusPx, { rayCount, dpr }) {
      const scale = 0.5 * dpr; // 마스크는 절반 해상도 (경계는 어차피 부드럽게)
      const w = Math.ceil(cam.viewW * scale), h = Math.ceil(cam.viewH * scale);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      if (rays !== rayCount) { rays = rayCount; pts = new Float32Array(rayCount * 2); }
      for (let i = 0; i < rayCount; i++) {
        const a = (i / rayCount) * Math.PI * 2;
        const ax = Math.cos(a), ay = Math.sin(a);
        const d = castRay(grid, px, py, ax, ay, radiusPx);
        pts[i * 2] = px + ax * d; pts[i * 2 + 1] = py + ay * d;
      }
      const C = colors();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      g.fillStyle = C.fog;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      const c = worldToScreen(cam, px, py);
      const rS = radiusPx * cam.scale * scale;
      const grad = g.createRadialGradient(c.x * scale, c.y * scale, rS * 0.72, c.x * scale, c.y * scale, rS);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      for (let i = 0; i < rayCount; i++) {
        const s = worldToScreen(cam, pts[i * 2], pts[i * 2 + 1]);
        if (i) g.lineTo(s.x * scale, s.y * scale); else g.moveTo(s.x * scale, s.y * scale);
      }
      g.closePath();
      g.fill();
      g.globalCompositeOperation = 'source-over';
      out.drawImage(cv, 0, 0, w, h, 0, 0, cam.viewW * dpr, cam.viewH * dpr);
    },
  };
}

/** 화면 가장자리 약한 비네팅 (크기별 캐시) */
export function createVignette() {
  const cv = document.createElement('canvas');
  let key = '';
  return {
    draw(out, w, h) {
      const k = `${w}x${h}`;
      if (k !== key) {
        key = k;
        cv.width = Math.max(1, Math.round(w / 4)); cv.height = Math.max(1, Math.round(h / 4));
        const g = cv.getContext('2d');
        const grad = g.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.45, cv.width / 2, cv.height / 2, Math.hypot(cv.width, cv.height) / 2);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, colors().vignette);
        g.fillStyle = grad; g.fillRect(0, 0, cv.width, cv.height);
      }
      out.drawImage(cv, 0, 0, w, h);
    },
  };
}
