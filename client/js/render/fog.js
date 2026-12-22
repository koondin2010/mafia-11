// 시야 마스크 — 내 위치에서 레이캐스트(기본 96개, 저사양 48개)로 벽에 막히는 가시 폴리곤을 구하고,
// 오프스크린 캔버스에서 그 영역만 지워(페더링) 화면 위에 덮는다.
// ※ 연출일 뿐 보안은 서버 시야 필터가 담당한다(보이지 않는 플레이어는 애초에 오지 않는다).
import { colors } from './palette.js';
import { worldToScreen } from './camera.js';
import { touchLen } from '/shared/shapes.js';

const WALL_BLEED = 6; // 벽 면이 살짝 보이도록 레이 끝을 벽 안쪽으로
const FACE_TALL = 1.45, FACE_SHORT = 0.72; // mapRender와 같은 벽 정면 높이(타일)

/** 점이 가시 폴리곤 안인가 (짝홀 규칙) */
function inPoly(pts, n, x, y) {
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = pts[i * 2 + 1], yj = pts[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((pts[j * 2] - pts[i * 2]) * (y - yi)) / (yj - yi) + pts[i * 2]) c = !c;
  }
  return c;
}

/** (x,y)에서 angle 방향으로 opaque 타일에 닿는 거리(최대 maxDist) — 타일 DDA */
function castRay(grid, x, y, ax, ay, maxDist) {
  const ts = grid.ts;
  let tx = Math.floor(x / ts), ty = Math.floor(y / ts);
  const stepX = ax > 0 ? 1 : -1, stepY = ay > 0 ? 1 : -1;
  const tDX = ax !== 0 ? Math.abs(ts / ax) : Infinity, tDY = ay !== 0 ? Math.abs(ts / ay) : Infinity;
  let tMX = ax !== 0 ? (stepX > 0 ? (tx + 1) * ts - x : x - tx * ts) / Math.abs(ax) : Infinity;
  let tMY = ay !== 0 ? (stepY > 0 ? (ty + 1) * ts - y : y - ty * ts) / Math.abs(ay) : Infinity;
  let t = 0;
  while (t < maxDist) {
    if (tMX < tMY) { t = tMX; tMX += tDX; tx += stepX; } else { t = tMY; tMY += tDY; ty += stepY; }
    if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height || grid.opaque[ty * grid.width + tx]) {
      const bleed = WALL_BLEED;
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
      // 3/4 시점 벽 정면: 바로 앞 바닥 칸이 보이면 그 벽면 전체를 보이게(같은 가장자리 페이드).
      // 레이는 벽 앞에서 멈추므로 이게 없으면 벽면이 톱니 모양으로 잘린다. 벽 너머(정보)는 여전히 가려진다.
      const ts = grid.ts, W = grid.width, op = grid.opaque;
      const r = Math.ceil(radiusPx / ts) + 1;
      const cx0 = Math.max(0, Math.floor(px / ts) - r), cx1 = Math.min(W - 1, Math.floor(px / ts) + r);
      const cy0 = Math.max(1, Math.floor(py / ts) - r), cy1 = Math.min(grid.height - 2, Math.floor(py / ts) + r);
      const cuts = grid.shapes?.cuts;
      for (let ty = cy0; ty <= cy1; ty++) {
        for (let tx = cx0; tx <= cx1; tx++) {
          // 대각선·곡선 벽(shared/shapes.js): 현을 따라 기울인 벽면만큼 밝힌다(mapRender drawCuts와 같은 모양)
          const cut = cuts?.get(ty * W + tx);
          if (cut && cut.n[1] < -0.05 && cut.b[0] - cut.a[0] > 0.02) {
            const mx = ((cut.a[0] + cut.b[0]) / 2) * ts, my = ((cut.a[1] + cut.b[1]) / 2 + 0.35) * ts;
            if (inPoly(pts, rayCount, mx, my)) {
              const thin = op[(ty - 1) * W + tx] && !op[(ty - 2) * W + tx] && !cuts.get((ty - 2) * W + tx); // 얇은 벽(위가 바닥)
              const fh = (thin ? FACE_SHORT : FACE_TALL) * ts;
              const q = [[cut.a[0] * ts, cut.a[1] * ts + 1], [cut.b[0] * ts, cut.b[1] * ts + 1], [cut.b[0] * ts, cut.b[1] * ts - fh], [cut.a[0] * ts, cut.a[1] * ts - fh]];
              g.beginPath();
              q.forEach(([wx, wy], i) => { const s2 = worldToScreen(cam, wx, wy); if (i) g.lineTo(s2.x * scale, s2.y * scale); else g.moveTo(s2.x * scale, s2.y * scale); });
              g.closePath(); g.fill();
            }
          }
          if (!op[ty * W + tx] || op[(ty + 1) * W + tx]) continue;
          const below = cuts?.get((ty + 1) * W + tx);
          if (below && touchLen(below.poly, tx, ty + 1, 0) > 0.5) continue; // 곧은 벽면 대신 비스듬한 벽면(위)
          if (!inPoly(pts, rayCount, (tx + 0.5) * ts, (ty + 1.5) * ts)) continue;
          const fh = (op[(ty - 1) * W + tx] ? FACE_TALL : FACE_SHORT) * ts;
          const a = worldToScreen(cam, tx * ts, (ty + 1) * ts - fh), b = worldToScreen(cam, (tx + 1) * ts, (ty + 1) * ts);
          g.fillRect(a.x * scale - 0.5, a.y * scale, (b.x - a.x) * scale + 1, (b.y - a.y) * scale + 0.5);
        }
      }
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
