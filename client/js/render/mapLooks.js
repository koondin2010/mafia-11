// 맵별 그림(look) — 외계 온실(greenhouse) · 사막 기지(desert). 표시 전용(충돌·시야·검증과 무관), 청크 캐시에 함께 그린다.
//  - 바깥(void): 우주선 = 별 / 온실 = 외계 행성의 밤 땅(보라 포자·검은 덤불) / 사막 = 모래 언덕(바람 결)
//  - 벽: 온실 = 유리벽(틀·반사) + 화단 덤불 / 사막 = 흙벽돌 건물 + 바깥은 바위 절벽(지층·모래 쌓임)
//  - 바닥: 온실 = 흙길·디딤돌 / 사막 바깥 = 모래밭(잔물결·바퀴 자국·말뚝 깃발)
//  - 맵 고유 소품(drawLookProp)·바닥 재질(drawLookFloor)·벽 장식(drawLookWall)·바닥 소품(drawLookItem)·미션 지점(drawLookStation)
// 3/4 시점 규칙은 mapRender.js와 같다: 그림은 발자국(충돌 타일) 안에서 위 = 윗면, 아래 = 정면. 색은 전부 토큰.
import { withAlpha } from './palette.js';
import { canyonVoid, canyonCorridor, canyonFloor, canyonWall, canyonItem, canyonProp, canyonStation, CANYON_ITEM_SIZE, CANYON_FLAT } from './mapLooksCanyon.js';
import { isTunnelWall, canyonRockTop, canyonRockFace } from './mapLooksCanyon.js';
export { canyonChasm, canyonHub } from './mapLooksCanyon.js';
import { templeVoid, templeWallTop, templeWallFace, templeCorridor, templeFloor, templeWall, templeItem, templeProp, templeStation, TEMPLE_ITEM_SIZE, TEMPLE_FLAT } from './mapLooksTemple.js';
export { templeHub, templeTracks } from './mapLooksTemple.js';

const TAU = Math.PI * 2;
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); };

/** 꽃 색 이름 → 토큰 */
const petal = (C, name) => ({ violet: C.mgPetal2, pink: C.mgPetal1, gold: C.mgPetal3, blue: C.mgPetal4, orange: C.mgPetal5 }[name] ?? C.mgPetal2);

/* ───────── 바깥(VOID) ───────── */

/** detail=false: 바탕만(온실·사막) · detail=true: 옆 칸으로 넘쳐도 되는 얼룩·덤불만 — 바탕을 다 깐 뒤 두 번째로 그려 칸 경계에서 잘리지 않게 */
export function drawVoidTile(g, map, x, y, px, py, ts, C, detail = false) {
  if (map.look === 'canyon') { canyonVoid(g, map, x, y, px, py, ts, C); return; }
  if (map.look === 'temple') { templeVoid(g, map, x, y, px, py, ts, C); return; }
  if (map.look === 'greenhouse') {
    if (!detail) { g.fillStyle = C.mapVoid; g.fillRect(px, py, ts + 1, ts + 1); return; }
    const h = hash(x, y);
    // 땅 얼룩(조금 밝은 흙) — 두 칸에 걸친 큰 점으로 이어 보이게
    if (h % 3 === 0) { g.fillStyle = C.mapVoidB; ell(g, px + (h % ts), py + ((h >> 6) % ts), ts * 0.7, ts * 0.4); g.fill(); }
    // 보라 포자 알갱이
    if (h % 7 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + ((h >> 3) % ts), py + ((h >> 9) % ts), 1.4); g.fill(); }
    if (h % 11 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + ((h >> 4) % ts), py + ((h >> 12) % ts), 0.9); g.fill(); }
    // 가끔 외계 덤불: 검은 가시 줄기 + 끝에 옅은 보라 방울
    if (h % 23 === 0) {
      const bx = px + ts * 0.5, by = py + ts * 0.8;
      g.strokeStyle = C.mapFoliageDark; g.lineWidth = 2;
      g.beginPath();
      for (let i = -2; i <= 2; i++) { g.moveTo(bx, by); g.quadraticCurveTo(bx + i * 4, by - 8, bx + i * 7, by - 14 - (i % 2 ? 0 : 5)); }
      g.stroke();
      g.fillStyle = C.mapVoidFleck;
      for (let i = -2; i <= 2; i++) { circle(g, bx + i * 7, by - 14 - (i % 2 ? 0 : 5), 1.8); g.fill(); }
    } else if (h % 31 === 1) { // 운석 구덩이
      g.strokeStyle = C.mapVoidB; g.lineWidth = 2; ell(g, px + ts / 2, py + ts / 2, ts * 0.32, ts * 0.2); g.stroke();
      g.fillStyle = withAlpha(C.void, 0.35); ell(g, px + ts / 2, py + ts / 2 + 1, ts * 0.24, ts * 0.13); g.fill();
    }
    return;
  }
  if (map.look === 'desert') {
    if (!detail) { g.fillStyle = C.mapVoid; g.fillRect(px, py, ts + 1, ts + 1); duneRipples(g, px, py, ts, C.mapVoidFleck, 13, 0.05); return; }
    const h = hash(x, y);
    if (h % 9 === 0) { g.fillStyle = C.mapVoidB; ell(g, px + (h % ts), py + ((h >> 5) % ts), ts * 0.6, ts * 0.18, -0.2); g.fill(); } // 바람 맞은 밝은 능선
    if (h % 41 === 0) { // 반쯤 묻힌 돌
      g.fillStyle = C.mapRockFace; ell(g, px + ts / 2, py + ts / 2, 5, 3.5); g.fill();
      g.fillStyle = C.mapRockFaceHi; ell(g, px + ts / 2 - 1, py + ts / 2 - 1.5, 3, 1.5); g.fill();
    }
    return;
  }
  if (detail) return;
  g.fillStyle = C.void; g.fillRect(px, py, ts + 1, ts + 1);
  if (hash(x, y) % 29 === 0) { g.fillStyle = C.mapStar; g.fillRect(px + (hash(y, x) % ts), py + (hash(x + 7, y) % ts), 1.5, 1.5); }
}

/** 모래 잔물결 — 월드 좌표 기준 사인 곡선이라 타일 경계에서 이어진다 */
function duneRipples(g, px, py, ts, col, gap, freq) {
  g.strokeStyle = col; g.lineWidth = 1.2;
  g.beginPath();
  const first = Math.floor((py - 6) / gap) * gap;
  for (let base = first; base < py + ts + 6; base += gap) {
    const yy = (wx) => base + Math.sin(wx * freq + base * 0.37) * 3 + Math.sin(wx * freq * 0.37 + base * 0.11) * 2;
    let started = false;
    for (let sx = 0; sx <= ts; sx += 8) {
      const wx = px + sx, wy = yy(wx);
      if (wy < py - 1 || wy > py + ts + 1) { started = false; continue; }
      if (!started) { g.moveTo(wx, wy); started = true; } else g.lineTo(wx, wy);
    }
  }
  g.stroke();
}

/* ───────── 벽 윗면 · 벽 속(선체 안 빈 곳) ───────── */

const outsideHull = (map, x, y) => !!map.inHullArr && !map.inHullArr[y * map.width + x];

/** 벽 타일 윗면. true를 돌려주면 기본(우주선 철판)을 그리지 않는다 */
/** 벽 윗면의 넘쳐도 되는 꾸밈(온실 잎 덩이·꽃) — 벽 칸 안으로 잘라서 그린다. 그릴 게 없으면 false */
export function drawWallTopDetail(g, map, x, y, px, py, ts, nearFloor, C) {
  if (map.look !== 'greenhouse') return false;
  const h = hash(x, y);
  const n = nearFloor ? 4 : 3;
  for (let i = 0; i < n; i++) { // 잎 덩이(밝은 쪽이 위) — 길가는 밝게, 안쪽은 짙게
    const hx = hash(x * 4 + i, y * 3 + 1);
    const bx = px + (hx % ts), by = py + ((hx >> 7) % ts), r = ts * (0.24 + ((hx >> 13) % 10) / 55);
    g.fillStyle = withAlpha(C.void, 0.25); circle(g, bx + 1.5, by + 2.5, r); g.fill();
    g.fillStyle = nearFloor ? (i % 2 ? C.mapFoliage : C.mapFoliageLight) : (i % 2 ? C.mapFoliageDark : C.mapFoliage); circle(g, bx, by, r * 0.86); g.fill();
  }
  if (h % 9 === 0) { const fx = px + ((h >> 4) % (ts - 8)) + 4, fy = py + ((h >> 9) % (ts - 8)) + 4; g.fillStyle = [C.mgPetal1, C.mgPetal2, C.mgPetal4][h % 3]; circle(g, fx, fy, 2.6); g.fill(); g.fillStyle = C.mgPetal3; circle(g, fx, fy, 0.9); g.fill(); }
  return true;
}

export function drawWallTopTile(g, map, x, y, px, py, ts, nearFloor, C) {
  const h = hash(x, y);
  if (map.look === 'canyon') { if (!isTunnelWall(map, x, y)) return false; canyonRockTop(g, x, y, px, py, ts, C); return true; }
  if (map.look === 'temple') { templeWallTop(g, map, x, y, px, py, ts, nearFloor, C); return true; }
  if (map.look === 'greenhouse') { // 화단 덤불: 바탕만 — 잎 덩이는 drawWallTopDetail(바탕을 다 깐 뒤, 칸 밖으로 넘쳐 경계가 둥글게)
    g.fillStyle = C.mapFoliageDark; g.fillRect(px, py, ts + 1, ts + 1);
    return true;
  }
  if (map.look === 'desert') {
    if (outsideHull(map, x, y)) { // 바위 윗면: 붉은 바위 + 금 + 밝은 모서리
      g.fillStyle = C.mapRockTop; g.fillRect(px, py, ts + 1, ts + 1);
      g.fillStyle = withAlpha(C.mapRockFaceHi, 0.5); ell(g, px + (h % ts), py + ((h >> 6) % ts), ts * 0.4, ts * 0.22); g.fill();
      g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(px + (h % 12), py + 4); g.lineTo(px + 10 + (h % 7), py + ts * 0.5); g.lineTo(px + 6 + ((h >> 3) % 16), py + ts - 3); g.stroke();
      if (h % 5 === 0) { g.fillStyle = C.mapSandA; ell(g, px + ts * 0.6, py + ts * 0.7, ts * 0.3, ts * 0.12); g.fill(); } // 바위 틈 모래
      return true;
    }
    // 흙벽돌: 벽돌 줄(엇갈림) — 가까운 벽은 윗면 색, 지붕(먼 벽)은 선체 색 + 지붕 환기구
    g.fillStyle = nearFloor ? C.mapWallTop : C.mapHull; g.fillRect(px, py, ts + 1, ts + 1);
    g.fillStyle = nearFloor ? C.mapWallSeam : C.mapHullSeam;
    for (let r = 0; r < 4; r++) {
      g.fillRect(px, py + r * 8, ts, 1);
      const off = (r + y * 4) % 2 ? 0 : 8;
      for (let bx = off; bx < ts; bx += 16) g.fillRect(px + bx, py + r * 8, 1, 8);
    }
    if (!nearFloor && h % 43 === 0) { // 지붕 위 환기 상자
      g.fillStyle = C.mapPropDark; g.fillRect(px + 8, py + 8, 16, 14);
      g.fillStyle = C.mapPropEdge; for (let i = 0; i < 3; i++) g.fillRect(px + 10, py + 11 + i * 4, 12, 1.5);
    }
    return true;
  }
  return false;
}

/** 벽 정면 그림(drawWallFaces가 translate 한 좌표계: 0,0 = 정면 왼쪽 위, 폭 ts, 높이 fh). true면 기본 철판 정면을 건너뛴다 */
export function drawLookFace(g, map, x, y, ts, fh, C) {
  if (map.look === 'canyon') { if (!isTunnelWall(map, x, y)) return false; canyonRockFace(g, x, y, ts, fh, C); return true; }
  if (map.look === 'temple') { templeWallFace(g, map, x, y, ts, fh, C); return true; }
  const h = hash(x, y);
  if (map.look === 'desert' && outsideHull(map, x, y)) { // 바위 절벽
    const gr = g.createLinearGradient(0, 0, 0, fh);
    gr.addColorStop(0, C.mapRockFaceHi); gr.addColorStop(0.5, C.mapRockFace); gr.addColorStop(1, C.mapRockFaceLo);
    g.fillStyle = gr; g.fillRect(0, 0, ts, fh);
    g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.4;
    g.beginPath(); // 지층: 이웃 칸과 이어지는 물결 줄
    for (const f of [0.3, 0.55, 0.78]) { const wy = (sx) => fh * f + Math.sin((x * ts + sx) * 0.09 + f * 9) * 2.2; g.moveTo(0, wy(0)); for (let sx = 8; sx <= ts; sx += 8) g.lineTo(sx, wy(sx)); }
    g.stroke();
    if (h % 3 === 0) { g.beginPath(); g.moveTo(8 + (h % 14), 3); g.lineTo(6 + (h % 14), fh * 0.45); g.lineTo(10 + (h % 14), fh * 0.7); g.stroke(); } // 세로 금
    g.fillStyle = C.mapRockTop; g.fillRect(0, 0, ts, 2.5);
    // 발치에 쌓인 모래(물결 모양)
    g.fillStyle = C.mapSandA;
    g.beginPath(); g.moveTo(0, fh); for (let sx = 0; sx <= ts; sx += 4) g.lineTo(sx, fh - 3 - Math.max(0, Math.sin((x * ts + sx) * 0.07)) * 5); g.lineTo(ts, fh); g.closePath(); g.fill();
    return true;
  }
  if (map.look === 'desert') { // 흙벽돌 정면: 벽돌 줄 + 아래 그늘 + 가끔 작은 창
    g.fillStyle = C.mapWallSeam;
    const rows = Math.max(3, Math.round(fh / 9));
    for (let r = 1; r < rows; r++) {
      const ry = (fh * r) / rows;
      g.fillRect(0, ry, ts, 1.2);
      const off = (r + x) % 2 ? 0 : ts / 2;
      for (let bx = off; bx < ts; bx += ts) g.fillRect(bx, ry - fh / rows, 1.2, fh / rows);
    }
    g.fillStyle = withAlpha(C.mapPaper, 0.08); g.fillRect(0, 0, ts, 3);
    g.fillStyle = C.mapWallBase; g.fillRect(0, fh - 4, ts, 4);
    return true;
  }
  if (map.look === 'greenhouse') { // 유리벽: 틀(가로·세로) + 비스듬한 반사 + 너머 잎 그림자 + 아래 화단 턱
    g.fillStyle = withAlpha(C.mapFoliageDark, 0.55);
    for (let i = 0; i < 3; i++) { const hx = hash(x * 3 + i, y); circle(g, (hx % ts), fh * 0.25 + ((hx >> 5) % Math.max(1, Math.round(fh * 0.4))), ts * 0.2); g.fill(); }
    g.fillStyle = C.mapGlassShine;
    g.beginPath(); const s0 = (x * 11) % 24; g.moveTo(s0, 0); g.lineTo(s0 + 7, 0); g.lineTo(s0 - 6, fh - 6); g.lineTo(s0 - 13, fh - 6); g.closePath(); g.fill();
    g.fillStyle = C.mapGlassFrame;
    g.fillRect(0, 0, ts, 2.5);
    g.fillRect(0, Math.round(fh * 0.42), ts, 1.5);
    if (x % 2 === 0) g.fillRect(0, 0, 2, fh);
    g.fillStyle = C.mapWallBase; g.fillRect(0, fh - 6, ts, 6);
    g.fillStyle = C.mapFoliage; for (let i = 0; i < 3; i++) { circle(g, 5 + i * 11 + (h % 4), fh - 6, 3.2); g.fill(); } // 턱 위 잎
    return true;
  }
  return false;
}

/** 바깥 바닥(사막 모래밭) — 방 안이면 조금 다져진 모래 */
export function drawOutdoorFloor(g, map, x, y, px, py, ts, inRoom, C) {
  const h = hash(x, y);
  g.fillStyle = inRoom ? C.mapSandB : C.mapSandA; g.fillRect(px, py, ts + 1, ts + 1);
  if (!inRoom) duneRipples(g, px, py, ts, C.mapSandRipple, 11, 0.045);
  if (h % 13 === 0) { g.fillStyle = C.mapRockFace; ell(g, px + (h % 24) + 4, py + ((h >> 5) % 24) + 4, 2.4, 1.6); g.fill(); }
  if (h % 17 === 0) { g.fillStyle = withAlpha(C.mapPaper, 0.12); ell(g, px + ((h >> 3) % 24) + 4, py + ((h >> 8) % 24) + 4, 6, 2); g.fill(); }
}

/** 자연 바닥(흙·이끼·판석·데크·모래 패드)은 체커·판 베벨 없이 한 톤으로 */
export const NATURAL_FLOORS = new Set(['soil', 'moss', 'stone', 'deck', 'sandpad', 'mesa', 'basalt', 'flagstone', 'sunmosaic', 'starfloor', 'mossy', 'tombstone', 'techmat']);

/** 복도 표시: 온실 = 디딤돌 · 사막 바깥 = 바퀴 자국 + 말뚝 깃발 · 그 밖은 기본 점선(false) */
export function drawCorridorLook(g, map, c, ts, C) {
  if (map.look === 'canyon') return canyonCorridor(g, map, c, ts, C);
  if (map.look === 'temple') return templeCorridor(g, map, c, ts, C);
  if (map.look === 'greenhouse') {
    const horiz = c.w >= c.h, len = horiz ? c.w : c.h;
    for (let t = 0.9; t < len - 0.4; t += 1.7) {
      const k = hash(c.x * 7 + Math.round(t * 10), c.y);
      const sx = (horiz ? c.x + t : c.x + c.w / 2 + ((k % 5) - 2) * 0.08) * ts, sy = (horiz ? c.y + c.h / 2 + ((k % 5) - 2) * 0.08 : c.y + t) * ts;
      g.fillStyle = withAlpha(C.void, 0.25); ell(g, sx + 1.5, sy + 2.5, ts * 0.42, ts * 0.27); g.fill();
      g.fillStyle = C.mapPathStone; ell(g, sx, sy, ts * 0.42, ts * 0.27, (k % 7) * 0.1); g.fill();
      g.fillStyle = withAlpha(C.mapPaper, 0.14); ell(g, sx - 3, sy - 2, ts * 0.2, ts * 0.08); g.fill();
    }
    return true;
  }
  if (map.look === 'desert' && map.outdoorArr) {
    const mx = Math.floor(c.x + c.w / 2), my = Math.floor(c.y + c.h / 2);
    if (!map.outdoorArr[my * map.width + mx]) return false;
    const horiz = c.w >= c.h;
    g.strokeStyle = C.mapSandRipple; g.lineWidth = 3; g.setLineDash([5, 4]);
    for (const off of [-0.55, 0.55]) {
      g.beginPath();
      if (horiz) { const yy = (c.y + c.h / 2 + off) * ts; g.moveTo(c.x * ts, yy); g.lineTo((c.x + c.w) * ts, yy); }
      else { const xx = (c.x + c.w / 2 + off) * ts; g.moveTo(xx, c.y * ts); g.lineTo(xx, (c.y + c.h) * ts); }
      g.stroke();
    }
    g.setLineDash([]);
    const len = horiz ? c.w : c.h;
    for (let t = 3; t < len - 1; t += 9) { // 길잡이 말뚝(주황 깃발)
      const sx = (horiz ? c.x + t : c.x + 0.6) * ts, sy = (horiz ? c.y + 0.7 : c.y + t) * ts;
      g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(sx + 1, sy + 1, 5, 2);
      g.fillStyle = C.mgWoodDark; g.fillRect(sx, sy - 12, 2, 13);
      g.fillStyle = C.mapHazard; g.beginPath(); g.moveTo(sx + 2, sy - 12); g.lineTo(sx + 10, sy - 9); g.lineTo(sx + 2, sy - 6); g.closePath(); g.fill();
    }
    return true;
  }
  return false;
}

/** 바깥 장소 경계: 벽이 없으니 말뚝 + 처진 밧줄 */
export function drawOutdoorRoomEdge(g, r, ts, C) {
  const x0 = (r.x + 0.5) * ts, y0 = (r.y + 0.5) * ts, x1 = (r.x + r.w - 0.5) * ts, y1 = (r.y + r.h - 0.5) * ts;
  const posts = [];
  for (let x = x0; x <= x1 + 1; x += ts * 3) { posts.push([x, y0]); posts.push([x, y1]); }
  for (let y = y0 + ts * 3; y < y1 - 1; y += ts * 3) { posts.push([x0, y]); posts.push([x1, y]); }
  g.strokeStyle = withAlpha(C.mgWood, 0.9); g.lineWidth = 1.5;
  const sag = (ax, ay, bx, by) => { g.beginPath(); g.moveTo(ax, ay - 8); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 3, bx, by - 8); g.stroke(); };
  for (let x = x0; x < x1 - 1; x += ts * 3) { const nx = Math.min(x1, x + ts * 3); sag(x, y0, nx, y0); sag(x, y1, nx, y1); }
  for (let y = y0; y < y1 - 1; y += ts * 3) { const ny = Math.min(y1, y + ts * 3); sag(x0, y, x0, ny); sag(x1, y, x1, ny); }
  for (const [px, py] of posts) {
    g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(px - 1, py, 5, 2);
    g.fillStyle = C.mgWoodDark; g.fillRect(px - 1.5, py - 10, 3, 10);
    g.fillStyle = withAlpha(r.tint, 0.95); g.fillRect(px - 1.5, py - 10, 3, 3);
  }
}

/* ───────── 바닥 재질 ───────── */

export function drawLookFloor(g, kind, x, y, px, py, ts, tint, C) {
  if (canyonFloor(g, kind, x, y, px, py, ts, tint, C)) return true;
  if (templeFloor(g, kind, x, y, px, py, ts, tint, C)) return true;
  const h = hash(x * 3 + 1, y * 7 + 5);
  switch (kind) {
    case 'deck': { // 나무 데크: 가로 판자 + 엇갈린 이음매 + 못
      g.fillStyle = withAlpha(C.mgWood, 0.42); g.fillRect(px, py, ts, ts);
      g.fillStyle = withAlpha(C.mgWoodDark, 0.7);
      for (let r = 0; r < 4; r++) {
        g.fillRect(px, py + r * 8 + 7, ts, 1.2);
        const seam = (hash(y * 4 + r, Math.floor(x / 3)) % 3 === 0) && (x + r) % 3 === 0;
        if (seam) { g.fillRect(px + 4, py + r * 8, 1.2, 8); g.fillStyle = C.mapDecoLight; g.fillRect(px + 6, py + r * 8 + 3, 1.5, 1.5); g.fillStyle = withAlpha(C.mgWoodDark, 0.7); }
      }
      if (h % 9 === 0) { g.fillStyle = withAlpha(C.mgWoodDark, 0.5); ell(g, px + 18, py + 12, 3, 1.4); g.fill(); } // 옹이
      return true;
    }
    case 'moss': { // 이끼 낀 돌바닥: 돌 윤곽 + 이끼 얼룩
      g.fillStyle = withAlpha(C.mapPathStone, 0.18); g.fillRect(px, py, ts, ts);
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(px, py + 12 + (h % 6)); g.lineTo(px + 14, py + 10 + (h % 5)); g.lineTo(px + ts, py + 15); g.moveTo(px + 14, py + 10 + (h % 5)); g.lineTo(px + 17, py + ts); g.stroke();
      for (let i = 0; i < 3; i++) { const k = hash(x * 5 + i, y * 3); g.fillStyle = withAlpha(i ? C.mapFoliageLight : C.mapFoliage, 0.4); circle(g, px + (k % ts), py + ((k >> 6) % ts), 4 + (k % 4)); g.fill(); }
      return true;
    }
    case 'soil': { // 일군 흙: 이랑 + 작은 돌·새싹
      g.fillStyle = withAlpha(C.mgSoil, 0.5); g.fillRect(px, py, ts, ts);
      g.fillStyle = withAlpha(C.mgSoilDark, 0.6);
      for (let r = 4; r < ts; r += 8) g.fillRect(px, py + r + Math.sin(x + r) * 1, ts, 2);
      if (h % 4 === 0) { g.fillStyle = C.mapPathStone; circle(g, px + (h % 26) + 3, py + ((h >> 5) % 26) + 3, 1.6); g.fill(); }
      if (h % 7 === 1) { g.strokeStyle = C.mgLeaf; g.lineWidth = 1.5; const sx = px + (h % 20) + 6, sy = py + ((h >> 4) % 18) + 10; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - 3, sy - 4); g.moveTo(sx, sy); g.lineTo(sx + 3, sy - 4); g.stroke(); }
      return true;
    }
    case 'stone': { // 판석: 두 칸 크기 불규칙 돌판
      g.fillStyle = withAlpha(C.mapPathStone, 0.3); g.fillRect(px, py, ts, ts);
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1.6;
      g.beginPath();
      if (x % 2 === 0) g.moveTo(px + 1, py), g.lineTo(px + 2, py + ts);
      if (y % 2 === 0) g.moveTo(px, py + 1 + (h % 3)), g.lineTo(px + ts, py + 2);
      if (h % 3 === 0) { g.moveTo(px + ts * 0.5, py); g.lineTo(px + ts * 0.6, py + ts * 0.5); }
      g.stroke();
      g.fillStyle = C.mapDecoLight; g.fillRect(px + 4, py + 4, ts * 0.35, 1.5);
      return true;
    }
    case 'sandpad': { // 다진 모래 작업장: 바퀴 자국 + 발자국 + 돌
      g.strokeStyle = C.mapSandRipple; g.lineWidth = 2;
      if (y % 5 === 1) { g.beginPath(); g.moveTo(px, py + 10); g.lineTo(px + ts, py + 10); g.moveTo(px, py + 20); g.lineTo(px + ts, py + 20); g.stroke(); }
      if (h % 6 === 0) { g.fillStyle = C.mapSandRipple; ell(g, px + 10, py + 12, 2.2, 3.4, 0.3); g.fill(); ell(g, px + 18, py + 20, 2.2, 3.4, 0.3); g.fill(); }
      if (h % 11 === 0) { g.fillStyle = C.mapRockFace; ell(g, px + (h % 22) + 5, py + ((h >> 6) % 22) + 5, 3, 2); g.fill(); }
      return true;
    }
    default:
      return false;
  }
}

/** 어두운 방(균류 동굴): 바닥을 한 톤 내리고 점점이 빛나는 포자(빛 번짐 없이 작은 점) */
export function drawDarkRoomTile(g, x, y, px, py, ts, C) {
  g.fillStyle = withAlpha(C.void, 0.3); g.fillRect(px, py, ts, ts);
  const h = hash(x * 9, y * 5);
  if (h % 5 === 0) { g.fillStyle = C.mgPetal4; circle(g, px + (h % 28) + 2, py + ((h >> 6) % 28) + 2, 1.2); g.fill(); }
  if (h % 13 === 0) { g.fillStyle = C.mgPetal6; circle(g, px + ((h >> 3) % 28) + 2, py + ((h >> 9) % 28) + 2, 1); g.fill(); }
}

/* ───────── 벽 장식 ───────── */

export function drawLookWall(g, kind, px, py, ts, tint, C, seed) {
  if (canyonWall(g, kind, px, py, ts, tint, C, seed)) return true;
  if (templeWall(g, kind, px, py, ts, tint, C, seed)) return true;
  switch (kind) {
    case 'vine': { // 늘어진 덩굴 두세 가닥 + 잎
      const n = 2 + (seed % 2);
      for (let i = 0; i < n; i++) {
        const sx = px + 6 + i * ((ts - 12) / Math.max(1, n - 1)), len = ts * (0.55 + ((seed >> (i * 3)) % 6) / 14);
        g.strokeStyle = C.mapFoliageDark; g.lineWidth = 2;
        g.beginPath(); g.moveTo(sx, py - ts * 0.4); g.bezierCurveTo(sx + 4, py, sx - 4, py + len * 0.6, sx + 1, py + len); g.stroke();
        for (let k = 0; k < 4; k++) {
          const t = k / 4, lx = sx + Math.sin(t * 6 + i) * 3, ly = py - ts * 0.3 + t * (len + ts * 0.3);
          g.fillStyle = k % 2 ? C.mapFoliageLight : C.mapFoliage; ell(g, lx + (k % 2 ? 3 : -3), ly, 3.2, 2, k % 2 ? 0.6 : -0.6); g.fill();
        }
        if ((seed >> i) % 3 === 0) { g.fillStyle = C.mgPetal1; circle(g, sx + 1, py + len, 2.2); g.fill(); }
      }
      return true;
    }
    case 'hive': { // 매달린 꽃가루 주머니(외계 벌집): 줄무늬 타원
      const cx = px + ts / 2, cy = py + ts * 0.45;
      g.strokeStyle = C.mapFoliageDark; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, py - ts * 0.3); g.lineTo(cx, cy - 8); g.stroke();
      g.fillStyle = C.mgPetal3; ell(g, cx, cy, 8, 10); g.fill();
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 1.2;
      for (const f of [-4, 0, 4]) { g.beginPath(); g.ellipse(cx, cy + f, 7.6 - Math.abs(f) * 0.3, 2.2, 0, 0, Math.PI); g.stroke(); }
      g.fillStyle = C.mapInk; circle(g, cx, cy + 6, 1.8); g.fill();
      return true;
    }
    case 'drawers': { // 벽 종자 서랍(3×2 칸, 손잡이 + 씨앗 색 이름표)
      g.fillStyle = C.mgWoodDark; g.fillRect(px + 2, py + 4, ts - 4, ts - 7);
      const cols = [C.mgSeed1, C.mgSeed2, C.mgSeed3];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const dx = px + 4 + c * ((ts - 8) / 3), dy = py + 6 + r * ((ts - 11) / 2), dw = (ts - 8) / 3 - 1.5, dh = (ts - 11) / 2 - 1.5;
        g.fillStyle = C.mgWood; g.fillRect(dx, dy, dw, dh);
        g.fillStyle = cols[(seed + r * 3 + c) % 3]; g.fillRect(dx + 1.5, dy + 1.5, dw - 3, 2);
        g.fillStyle = C.mapInk; g.fillRect(dx + dw / 2 - 1.5, dy + dh - 3.5, 3, 1.5);
      }
      return true;
    }
    case 'rootwall': { // 벽을 타고 내려온 뿌리
      g.strokeStyle = C.mgWoodDark; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const sx = px + 4 + ((seed >> (i * 4)) % (ts - 8));
        g.lineWidth = 3 - i * 0.7;
        g.beginPath(); g.moveTo(sx, py - ts * 0.4); g.bezierCurveTo(sx + 6, py, sx - 5, py + ts * 0.4, sx + 2, py + ts - 3);
        g.moveTo(sx + 2, py + ts * 0.2); g.quadraticCurveTo(sx + 9, py + ts * 0.35, sx + 11, py + ts * 0.6);
        g.stroke();
      }
      g.lineCap = 'butt';
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 바닥 생활 소품 (맵 고유) ───────── */

export const LOOK_ITEM_SIZE = {
  leaves: [2, 1], basket: [1, 1], rope: [1, 2], petals: [1, 1], watercan: [1, 1], bulbbox: [1, 1], frost: [2, 2], sack: [1, 1],
  stones: [1, 1], frog: [1, 1], bones: [2, 1], spores: [2, 2], tire: [1, 1], scrap: [2, 1], ore: [1, 1], crate: [1, 1],
  ...CANYON_ITEM_SIZE,
  ...TEMPLE_ITEM_SIZE,
};
export const LOOK_FLAT = new Set(['leaves', 'petals', 'frost', 'spores', 'rope', ...CANYON_FLAT, ...TEMPLE_FLAT]);

export function drawLookItem(g, it, ts, C) {
  if (canyonItem(g, it, ts, C)) return true;
  if (templeItem(g, it, ts, C)) return true;
  const x = it.x * ts, y = it.y * ts, w = it.w * ts, h = it.h * ts, seed = Math.abs(it.seed);
  const cx = x + w / 2, cy = y + h / 2;
  const shadow = (sx, sy, rx, ry) => { g.fillStyle = withAlpha(C.void, 0.24); ell(g, sx + 1.5, sy + 2, rx, ry); g.fill(); };
  switch (it.kind) {
    case 'leaves': { // 떨어진 잎 무더기
      for (let i = 0; i < 6 * it.w * it.h; i++) {
        const k = hash(seed + i, i * 3);
        g.fillStyle = [C.mgLeafDry, C.mgLeafDryDark, C.mgLeaf][k % 3];
        ell(g, x + 4 + (k % Math.max(1, w - 8)), y + 4 + ((k >> 7) % Math.max(1, h - 8)), 4, 2, (k % 10) * 0.3); g.fill();
      }
      return true;
    }
    case 'basket': { // 수확 바구니(엮은 결 + 담긴 열매)
      shadow(cx, cy + 6, 11, 4);
      g.fillStyle = C.mgWoodDark; ell(g, cx, cy + 3, 11, 8); g.fill();
      g.fillStyle = C.mgWood; ell(g, cx, cy, 11, 7); g.fill();
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 1; for (let i = -8; i <= 8; i += 4) { g.beginPath(); g.moveTo(cx + i, cy - 6); g.lineTo(cx + i, cy + 6); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.fillStyle = [C.mgPetal1, C.mgPetal5, C.mgLeaf][(seed + i) % 3]; circle(g, cx - 5 + i * 3.5, cy - 2 + (i % 2) * 2, 3); g.fill(); }
      return true;
    }
    case 'rope': { // 감긴 밧줄 + 늘어진 끝
      g.strokeStyle = C.mgWood; g.lineWidth = 2.4;
      for (let r = 9; r > 2; r -= 3) { ell(g, cx, y + ts * 0.5, r, r * 0.6); g.stroke(); }
      g.beginPath(); g.moveTo(cx + 9, y + ts * 0.5); g.quadraticCurveTo(cx + 2, y + h * 0.7, cx - 4, y + h - 5); g.stroke();
      return true;
    }
    case 'petals': { // 흩어진 꽃잎
      for (let i = 0; i < 9; i++) { const k = hash(seed + i * 7, i); g.fillStyle = [C.mgPetal1, C.mgPetal2, C.mgPetal3][k % 3]; ell(g, x + 4 + (k % (w - 8)), y + 4 + ((k >> 6) % (h - 8)), 2.6, 1.6, k % 6); g.fill(); }
      return true;
    }
    case 'watercan': { // 물뿌리개
      shadow(cx, cy + 7, 9, 3);
      g.fillStyle = C.mgMetalDark; g.fillRect(cx - 7, cy - 4, 12, 11);
      g.fillStyle = C.mgMetal; g.fillRect(cx - 7, cy - 6, 12, 4);
      g.strokeStyle = C.mgMetal; g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx + 5, cy + 2); g.lineTo(cx + 12, cy - 6); g.stroke();
      g.fillStyle = C.mgMetal; g.fillRect(cx + 10, cy - 9, 5, 4);
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 2; g.beginPath(); g.arc(cx - 1, cy - 6, 5, Math.PI, 0); g.stroke();
      return true;
    }
    case 'bulbbox': { // 알뿌리 상자
      shadow(cx, cy + 7, 11, 3);
      g.fillStyle = C.mgWoodDark; g.fillRect(cx - 11, cy - 4, 22, 11);
      g.fillStyle = C.mgWood; g.fillRect(cx - 11, cy - 8, 22, 5);
      for (let i = 0; i < 4; i++) { g.fillStyle = C.mgSeed1; circle(g, cx - 7 + i * 5, cy - 6, 2.6); g.fill(); g.fillStyle = C.mgLeaf; g.fillRect(cx - 7.5 + i * 5, cy - 11, 1.2, 4); }
      return true;
    }
    case 'frost': { // 종자 금고 바닥 서리(옅은 결정 무늬)
      g.strokeStyle = withAlpha(C.mgGlass, 0.35); g.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const k = hash(seed + i, 3), fx = x + 6 + (k % (w - 12)), fy = y + 6 + ((k >> 5) % (h - 12)), r = 4 + (k % 5);
        g.beginPath(); for (let a = 0; a < 6; a++) { const t = (a / 6) * TAU; g.moveTo(fx, fy); g.lineTo(fx + Math.cos(t) * r, fy + Math.sin(t) * r); } g.stroke();
      }
      g.fillStyle = withAlpha(C.mgGlass, 0.08); g.fillRect(x + 2, y + 2, w - 4, h - 4);
      return true;
    }
    case 'sack': { // 흙·비료 포대(접힌 윗부분 + 글자 띠)
      shadow(cx, cy + 8, 10, 3);
      g.fillStyle = C.mgSandLight; g.beginPath(); g.moveTo(cx - 9, cy + 8); g.lineTo(cx - 10, cy - 4); g.quadraticCurveTo(cx, cy - 11, cx + 10, cy - 4); g.lineTo(cx + 9, cy + 8); g.closePath(); g.fill();
      g.fillStyle = withAlpha(C.void, 0.18); g.fillRect(cx - 9, cy + 4, 18, 4);
      g.fillStyle = C.mgLeafDark; g.fillRect(cx - 6, cy - 1, 12, 3);
      return true;
    }
    case 'stones': { // 돌 몇 개
      for (let i = 0; i < 4; i++) { const k = hash(seed + i, i + 9); const sx = x + 6 + (k % (w - 12)), sy = y + 8 + ((k >> 5) % (h - 14)), r = 2.5 + (k % 3); shadow(sx, sy, r, r * 0.6); g.fillStyle = C.mapPathStone; ell(g, sx, sy, r, r * 0.75); g.fill(); g.fillStyle = withAlpha(C.mapPaper, 0.2); ell(g, sx - 1, sy - 1, r * 0.45, r * 0.25); g.fill(); }
      return true;
    }
    case 'frog': { // 외계 개구리(눈 셋)
      shadow(cx, cy + 4, 7, 2.5);
      g.fillStyle = C.mgPetal4; ell(g, cx, cy, 7, 5); g.fill();
      g.fillStyle = C.mgLeafDark; ell(g, cx - 6, cy + 3, 3, 1.6); g.fill(); ell(g, cx + 6, cy + 3, 3, 1.6); g.fill();
      for (const ox of [-3.5, 0, 3.5]) { g.fillStyle = C.mapPaper; circle(g, cx + ox, cy - 4, 1.8); g.fill(); g.fillStyle = C.mapInk; circle(g, cx + ox, cy - 4, 0.8); g.fill(); }
      return true;
    }
    case 'bones': { // 사막 동물 뼈(갈비 + 머리)
      g.strokeStyle = C.mapPaper; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 8, cy); g.lineTo(x + w - 18, cy);
      for (let i = 0; i < 4; i++) { const bx = x + 14 + i * 8; g.moveTo(bx, cy); g.quadraticCurveTo(bx + 3, cy - 7, bx + 1, cy - 10); g.moveTo(bx, cy); g.quadraticCurveTo(bx + 3, cy + 7, bx + 1, cy + 10); }
      g.stroke(); g.lineCap = 'butt';
      g.fillStyle = C.mapPaper; ell(g, x + w - 12, cy, 7, 5); g.fill();
      g.fillStyle = C.mapInk; circle(g, x + w - 11, cy - 1.5, 1.4); g.fill();
      return true;
    }
    case 'spores': { // 바닥에 깔린 포자 가루(작은 점 무리)
      for (let i = 0; i < 26; i++) { const k = hash(seed + i, i * 5); g.fillStyle = withAlpha(k % 2 ? C.mgPetal6 : C.mgPetal4, 0.55); circle(g, x + 4 + (k % (w - 8)), y + 4 + ((k >> 6) % (h - 8)), 0.8 + (k % 3) * 0.4); g.fill(); }
      return true;
    }
    case 'tire': { // 버려진 바퀴(반쯤 모래에 묻힘)
      shadow(cx, cy + 3, 11, 5);
      g.fillStyle = C.mapInk; ell(g, cx, cy, 11, 8); g.fill();
      g.fillStyle = C.mapSandB; ell(g, cx, cy, 5, 3.4); g.fill();
      g.strokeStyle = C.mapPropDark; g.lineWidth = 1; for (let a = 0; a < 10; a++) { const t = (a / 10) * TAU; g.beginPath(); g.moveTo(cx + Math.cos(t) * 8, cy + Math.sin(t) * 5.8); g.lineTo(cx + Math.cos(t) * 10.5, cy + Math.sin(t) * 7.6); g.stroke(); }
      g.fillStyle = C.mapSandA; g.beginPath(); g.ellipse(cx, cy + 4, 12, 5, 0, 0, Math.PI); g.fill();
      return true;
    }
    case 'scrap': { // 고철 조각: 휜 판 + 볼트
      shadow(cx, cy + 5, w * 0.35, 3);
      g.fillStyle = C.mgMetalDark; g.beginPath(); g.moveTo(x + 6, cy + 4); g.lineTo(x + 14, cy - 7); g.lineTo(x + w - 10, cy - 4); g.lineTo(x + w - 6, cy + 6); g.closePath(); g.fill();
      g.fillStyle = C.mgMetal; g.beginPath(); g.moveTo(x + 14, cy - 7); g.lineTo(x + w - 10, cy - 4); g.lineTo(x + w - 14, cy - 1); g.lineTo(x + 16, cy - 3); g.closePath(); g.fill();
      g.fillStyle = C.mapBarrel; g.fillRect(x + w * 0.45, cy, 8, 3); // 녹
      g.fillStyle = C.mapInk; circle(g, x + 18, cy + 1, 1.4); g.fill(); circle(g, x + w - 14, cy + 2, 1.4); g.fill();
      return true;
    }
    case 'ore': { // 광석 몇 덩이
      for (let i = 0; i < 3; i++) { const sx = cx - 7 + i * 7, sy = cy + (i % 2) * 4; shadow(sx, sy + 2, 4, 2); g.fillStyle = C.mgOre; g.beginPath(); g.moveTo(sx - 4, sy + 2); g.lineTo(sx - 2, sy - 4); g.lineTo(sx + 3, sy - 3); g.lineTo(sx + 4, sy + 2); g.closePath(); g.fill(); g.fillStyle = C.mapPaper; g.fillRect(sx, sy - 2, 1.5, 1.5); }
      return true;
    }
    case 'crate': { // 작은 나무 상자
      shadow(cx, cy + 8, 11, 3);
      g.fillStyle = C.mgWoodDark; g.fillRect(cx - 10, cy - 2, 20, 10);
      g.fillStyle = C.mgWood; g.fillRect(cx - 10, cy - 9, 20, 7);
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 1.2; g.strokeRect(cx - 10, cy - 9, 20, 17);
      g.beginPath(); g.moveTo(cx - 10, cy - 2); g.lineTo(cx + 10, cy + 8); g.stroke();
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 맵 고유 소품 (3/4 시점, 발자국 안) ───────── */

/**
 * @param H { box3, cylinder, drawSolidBase } — mapRender의 공통 도형
 * @returns true면 그렸음
 */
export function drawLookProp(g, p, ts, C, H) {
  if (canyonProp(g, p, ts, C, H)) return true;
  if (templeProp(g, p, ts, C, H)) return true;
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const tint = p.tint ?? C.mapProp;
  const { box3, cylinder, drawSolidBase } = H;
  const seed = hash(p.x * 7 + 3, p.y * 11 + 1);
  switch (p.kind) {
    /* ── 온실 ── */
    case 'tree': { // 큰 외계 나무: 뿌리 받침 + 굵은 줄기 + 겹친 잎 덩이 + 빛나지 않는 청록 열매
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, by = y + h - ts * 0.5;
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 4; g.lineCap = 'round';
      for (const dx of [-1, -0.45, 0.5, 1]) { g.beginPath(); g.moveTo(cx, by - 6); g.quadraticCurveTo(cx + dx * ts * 0.5, by, cx + dx * ts * 0.9, by + ts * 0.25); g.stroke(); }
      g.lineCap = 'butt';
      g.fillStyle = C.mgWoodDark; g.fillRect(cx - ts * 0.28, y + h * 0.45, ts * 0.56, by - (y + h * 0.45));
      g.fillStyle = C.mgWood; g.fillRect(cx - ts * 0.28, y + h * 0.45, ts * 0.18, by - (y + h * 0.45));
      const blobs = [[0, 0.3, 0.42], [-0.28, 0.38, 0.3], [0.28, 0.36, 0.32], [-0.14, 0.18, 0.28], [0.16, 0.16, 0.26], [0, 0.48, 0.28]];
      for (const [ox, oy, r] of blobs) { g.fillStyle = C.mapFoliageDark; circle(g, cx + ox * w + 2, y + oy * h + 3, r * w * 0.62); g.fill(); }
      blobs.forEach(([ox, oy, r], i) => { g.fillStyle = i % 2 ? C.mapFoliage : C.mapFoliageLight; circle(g, cx + ox * w, y + oy * h, r * w * 0.58); g.fill(); });
      for (let i = 0; i < 7; i++) { const k = hash(seed + i, 5); g.fillStyle = C.mgPetal4; circle(g, x + w * 0.2 + (k % (w * 0.6)), y + h * 0.12 + ((k >> 6) % (h * 0.4)), 2.6); g.fill(); g.fillStyle = withAlpha(C.mapPaper, 0.5); circle(g, x + w * 0.2 + (k % (w * 0.6)) - 0.8, y + h * 0.12 + ((k >> 6) % (h * 0.4)) - 0.8, 0.8); g.fill(); }
      return true;
    }
    case 'flowerbed': { // 나무 화단 + 흙 + 줄기 + 꽃(색 = color)
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.32, C.mgSoil, C.mgWoodDark, C, C.mgWood);
      g.fillStyle = C.mgWood; g.fillRect(b.tx, b.fy - 3, b.tw, 3);
      const col = petal(C, p.color), n = Math.max(3, Math.round(p.w * p.h * 2.3));
      for (let i = 0; i < n; i++) {
        const k = hash(seed + i, i), fx = b.tx + 6 + (k % Math.max(1, b.tw - 12)), fy = b.ty + 5 + ((k >> 7) % Math.max(1, b.th - 6));
        g.strokeStyle = C.mgStem; g.lineWidth = 1.5; g.beginPath(); g.moveTo(fx, fy + 5); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = C.mgLeaf; ell(g, fx + 3, fy + 3, 2.6, 1.3, 0.5); g.fill();
        g.fillStyle = col; for (let a = 0; a < 5; a++) { circle(g, fx + Math.cos((a / 5) * TAU) * 2.6, fy - 1 + Math.sin((a / 5) * TAU) * 2.2, 2); g.fill(); }
        g.fillStyle = C.mgPetal6; circle(g, fx, fy - 1, 1.1); g.fill();
      }
      return true;
    }
    case 'seedtray': { // 육묘 선반: 칸 나뉜 판 + 새싹
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.38, C.mapPropTop, C.mapPropFront, C);
      const cols = Math.max(3, p.w * 2), rows = Math.max(2, p.h * 2 - 1), cw = (b.tw - 6) / cols, chh = (b.th - 6) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const cx = b.tx + 3 + c * cw, cy = b.ty + 3 + r * chh;
        g.fillStyle = C.mgSoilDark; g.fillRect(cx + 1, cy + 1, cw - 2, chh - 2);
        if (hash(seed + c, r) % 5) { g.strokeStyle = C.mgLeaf; g.lineWidth = 1.4; const sx = cx + cw / 2, sy = cy + chh * 0.7; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy - chh * 0.35); g.moveTo(sx, sy - chh * 0.3); g.lineTo(sx - 3, sy - chh * 0.55); g.moveTo(sx, sy - chh * 0.3); g.lineTo(sx + 3, sy - chh * 0.55); g.stroke(); }
      }
      g.fillStyle = C.mapPropDark; for (let i = 0; i < 3; i++) g.fillRect(b.tx + 6 + i * (b.tw / 3), b.fy + b.fd * 0.4, b.tw / 3 - 10, 3); // 정면 이름표 줄
      return true;
    }
    case 'mushroom': { // 큰 외계 버섯: 줄기 + 보라 갓 + 점 + 갓 아래 주름
      const cx = x + w / 2, big = p.w > 1;
      const capR = w * 0.44, capY = y + h * (big ? 0.38 : 0.36), stemW = w * 0.16;
      g.fillStyle = withAlpha(C.void, 0.26); ell(g, cx + 2, y + h - 5, w * 0.36, h * 0.1); g.fill();
      g.fillStyle = C.mapPaper; g.fillRect(cx - stemW / 2, capY, stemW, y + h - 5 - capY);
      g.fillStyle = withAlpha(C.void, 0.18); g.fillRect(cx + stemW * 0.1, capY, stemW * 0.4, y + h - 5 - capY);
      g.fillStyle = C.mgPetal2; ell(g, cx, capY, capR, capR * 0.62); g.fill();
      g.fillStyle = withAlpha(C.void, 0.28); g.beginPath(); g.ellipse(cx, capY + 1, capR, capR * 0.3, 0, 0, Math.PI); g.fill();
      g.strokeStyle = C.mapInk; g.lineWidth = 1.2; ell(g, cx, capY, capR, capR * 0.62); g.stroke();
      for (let i = 0; i < (big ? 6 : 3); i++) { const k = hash(seed + i, 2); g.fillStyle = C.mgPetal6; circle(g, cx - capR * 0.6 + (k % Math.max(1, Math.round(capR * 1.2))), capY - capR * 0.35 + ((k >> 5) % Math.max(1, Math.round(capR * 0.4))), big ? 2.6 : 1.6); g.fill(); }
      return true;
    }
    case 'flytrap': { // 식충 식물: 화분 + 입을 벌린 잎 덫(가시 이빨)
      const b = box3(g, x + w * 0.22, y + h * 0.55, w * 0.56, h * 0.42, ts * 0.22, C.mgSoilDark, C.mgPotDark, C, C.mgPot);
      const n = p.w >= 3 ? 4 : 3, cx = x + w / 2;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.75, len = h * (0.34 + (i % 2) * 0.08);
        const hx = cx + Math.cos(a) * len, hy = b.ty + 4 + Math.sin(a) * len;
        g.strokeStyle = C.mgStem; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx, b.ty + 4); g.quadraticCurveTo(cx + Math.cos(a) * len * 0.4, hy + len * 0.3, hx, hy); g.stroke();
        const r = ts * (p.w >= 3 ? 0.36 : 0.28);
        g.save(); g.translate(hx, hy); g.rotate(a + Math.PI / 2);
        g.fillStyle = C.mgLeafDark; g.beginPath(); g.ellipse(0, -r * 0.2, r, r * 0.55, 0, Math.PI, 0); g.fill();
        g.fillStyle = C.mgPetal1; g.beginPath(); g.ellipse(0, -r * 0.2, r * 0.82, r * 0.34, 0, Math.PI, 0); g.fill();
        g.fillStyle = C.mgLeaf; g.beginPath(); g.ellipse(0, r * 0.2, r, r * 0.5, 0, 0, Math.PI); g.fill();
        g.fillStyle = C.mapPaper; for (let t = -3; t <= 3; t++) { g.beginPath(); g.moveTo(t * r * 0.27, -r * 0.2); g.lineTo(t * r * 0.27 + 1.5, -r * 0.2 - 4); g.lineTo(t * r * 0.27 + 3, -r * 0.2); g.fill(); }
        g.restore();
      }
      return true;
    }
    case 'drawers': { // 종자 보관장: 서랍 줄(가로면 정면, 세로면 윗면에서 본 서랍 머리)
      const horiz = w >= h;
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, horiz ? h * 0.62 : ts * 0.42, C.mgWood, C.mgWoodDark, C, C.mgWood);
      const cells = Math.max(p.w, p.h) * 2, cols = [C.mgSeed1, C.mgSeed2, C.mgSeed3];
      for (let i = 0; i < cells; i++) {
        if (horiz) {
          const dw = (b.tw - 4) / cells, dx = b.tx + 2 + i * dw;
          for (const [dy, dh] of [[b.fy + 2, b.fd / 2 - 3], [b.fy + b.fd / 2, b.fd / 2 - 3]]) { g.fillStyle = C.mgWood; g.fillRect(dx + 1, dy, dw - 2, dh); g.fillStyle = cols[(i + Math.round(dy)) % 3]; g.fillRect(dx + 3, dy + 2, dw - 6, 2); g.fillStyle = C.mapInk; g.fillRect(dx + dw / 2 - 1.5, dy + dh - 3, 3, 1.5); }
        } else {
          const dh = (b.th - 4) / cells, dy = b.ty + 2 + i * dh;
          g.fillStyle = withAlpha(C.mgWoodDark, 0.6); g.fillRect(b.tx + 2, dy + dh - 1.5, b.tw - 4, 1.5);
          g.fillStyle = cols[i % 3]; g.fillRect(b.tx + 5, dy + 2, 6, 3);
          g.fillStyle = C.mapInk; g.fillRect(b.tx + b.tw - 9, dy + dh / 2 - 1, 4, 2);
        }
      }
      return true;
    }
    case 'channel': { // 수경 재배 수로: 긴 물길 + 둥근 상추 + 앞면 파이프
      const b = box3(g, x + 1, y + 3, w - 2, h - 6, ts * 0.32, C.mapPropTop, C.mapPropFront, C);
      g.fillStyle = C.mgWaterDeep; g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, b.th - 5);
      g.fillStyle = withAlpha(C.mgWater, 0.6); g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, 2);
      for (let sx = b.tx + ts * 0.5; sx < b.tx + b.tw - 6; sx += ts * 0.75) {
        g.fillStyle = C.mgLeafDark; circle(g, sx, b.ty + b.th / 2 + 1, ts * 0.2); g.fill();
        g.fillStyle = C.mgLeaf; for (let a = 0; a < 5; a++) { ell(g, sx + Math.cos(a * 1.26) * 3, b.ty + b.th / 2 + Math.sin(a * 1.26) * 2, 3.6, 2.2, a * 1.26); g.fill(); }
      }
      g.fillStyle = C.mgMetal; g.fillRect(b.tx + 2, b.fy + b.fd * 0.35, b.tw - 4, 3);
      return true;
    }
    case 'labbench': { // 유전자 실험대: 흰 상판 + 플라스크·시험관대·현미경
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.3, C.mapPaper, C.mapPropFront, C, C.mgGlass);
      const fl = [C.mgNut1, C.mgNut2, C.mgNut3, C.mgPetal2];
      for (let i = 0; i < 3; i++) { const fx = b.tx + 12 + i * 14, fy = b.ty + b.th * 0.55; g.fillStyle = withAlpha(C.mgGlass, 0.7); circle(g, fx, fy, 5); g.fill(); g.fillStyle = fl[(seed + i) % 4]; g.beginPath(); g.arc(fx, fy, 4.4, 0, Math.PI); g.fill(); g.fillStyle = C.mgGlass; g.fillRect(fx - 1.5, fy - 9, 3, 5); }
      const rx = b.tx + b.tw * 0.5; g.fillStyle = C.mapPropDark; g.fillRect(rx, b.ty + 4, 26, 6);
      for (let i = 0; i < 5; i++) { g.fillStyle = fl[i % 4]; g.fillRect(rx + 2 + i * 5, b.ty + 1, 3, 7); }
      const mx = b.tx + b.tw - 18, my = b.ty + b.th * 0.5; // 현미경
      g.fillStyle = C.mapInk; g.fillRect(mx - 6, my + 4, 12, 4); g.fillRect(mx - 1.5, my - 8, 3, 13);
      g.fillStyle = C.mgMetal; circle(g, mx, my - 9, 3); g.fill();
      return true;
    }
    case 'fan': { // 공조 대형 팬: 상자 + 둥근 철망 + 날개
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.5, C.mapPropDark, C.mapPropFront, C);
      const cx = b.tx + b.tw / 2, cy = b.ty + b.th / 2, r = Math.min(b.tw, b.th) * 0.44;
      g.fillStyle = C.mapInk; circle(g, cx, cy, r); g.fill();
      g.fillStyle = C.mgMetal; for (let i = 0; i < 5; i++) { g.save(); g.translate(cx, cy); g.rotate((i / 5) * TAU + 0.3); g.beginPath(); g.ellipse(r * 0.45, 0, r * 0.45, r * 0.16, 0.35, 0, TAU); g.fill(); g.restore(); }
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 1; for (const k of [1, 0.7, 0.4]) { circle(g, cx, cy, r * k); g.stroke(); }
      g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();
      g.fillStyle = C.mapPropEdge; circle(g, cx, cy, 3.5); g.fill();
      g.fillStyle = C.mapHazard; g.fillRect(b.tx + 4, b.fy + b.fd - 7, b.tw - 8, 3);
      return true;
    }
    case 'compost': { // 퇴비통: 나무 살 + 흙 더미 + 잎
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.45, C.mgSoilDark, C.mgWood, C, C.mgWood);
      g.fillStyle = C.mgWoodDark; for (let sx = b.tx + 5; sx < b.tx + b.tw - 3; sx += 9) g.fillRect(sx, b.fy + 1, 2, b.fd - 2);
      g.fillStyle = C.mgSoil; ell(g, b.tx + b.tw / 2, b.ty + b.th / 2 + 2, b.tw * 0.4, b.th * 0.36); g.fill();
      for (let i = 0; i < 8; i++) { const k = hash(seed + i, 4); g.fillStyle = [C.mgLeafDry, C.mgLeafDryDark, C.mgLeaf][k % 3]; ell(g, b.tx + 6 + (k % (b.tw - 12)), b.ty + 4 + ((k >> 6) % Math.max(1, b.th - 6)), 3, 1.6, k % 5); g.fill(); }
      return true;
    }
    case 'reeds': { // 갈대: 물가 받침 + 줄기 + 부들 머리
      g.fillStyle = withAlpha(C.mgWater, 0.35); ell(g, x + w / 2, y + h - 8, w * 0.48, 7); g.fill();
      for (let i = 0; i < 7; i++) {
        const k = hash(seed + i, 6), sx = x + 4 + (k % (w - 8)), top = y + 6 + ((k >> 5) % Math.round(h * 0.35)), bot = y + h - 8;
        g.strokeStyle = i % 2 ? C.mgStem : C.mgLeafDark; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, bot); g.quadraticCurveTo(sx + 3, (top + bot) / 2, sx + 1, top); g.stroke();
        if (i % 2 === 0) { g.fillStyle = C.mgWoodDark; ell(g, sx + 1, top + 5, 2.4, 6); g.fill(); }
      }
      return true;
    }
    case 'pond': { // 연못: 돌 테두리 + 깊은 물 + 연잎 + 꽃
      const cx = x + w / 2, cy = y + h / 2;
      g.fillStyle = withAlpha(C.void, 0.24); ell(g, cx + 2, cy + 4, w * 0.48, h * 0.46); g.fill();
      g.fillStyle = C.mapPathStone; ell(g, cx, cy, w * 0.48, h * 0.45); g.fill();
      g.fillStyle = C.mgWaterDeep; ell(g, cx, cy + 1, w * 0.42, h * 0.37); g.fill();
      g.fillStyle = withAlpha(C.mgWater, 0.55); ell(g, cx - w * 0.06, cy - h * 0.06, w * 0.32, h * 0.24); g.fill();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.fillStyle = i % 2 ? withAlpha(C.mapPaper, 0.18) : withAlpha(C.void, 0.2); ell(g, cx + Math.cos(a) * w * 0.45, cy + Math.sin(a) * h * 0.42, 6, 3.6, a); g.fill(); }
      for (let i = 0; i < 4; i++) {
        const k = hash(seed + i, 8), lx = cx - w * 0.25 + (k % Math.round(w * 0.5)), ly = cy - h * 0.18 + ((k >> 6) % Math.round(h * 0.36));
        g.fillStyle = C.mgLeaf; g.beginPath(); g.moveTo(lx, ly); g.ellipse(lx, ly, 7, 4.5, 0, 0.4, TAU - 0.1); g.closePath(); g.fill();
        if (i === 1) { g.fillStyle = C.mgPetal1; for (let a = 0; a < 5; a++) { circle(g, lx + Math.cos(a * 1.26) * 2.4, ly - 2 + Math.sin(a * 1.26) * 1.8, 1.8); g.fill(); } }
      }
      return true;
    }
    case 'log': { // 쓰러진 통나무: 가로 원통 + 나이테 끝 + 이끼
      const top = y + h * 0.18, bot = y + h * 0.86, ry = (bot - top) / 2, cy = (top + bot) / 2;
      g.fillStyle = withAlpha(C.void, 0.24); g.fillRect(x + 6, bot, w - 12, 3);
      g.fillStyle = C.mgWoodDark; g.fillRect(x + 6, top, w - 14, bot - top);
      g.fillStyle = C.mgWood; g.fillRect(x + 6, top + 2, w - 14, (bot - top) * 0.35);
      g.strokeStyle = withAlpha(C.void, 0.25); g.lineWidth = 1; for (let sx = x + 14; sx < x + w - 14; sx += 11) { g.beginPath(); g.moveTo(sx, top + 3); g.lineTo(sx + 6, bot - 3); g.stroke(); }
      g.fillStyle = C.mgWood; ell(g, x + w - 8, cy, ry * 0.55, ry); g.fill();
      g.strokeStyle = C.mgWoodDark; for (const k of [0.7, 0.4]) { ell(g, x + w - 8, cy, ry * 0.55 * k, ry * k); g.stroke(); }
      g.fillStyle = C.mapFoliageLight; for (let i = 0; i < 4; i++) { circle(g, x + 16 + i * (w / 5), top + 1, 4); g.fill(); }
      return true;
    }
    case 'growlamp': { // 생장등: 화분 + 기둥 + 위 갓(빛은 바닥에 옅은 단색만)
      g.fillStyle = withAlpha(C.mapLamp, 0.08); ell(g, x + w / 2, y + h * 0.7, w * 0.45, h * 0.24); g.fill();
      const b = box3(g, x + 6, y + h * 0.48, w - 12, h * 0.48, ts * 0.24, C.mgSoilDark, C.mgPotDark, C, C.mgPot);
      for (let i = 0; i < 3; i++) { g.fillStyle = C.mgLeaf; ell(g, b.tx + 8 + i * ((b.tw - 16) / 2), b.ty + b.th / 2, 5, 3.2, i - 1); g.fill(); }
      g.fillStyle = C.mgMetalDark; g.fillRect(x + w - 10, y + 6, 3, h * 0.5);
      g.fillStyle = C.mapPropDark; g.fillRect(x + 6, y + 4, w - 14, 9);
      g.fillStyle = C.mapLamp; g.fillRect(x + 8, y + 10, w - 18, 3);
      return true;
    }
    case 'drone': { // 수분 드론(받침 위): 몸통 + 프로펠러 네 개
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, cy = y + h / 2 - 2;
      g.strokeStyle = C.mapPropDark; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx - 9, cy - 7); g.lineTo(cx + 9, cy + 7); g.moveTo(cx + 9, cy - 7); g.lineTo(cx - 9, cy + 7); g.stroke();
      for (const [ox, oy] of [[-9, -7], [9, -7], [-9, 7], [9, 7]]) { g.fillStyle = withAlpha(C.mgGlass, 0.45); ell(g, cx + ox, cy + oy, 6, 3); g.fill(); g.fillStyle = C.mapInk; circle(g, cx + ox, cy + oy, 1.4); g.fill(); }
      g.fillStyle = C.mgPetal3; ell(g, cx, cy, 6, 4.5); g.fill();
      g.fillStyle = C.mapInk; circle(g, cx, cy + 1, 1.8); g.fill();
      return true;
    }
    case 'cart': { // 손수레: 통 + 흙·모종 + 바퀴 + 손잡이
      const b = box3(g, x + 4, y + 4, w - 14, h - 8, ts * 0.3, C.mgSoil, C.mgMetalDark, C, C.mgMetal);
      for (let i = 0; i < 3; i++) { g.fillStyle = C.mgLeaf; circle(g, b.tx + 8 + i * 10, b.ty + b.th / 2, 3.4); g.fill(); }
      g.fillStyle = C.mapInk; ell(g, b.tx + 8, b.fy + b.fd, 4, 3); g.fill(); ell(g, b.tx + b.tw - 8, b.fy + b.fd, 4, 3); g.fill();
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 2; g.beginPath(); g.moveTo(b.tx + b.tw, b.ty + 4); g.lineTo(x + w - 2, y + 6); g.moveTo(b.tx + b.tw, b.fy); g.lineTo(x + w - 2, y + h - 8); g.stroke();
      return true;
    }

    /* ── 사막 ── */
    case 'hatch': case 'hatchOut': { // 에어록 해치(산소 장비실 동쪽 벽 · 바깥 선체 면): 두꺼운 철문 + 둥근 창 + 손잡이 바퀴 + 경고 띠
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.35, C.mgMetal, C.mgMetalDark, C, C.mapPropEdge);
      g.fillStyle = C.mapPropDark; g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, b.th - 6);
      g.fillStyle = C.mgMetal; g.fillRect(b.tx + 5, b.ty + 5, b.tw - 10, b.th - 10);
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.tx + 5, b.ty + b.th / 2); g.lineTo(b.tx + b.tw - 5, b.ty + b.th / 2); g.stroke(); // 문짝 이음
      const cx = b.tx + b.tw / 2;
      g.fillStyle = C.mapInk; circle(g, cx, b.ty + b.th * 0.25, Math.min(7, b.tw * 0.28)); g.fill();
      g.fillStyle = p.kind === 'hatch' ? C.mgWater : C.mapScreen; circle(g, cx - 1, b.ty + b.th * 0.25 - 1, Math.min(5, b.tw * 0.2)); g.fill(); // 창
      g.strokeStyle = C.mapInk; g.lineWidth = 2; circle(g, cx, b.ty + b.th * 0.68, Math.min(7, b.tw * 0.3)); g.stroke(); // 바퀴
      g.beginPath(); g.moveTo(cx - 7, b.ty + b.th * 0.68); g.lineTo(cx + 7, b.ty + b.th * 0.68); g.moveTo(cx, b.ty + b.th * 0.68 - 7); g.lineTo(cx, b.ty + b.th * 0.68 + 7); g.stroke();
      g.save(); g.beginPath(); g.rect(b.tx, b.fy, b.tw, b.fd); g.clip();
      g.fillStyle = C.mapHazard; for (let i = b.tx - 8; i < b.tx + b.tw; i += 8) { g.beginPath(); g.moveTo(i, b.fy + b.fd); g.lineTo(i + 4, b.fy + b.fd); g.lineTo(i + 8, b.fy); g.lineTo(i + 4, b.fy); g.fill(); }
      g.restore();
      g.fillStyle = C.mapLamp; g.fillRect(b.tx + b.tw / 2 - 3, b.ty - 1, 6, 3); // 위 표시등
      if (p.kind === 'hatchOut') { g.fillStyle = withAlpha(C.mgSandDark, 0.6); g.fillRect(b.tx - 2, b.fy + b.fd - 3, b.tw + 4, 4); } // 발치에 쌓인 모래
      return true;
    }
    case 'o2rack': { // 산소통 거치대: 낮은 틀 + 세워 둔 산소통(경고 띠·꼭지)
      const b = box3(g, x + 2, y + 4, w - 4, h - 6, ts * 0.25, C.mapPropDark, C.mapPropFront, C);
      const n = Math.max(2, Math.round(p.w * 1.7));
      for (let i = 0; i < n; i++) {
        const tx = b.tx + 4 + i * ((b.tw - 8) / n), tw = (b.tw - 8) / n - 3;
        g.fillStyle = C.mgMetal; g.fillRect(tx, y - ts * 0.35, tw, b.ty - y + ts * 0.35 + b.th);
        g.fillStyle = C.mapHazard; g.fillRect(tx, y - ts * 0.1, tw, 3);
        g.fillStyle = C.mgMetalDark; g.fillRect(tx + tw / 2 - 2, y - ts * 0.45, 4, 4);
        g.fillStyle = withAlpha(C.mapPaper, 0.35); g.fillRect(tx + 1, y - ts * 0.3, 2, b.th);
      }
      return true;
    }
    case 'bunk': { // 2층 침대: 틀 + 윗칸 매트리스 + 사다리 + 방 색 담요
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.55, C.mgMetal, C.mgMetalDark, C);
      g.fillStyle = C.mapPropTop; g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, b.th - 4);
      g.fillStyle = C.mapPaper; g.fillRect(b.tx + 5, b.ty + 4, b.tw - 10, 9);
      g.fillStyle = withAlpha(tint, 0.85); g.fillRect(b.tx + 3, b.ty + b.th * 0.45, b.tw - 6, b.th * 0.55 - 1);
      g.fillStyle = withAlpha(C.void, 0.3); g.fillRect(b.tx + 3, b.fy, b.tw - 6, b.fd); // 아래 칸 그늘
      g.fillStyle = withAlpha(tint, 0.55); g.fillRect(b.tx + 5, b.fy + b.fd * 0.45, b.tw - 10, b.fd * 0.45); // 아래 칸 담요
      g.fillStyle = C.mgMetal; g.fillRect(b.tx + b.tw - 7, b.fy, 2, b.fd); g.fillRect(b.tx + b.tw - 3, b.fy, 2, b.fd);
      for (let i = 1; i < 4; i++) g.fillRect(b.tx + b.tw - 7, b.fy + (b.fd * i) / 4, 6, 1.5);
      return true;
    }
    case 'watertank': { // 물탱크: 큰 원통 + 띠 + 수위계 + 꼭지
      drawSolidBase(g, p, ts, C);
      const rx = w / 2 - 5, cx = x + w / 2, top = y + rx * 0.42 + 4, bottom = y + h - rx * 0.42 - ts * 0.16;
      cylinder(g, cx, top, bottom, rx, C.mgMetal, C.mgMetal, C);
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 2;
      for (const f of [0.33, 0.66]) { const by = top + (bottom - top) * f; g.beginPath(); g.ellipse(cx, by, rx, rx * 0.42, 0, 0, Math.PI); g.stroke(); }
      g.fillStyle = C.mapInk; g.fillRect(cx - rx * 0.6, top + 8, 5, bottom - top - 8);
      g.fillStyle = C.mgWater; g.fillRect(cx - rx * 0.6 + 1, top + 8 + (bottom - top - 8) * 0.4, 3, (bottom - top - 8) * 0.6);
      g.fillStyle = C.mapPropDark; ell(g, cx, top, rx * 0.3, rx * 0.12); g.fill();
      g.fillStyle = C.mgWater; g.fillRect(cx + rx * 0.4, bottom - 4, 6, 3);
      return true;
    }
    case 'generator': { // 발전기: 몸체 + 방열판 + 배기통 + 경고 줄
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.6, C.mapCrate, C.mapPropFront, C, C.mapCrateEdge);
      g.fillStyle = C.mapPropDark; for (let i = 0; i < 6; i++) g.fillRect(b.tx + 6, b.ty + 6 + i * ((b.th - 14) / 6), b.tw * 0.55, 2.5);
      const ex = b.tx + b.tw - 14, ey = b.ty + 8;
      cylinder(g, ex, ey - 4, ey + 8, 6, C.mgMetalDark, C.mapInk, C);
      g.fillStyle = C.mapInk; g.fillRect(b.tx + 6, b.fy + 5, b.tw * 0.5, b.fd - 12);
      g.fillStyle = C.ok; g.fillRect(b.tx + b.tw - 16, b.fy + 6, 4, 3); g.fillStyle = C.mapCross; g.fillRect(b.tx + b.tw - 10, b.fy + 6, 4, 3);
      g.save(); g.beginPath(); g.rect(b.tx + 2, b.fy + b.fd - 7, b.tw - 4, 4); g.clip();
      g.fillStyle = C.mapHazard; for (let i = b.tx - 8; i < b.tx + b.tw; i += 8) { g.beginPath(); g.moveTo(i, b.fy + b.fd - 3); g.lineTo(i + 4, b.fy + b.fd - 3); g.lineTo(i + 8, b.fy + b.fd - 7); g.lineTo(i + 4, b.fy + b.fd - 7); g.fill(); }
      g.restore();
      return true;
    }
    case 'radio': { // 무전기 책상: 몸체 + 다이얼 + 눈금 창 + 안테나
      const b = box3(g, x + 2, y + 4, w - 4, h - 6, ts * 0.32, C.mapPropDark, C.mapPropFront, C);
      g.fillStyle = C.mgScope; g.fillRect(b.tx + 5, b.ty + 3, b.tw * 0.5, b.th - 5);
      g.strokeStyle = C.mgScopeLine; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 8; i++) g[i ? 'lineTo' : 'moveTo'](b.tx + 6 + i * (b.tw * 0.48 / 8), b.ty + b.th / 2 + Math.sin(i * 1.7) * 2); g.stroke();
      for (let i = 0; i < 2; i++) { g.fillStyle = C.mgMetal; circle(g, b.tx + b.tw * 0.68 + i * 11, b.ty + b.th / 2, 4); g.fill(); g.fillStyle = C.mapInk; g.fillRect(b.tx + b.tw * 0.68 + i * 11 - 0.7, b.ty + b.th / 2 - 4, 1.4, 4); }
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.tx + b.tw - 4, b.ty + 2); g.lineTo(b.tx + b.tw - 1, y + 1); g.stroke();
      return true;
    }
    case 'rover': { // 탐사차: 주황 차체 + 바퀴 여섯 + 유리 조종석 + 윗면 태양판 + 안테나
      const ww = ts * 0.55;
      for (const fx of [0.18, 0.5, 0.82]) for (const side of [0, 1]) {
        const wx = x + w * fx, wy = side ? y + h - ww * 0.55 : y + ww * 0.7;
        g.fillStyle = C.mapInk; ell(g, wx, wy, ww * 0.62, ww * 0.42); g.fill();
        g.fillStyle = C.mgMetalDark; ell(g, wx, wy, ww * 0.28, ww * 0.2); g.fill();
      }
      const b = box3(g, x + ts * 0.45, y + ts * 0.6, w - ts * 0.9, h - ts * 1.25, ts * 0.55, C.mapCrate, C.mapPropFront, C, C.mapCrateEdge);
      g.fillStyle = C.mgPanel; g.fillRect(b.tx + 6, b.ty + 5, b.tw * 0.55, b.th - 10);
      g.strokeStyle = C.mgPanelLine; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(b.tx + 6 + (b.tw * 0.55 * i) / 4, b.ty + 5); g.lineTo(b.tx + 6 + (b.tw * 0.55 * i) / 4, b.ty + b.th - 5); g.stroke(); }
      g.fillStyle = withAlpha(C.mgGlass, 0.7); ell(g, b.tx + b.tw * 0.82, b.ty + b.th / 2, b.tw * 0.12, b.th * 0.36); g.fill();
      g.strokeStyle = C.mapInk; g.lineWidth = 1.5; ell(g, b.tx + b.tw * 0.82, b.ty + b.th / 2, b.tw * 0.12, b.th * 0.36); g.stroke();
      g.fillStyle = C.mapInk; for (let i = 0; i < 3; i++) g.fillRect(b.tx + 8 + i * 10, b.fy + b.fd * 0.4, 6, 3);
      g.fillStyle = C.mapLamp; g.fillRect(b.tx + b.tw - 10, b.fy + b.fd * 0.35, 6, 4);
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.tx + b.tw * 0.66, b.ty + 4); g.lineTo(b.tx + b.tw * 0.66 + 4, b.ty - 10); g.stroke();
      g.fillStyle = C.mapCross; circle(g, b.tx + b.tw * 0.66 + 4, b.ty - 10, 2); g.fill();
      return true;
    }
    case 'well': { // 우물(시추 우물): 돌 테두리 원통 + 어두운 물 + 나무 도르래 기둥
      const cx = x + w / 2, rx = w * 0.4, top = y + h * 0.42, bottom = y + h * 0.72;
      cylinder(g, cx, top, bottom, rx, C.mapPathStone, C.mapPathStone, C);
      g.fillStyle = C.mgWaterDeep; ell(g, cx, top, rx * 0.72, rx * 0.3); g.fill();
      g.strokeStyle = withAlpha(C.void, 0.25); g.lineWidth = 1; for (let i = 0; i < 6; i++) { const sx = cx - rx + (i + 0.5) * (rx * 2 / 6); g.beginPath(); g.moveTo(sx, top + 4); g.lineTo(sx, bottom); g.stroke(); }
      g.fillStyle = C.mgWoodDark; g.fillRect(cx - rx - 2, y + 6, 4, top - y - 2); g.fillRect(cx + rx - 2, y + 6, 4, top - y - 2);
      g.fillStyle = C.mgWood; g.fillRect(cx - rx - 3, y + 6, rx * 2 + 6, 4);
      g.strokeStyle = C.mgSandLight; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, y + 10); g.lineTo(cx, top - 6); g.stroke();
      g.fillStyle = C.mgMetalDark; g.fillRect(cx - 4, top - 8, 8, 6);
      return true;
    }
    case 'pumpjack': { // 펌프잭: 받침 + A자 기둥 + 말머리 빔
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2;
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 10, y + h - 8); g.lineTo(cx, y + h * 0.35); g.lineTo(cx + 10, y + h - 8); g.stroke();
      g.strokeStyle = C.mapHazard; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 6, y + h * 0.42); g.lineTo(x + w - 10, y + h * 0.28); g.stroke();
      g.fillStyle = C.mapHazard; g.beginPath(); g.arc(x + w - 9, y + h * 0.36, 8, -Math.PI / 2, Math.PI / 2); g.fill();
      g.strokeStyle = C.mapInk; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + w - 9, y + h * 0.36 + 8); g.lineTo(x + w - 9, y + h - 8); g.stroke();
      g.fillStyle = C.mapInk; circle(g, cx, y + h * 0.35, 3); g.fill();
      g.fillStyle = C.mgMetalDark; g.fillRect(x + 5, y + h * 0.42, 9, 9);
      return true;
    }
    case 'solarpanel': { // 태양광 패널: 기울어진 판(셀 격자) + 다리 + 아래 그늘
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(x + 6, y + h * 0.55, w - 12, h * 0.4);
      g.fillStyle = C.mgMetalDark; g.fillRect(x + w * 0.25, y + h * 0.6, 3, h * 0.36); g.fillRect(x + w * 0.75, y + h * 0.6, 3, h * 0.36);
      const px0 = x + 3, py0 = y + 3, pw = w - 6, ph = h * 0.62;
      g.fillStyle = C.mgMetal; g.fillRect(px0, py0, pw, ph);
      g.fillStyle = C.mgPanel; g.fillRect(px0 + 2, py0 + 2, pw - 4, ph - 4);
      g.strokeStyle = C.mgPanelLine; g.lineWidth = 1;
      const nc = p.w * 3, nr = 3;
      g.beginPath(); for (let i = 1; i < nc; i++) { g.moveTo(px0 + 2 + ((pw - 4) * i) / nc, py0 + 2); g.lineTo(px0 + 2 + ((pw - 4) * i) / nc, py0 + ph - 2); } for (let i = 1; i < nr; i++) { g.moveTo(px0 + 2, py0 + 2 + ((ph - 4) * i) / nr); g.lineTo(px0 + pw - 2, py0 + 2 + ((ph - 4) * i) / nr); } g.stroke();
      g.fillStyle = withAlpha(C.mapPaper, 0.16); g.beginPath(); g.moveTo(px0 + pw * 0.2, py0 + 2); g.lineTo(px0 + pw * 0.32, py0 + 2); g.lineTo(px0 + pw * 0.22, py0 + ph - 2); g.lineTo(px0 + pw * 0.1, py0 + ph - 2); g.closePath(); g.fill();
      g.fillStyle = C.mgMetalDark; g.fillRect(px0, py0 + ph - 3, pw, 3); // 앞 모서리 두께
      g.fillStyle = withAlpha(C.mgSand, 0.5); g.fillRect(px0 + 4, py0 + ph - 6, pw * 0.3, 2); // 쌓인 모래
      return true;
    }
    case 'radar': { // 기상 레이더: 둥근 받침 + 기울어진 접시 + 급전 뿔
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, cy = y + h * 0.44;
      cylinder(g, cx, y + h * 0.62, y + h * 0.8, w * 0.14, C.mgMetalDark, C.mgMetal, C);
      g.fillStyle = withAlpha(C.void, 0.3); ell(g, cx + 4, cy + 6, w * 0.38, h * 0.3, -0.4); g.fill();
      g.fillStyle = C.mapPaper; ell(g, cx, cy, w * 0.38, h * 0.3, -0.4); g.fill();
      g.fillStyle = withAlpha(C.void, 0.14); ell(g, cx + 4, cy + 3, w * 0.28, h * 0.2, -0.4); g.fill();
      g.strokeStyle = C.mapPropDark; g.lineWidth = 1.5; ell(g, cx, cy, w * 0.38, h * 0.3, -0.4); g.stroke();
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 2; g.beginPath(); for (const a of [0, 2.1, 4.2]) { g.moveTo(cx + Math.cos(a) * w * 0.3, cy + Math.sin(a) * h * 0.22); g.lineTo(cx - 6, cy - 10); } g.stroke();
      g.fillStyle = C.mapCross; circle(g, cx - 6, cy - 10, 3); g.fill();
      return true;
    }
    case 'wreck': { // 추락선 잔해: 찢긴 선체 + 드러난 갈비 + 그을음 + 모래 둔덕
      g.fillStyle = withAlpha(C.void, 0.25); ell(g, x + w / 2 + 3, y + h * 0.75, w * 0.48, h * 0.22); g.fill();
      const hull = [[0.04, 0.6], [0.14, 0.25], [0.42, 0.1], [0.7, 0.14], [0.8, 0.05], [0.86, 0.3], [0.97, 0.42], [0.9, 0.78], [0.6, 0.92], [0.3, 0.88], [0.1, 0.82]];
      g.fillStyle = C.mgMetalDark; g.beginPath(); hull.forEach(([fx, fy], i) => g[i ? 'lineTo' : 'moveTo'](x + fx * w, y + fy * h)); g.closePath(); g.fill();
      g.fillStyle = C.mgMetal; g.beginPath(); [[0.14, 0.25], [0.42, 0.1], [0.7, 0.14], [0.66, 0.42], [0.36, 0.46], [0.16, 0.5]].forEach(([fx, fy], i) => g[i ? 'lineTo' : 'moveTo'](x + fx * w, y + fy * h)); g.closePath(); g.fill();
      g.fillStyle = C.mapInk; g.beginPath(); [[0.66, 0.42], [0.86, 0.3], [0.97, 0.42], [0.9, 0.7], [0.7, 0.66]].forEach(([fx, fy], i) => g[i ? 'lineTo' : 'moveTo'](x + fx * w, y + fy * h)); g.closePath(); g.fill(); // 찢어진 구멍
      g.strokeStyle = C.mgMetal; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const fx = 0.72 + i * 0.05; g.beginPath(); g.moveTo(x + fx * w, y + 0.4 * h); g.quadraticCurveTo(x + (fx + 0.04) * w, y + 0.55 * h, x + fx * w, y + 0.68 * h); g.stroke(); }
      g.fillStyle = withAlpha(C.mapInk, 0.55); ell(g, x + w * 0.5, y + h * 0.3, w * 0.12, h * 0.08); g.fill(); // 그을음
      g.strokeStyle = withAlpha(C.void, 0.3); g.lineWidth = 1.2; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(x + (0.14 + i * 0.11) * w, y + 0.2 * h); g.lineTo(x + (0.1 + i * 0.11) * w, y + 0.85 * h); g.stroke(); }
      g.fillStyle = C.mapCrate; g.fillRect(x + w * 0.22, y + h * 0.58, w * 0.18, 4); // 남은 줄무늬 도장
      g.fillStyle = C.mapSandA; g.beginPath(); g.moveTo(x + w * 0.02, y + h * 0.95); g.quadraticCurveTo(x + w * 0.3, y + h * 0.7, x + w * 0.62, y + h * 0.96); g.closePath(); g.fill();
      return true;
    }
    case 'wing': { // 부러진 날개: 비스듬한 판 + 띠 + 모래에 묻힌 끝
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(x + 8, y + h - 8, w - 16, 4);
      g.fillStyle = C.mgMetal; g.beginPath(); g.moveTo(x + 4, y + h * 0.7); g.lineTo(x + w * 0.3, y + 4); g.lineTo(x + w - 6, y + h * 0.3); g.lineTo(x + w - 10, y + h - 6); g.closePath(); g.fill();
      g.fillStyle = C.mgMetalDark; g.beginPath(); g.moveTo(x + w - 6, y + h * 0.3); g.lineTo(x + w - 10, y + h - 6); g.lineTo(x + w - 16, y + h - 6); g.lineTo(x + w - 12, y + h * 0.32); g.closePath(); g.fill();
      g.strokeStyle = C.mapCrate; g.lineWidth = 4; g.beginPath(); g.moveTo(x + w * 0.35, y + 10); g.lineTo(x + w * 0.3, y + h - 8); g.stroke();
      g.strokeStyle = withAlpha(C.void, 0.25); g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + w * (0.3 + i * 0.15), y + 6 + i * 4); g.lineTo(x + w * (0.25 + i * 0.15), y + h - 6); g.stroke(); }
      g.fillStyle = C.mapSandA; g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x + w * 0.15, y + h * 0.55, x + w * 0.4, y + h); g.closePath(); g.fill();
      return true;
    }
    case 'ruin': { // 옛 유적 돌: 깨진 돌기둥 블록 + 새겨진 무늬
      const b = box3(g, x + 3, y + 3, w - 6, h - 6, h * 0.5, C.mgRock, C.mgRockDark, C, C.mapRockFaceHi);
      g.strokeStyle = C.mapSandRipple; g.lineWidth = 1.5;
      g.beginPath(); g.arc(b.tx + b.tw / 2, b.fy + b.fd / 2, Math.min(6, b.fd * 0.3), 0, TAU); g.moveTo(b.tx + 6, b.fy + 4); g.lineTo(b.tx + 6, b.fy + b.fd - 4); g.moveTo(b.tx + b.tw - 6, b.fy + 4); g.lineTo(b.tx + b.tw - 6, b.fy + b.fd - 4); g.stroke();
      g.fillStyle = C.mapVoid; g.beginPath(); g.moveTo(b.tx + b.tw - 10, b.ty); g.lineTo(b.tx + b.tw, b.ty); g.lineTo(b.tx + b.tw, b.ty + 8); g.closePath(); g.fill(); // 깨진 모서리
      g.fillStyle = C.mapSandA; ell(g, b.tx + b.tw * 0.3, b.ty + b.th * 0.6, b.tw * 0.25, b.th * 0.2); g.fill();
      return true;
    }
    case 'tent': { // 텐트: 두 경사면 + 능선 + 열린 입구 + 줄
      const ridgeY = y + h * 0.42;
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(x + 6, y + h - 4, w - 12, 3);
      g.fillStyle = withAlpha(tint, 1); g.beginPath(); g.moveTo(x + 4, ridgeY); g.lineTo(x + w - 4, ridgeY); g.lineTo(x + w - 8, y + 4); g.lineTo(x + 8, y + 4); g.closePath(); g.fill();
      g.fillStyle = withAlpha(C.void, 0.2); g.fillRect(x + 8, y + 4, w - 16, ridgeY - y - 4);
      g.fillStyle = withAlpha(tint, 1); g.beginPath(); g.moveTo(x + 4, ridgeY); g.lineTo(x + w - 4, ridgeY); g.lineTo(x + w - 2, y + h - 4); g.lineTo(x + 2, y + h - 4); g.closePath(); g.fill();
      g.fillStyle = C.mapInk; g.beginPath(); g.moveTo(x + w / 2, ridgeY + 2); g.lineTo(x + w / 2 + 10, y + h - 4); g.lineTo(x + w / 2 - 10, y + h - 4); g.closePath(); g.fill();
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, ridgeY); g.lineTo(x + w - 4, ridgeY); g.stroke();
      g.strokeStyle = C.mgSandLight; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 4, ridgeY); g.lineTo(x, y + h - 2); g.moveTo(x + w - 4, ridgeY); g.lineTo(x + w, y + h - 2); g.stroke();
      return true;
    }
    case 'orepile': { // 광석 더미: 겹친 돌덩이 + 반짝 점
      g.fillStyle = withAlpha(C.void, 0.24); ell(g, x + w / 2 + 2, y + h * 0.82, w * 0.46, h * 0.16); g.fill();
      for (let i = 0; i < 14; i++) {
        const k = hash(seed + i, 13), t = i / 14, rx = 5 + (k % 6);
        const ox = x + w * 0.15 + (k % Math.round(w * 0.7)), oy = y + h * (0.28 + t * 0.52) + ((k >> 6) % 6);
        g.fillStyle = [C.mgOre, C.mgRock, C.mgMetalDark][k % 3]; g.beginPath(); g.moveTo(ox - rx, oy + 3); g.lineTo(ox - rx * 0.5, oy - rx * 0.7); g.lineTo(ox + rx * 0.6, oy - rx * 0.6); g.lineTo(ox + rx, oy + 3); g.closePath(); g.fill();
        if (k % 4 === 0) { g.fillStyle = C.mapPaper; g.fillRect(ox - 1, oy - rx * 0.3, 1.5, 1.5); }
      }
      return true;
    }
    case 'minecart': { // 광차: 레일 + 바퀴 + 통 + 광석
      g.fillStyle = C.mgWoodDark; for (let sx = x + 2; sx < x + w; sx += 8) g.fillRect(sx, y + h * 0.3, 4, h * 0.6);
      g.fillStyle = C.mgMetalDark; g.fillRect(x, y + h * 0.38, w, 2); g.fillRect(x, y + h * 0.78, w, 2);
      const b = box3(g, x + 8, y + 4, w - 16, h - 10, ts * 0.3, C.mapInk, C.mgMetalDark, C, C.mgMetal);
      for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? C.mgOre : C.mgRock; circle(g, b.tx + 6 + i * ((b.tw - 12) / 4), b.ty + b.th / 2, 3.4); g.fill(); }
      g.fillStyle = C.mapInk; circle(g, b.tx + 6, b.fy + b.fd, 3); g.fill(); circle(g, b.tx + b.tw - 6, b.fy + b.fd, 3); g.fill();
      return true;
    }
    case 'drill': { // 굴착기: 받침 + 격자 탑 + 드릴 날
      const b = box3(g, x + 3, y + h * 0.45, w - 6, h * 0.52, ts * 0.32, C.mapCrate, C.mapPropFront, C, C.mapCrateEdge);
      const cx = x + w / 2;
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 9, b.ty + 4); g.lineTo(cx - 3, y + 3); g.lineTo(cx + 3, y + 3); g.lineTo(cx + 9, b.ty + 4);
      for (let i = 0; i < 4; i++) { const yy = y + 3 + ((b.ty - y) * i) / 4, yy2 = y + 3 + ((b.ty - y) * (i + 1)) / 4; g.moveTo(cx - 3 - i * 1.5, yy); g.lineTo(cx + 4.5 + i * 1.5, yy2); }
      g.stroke();
      g.fillStyle = C.mgMetal; g.beginPath(); g.moveTo(cx - 4, b.ty + b.th * 0.5); g.lineTo(cx + 4, b.ty + b.th * 0.5); g.lineTo(cx, b.fy + b.fd - 2); g.closePath(); g.fill();
      g.strokeStyle = C.mapInk; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 3 + i, b.ty + b.th * 0.5 + 4 + i * 4); g.lineTo(cx + 3 - i, b.ty + b.th * 0.5 + 7 + i * 4); g.stroke(); }
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 미션 지점 그림 (온실·사막 미니게임 12종) ─────────
 * mapRender.drawStation이 몸체 상자를 그린 뒤 안쪽(윗면) 영역 ix,iy,iw,ih에 무엇인지 보이는 그림 */
export function drawLookStation(g, st, ix, iy, iw, ih, status, time, C, dim) {
  if (canyonStation(g, st, ix, iy, iw, ih, status, time, C)) return true;
  if (templeStation(g, st, ix, iy, iw, ih, status, time, C)) return true;
  const cx = ix + iw / 2, cy = iy + ih / 2;
  const a = dim ? 0.6 : 1;
  switch (st.type) {
    case 'water': { // 화분 + 새싹 + 물방울
      g.fillStyle = C.mgPot; g.beginPath(); g.moveTo(cx - iw * 0.3, cy); g.lineTo(cx + iw * 0.3, cy); g.lineTo(cx + iw * 0.22, iy + ih); g.lineTo(cx - iw * 0.22, iy + ih); g.closePath(); g.fill();
      g.strokeStyle = C.mgStem; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, iy + 3); g.stroke();
      g.fillStyle = C.mgLeaf; ell(g, cx - 4, iy + 5, 4, 2, -0.5); g.fill(); ell(g, cx + 4, iy + 4, 4, 2, 0.5); g.fill();
      g.fillStyle = C.mgWater; circle(g, ix + iw - 4, iy + 4, 2.2); g.fill();
      return true;
    }
    case 'prune': { // 잎 무더기(시든 잎 하나) + 가위
      g.fillStyle = C.mgLeaf; circle(g, cx - 4, cy - 2, ih * 0.3); g.fill(); circle(g, cx + 4, cy, ih * 0.28); g.fill();
      g.fillStyle = C.mgLeafDry; ell(g, cx + 6, iy + 4, 4, 2.4, 0.4); g.fill();
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ix + 2, iy + ih - 2); g.lineTo(cx, cy + 2); g.moveTo(ix + 2, cy + 2); g.lineTo(cx, iy + ih - 2); g.stroke();
      return true;
    }
    case 'bloom': { // 꽃봉오리 셋(색 다름, 내 단계일 땐 하나씩 번갈아 피어 보임 — 초당 3회 미만)
      const cols = [C.mgPetal1, C.mgPetal2, C.mgPetal3];
      const lit = status === 'active' ? Math.floor(time * 1.2) % 3 : -1;
      for (let i = 0; i < 3; i++) {
        const fx = ix + iw * (0.18 + i * 0.32), fy = cy + (i % 2 ? -2 : 2);
        g.strokeStyle = C.mgStem; g.lineWidth = 1.4; g.beginPath(); g.moveTo(fx, iy + ih); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = cols[i]; g.globalAlpha = a * (lit === i ? 1 : 0.7);
        circle(g, fx, fy, lit === i ? 4.2 : 3); g.fill(); g.globalAlpha = a;
      }
      return true;
    }
    case 'seeds': { // 서랍 셋 + 씨앗
      const cols = [C.mgSeed1, C.mgSeed2, C.mgSeed3];
      for (let i = 0; i < 3; i++) { const dy = iy + i * (ih / 3); g.fillStyle = C.mgWood; g.fillRect(ix + iw * 0.4, dy + 1, iw * 0.6, ih / 3 - 2); g.fillStyle = cols[i]; ell(g, ix + iw * 0.18, dy + ih / 6, 2.6, 1.8, i); g.fill(); g.fillStyle = C.mapInk; g.fillRect(ix + iw * 0.66, dy + ih / 6 - 0.7, 4, 1.4); }
      return true;
    }
    case 'nutrient': { // 플라스크 셋(양액 색)
      const cols = [C.mgNut1, C.mgNut2, C.mgNut3];
      for (let i = 0; i < 3; i++) { const fx = ix + iw * (0.18 + i * 0.32); g.fillStyle = withAlpha(C.mgGlass, 0.6); g.fillRect(fx - 3, iy + 1, 6, ih - 2); g.fillStyle = cols[i]; g.fillRect(fx - 3, iy + ih * (0.35 + i * 0.12), 6, ih * (0.65 - i * 0.12) - 1); }
      return true;
    }
    case 'pipes': { // 배관 조각 격자(ㄱ·ㅡ 모양)
      g.strokeStyle = C.mgWater; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ix + 2, cy); g.lineTo(cx - 3, cy); g.lineTo(cx - 3, iy + 2); g.moveTo(cx + 3, iy + ih - 2); g.lineTo(cx + 3, cy + 2); g.lineTo(ix + iw - 2, cy + 2); g.stroke();
      g.lineCap = 'butt'; g.strokeStyle = C.mgMetal; g.lineWidth = 1; g.strokeRect(ix, iy, iw, ih); g.beginPath(); g.moveTo(cx, iy); g.lineTo(cx, iy + ih); g.moveTo(ix, cy); g.lineTo(ix + iw, cy); g.stroke();
      return true;
    }
    case 'solar': { // 작은 패널 + 해
      g.fillStyle = C.mgPanel; g.fillRect(ix + 1, cy - 2, iw * 0.7, ih * 0.55);
      g.strokeStyle = C.mgPanelLine; g.lineWidth = 1; g.beginPath(); g.moveTo(ix + 1 + iw * 0.35, cy - 2); g.lineTo(ix + 1 + iw * 0.35, cy - 2 + ih * 0.55); g.stroke();
      g.fillStyle = C.mgSun; circle(g, ix + iw - 5, iy + 5, 3.6); g.fill();
      return true;
    }
    case 'signal': { // 오실로스코프 화면 + 파형
      g.fillStyle = C.mgScope; g.fillRect(ix, iy, iw, ih);
      g.strokeStyle = C.mgScopeLine; g.lineWidth = 1.4; g.beginPath();
      const ph = status === 'active' ? time * 2 : 0;
      for (let i = 0; i <= 12; i++) { const sx = ix + 1 + (i * (iw - 2)) / 12, sy = cy + Math.sin(i * 0.9 + ph) * ih * 0.3; g[i ? 'lineTo' : 'moveTo'](sx, sy); }
      g.stroke();
      return true;
    }
    case 'rover': { // 지형 격자 + 경로 + 깃발
      g.fillStyle = C.mgSand; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = C.mgRockDark; g.fillRect(cx - 2, iy + 2, 4, ih * 0.5);
      g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(ix + 3, iy + ih - 3); g.lineTo(ix + 3, iy + ih * 0.7); g.lineTo(ix + iw - 5, iy + ih * 0.7); g.lineTo(ix + iw - 5, iy + 5); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.mapCross; g.beginPath(); g.moveTo(ix + iw - 5, iy + 1); g.lineTo(ix + iw, iy + 3); g.lineTo(ix + iw - 5, iy + 5); g.fill();
      return true;
    }
    case 'balance': { // 저울: 기둥 + 가로대 + 접시 두 개 + 광석
      g.fillStyle = C.mgMetal; g.fillRect(cx - 1, iy + 3, 2, ih - 3); g.fillRect(cx - 5, iy + ih - 2, 10, 2);
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ix + 2, iy + 5); g.lineTo(ix + iw - 2, iy + 3); g.stroke();
      for (const [px, py] of [[ix + 4, iy + 9], [ix + iw - 4, iy + 7]]) { g.fillStyle = C.mgMetalDark; ell(g, px, py, 5, 2); g.fill(); }
      g.fillStyle = C.mgOre; circle(g, ix + 4, iy + 7, 2.2); g.fill();
      return true;
    }
    case 'fuses': { // 퓨즈 줄(하나는 끊김)
      const n = 4;
      for (let i = 0; i < n; i++) {
        const fx = ix + (iw / n) * (i + 0.5);
        g.fillStyle = C.mgMetalDark; g.fillRect(fx - 3, iy + 1, 6, ih - 2);
        g.fillStyle = i === 2 ? C.mgFuseBlown : C.mgFuse; g.fillRect(fx - 2, iy + 3, 4, ih - 6);
        g.fillStyle = C.mgMetal; g.fillRect(fx - 2.5, iy + 2, 5, 2); g.fillRect(fx - 2.5, iy + ih - 4, 5, 2);
      }
      return true;
    }
    case 'crank': { // 톱니바퀴 + 손잡이
      const r = Math.min(iw, ih) * 0.36;
      const rot = status === 'active' ? time * 1.5 : 0.4;
      g.fillStyle = C.mgMetal; for (let i = 0; i < 8; i++) { const t = rot + (i / 8) * TAU; g.fillRect(cx + Math.cos(t) * r - 1.5, cy + Math.sin(t) * r - 1.5, 3, 3); }
      g.fillStyle = C.mgMetalDark; circle(g, cx, cy, r * 0.85); g.fill();
      g.strokeStyle = C.mapHazard; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(rot) * r * 1.1, cy + Math.sin(rot) * r * 1.1); g.stroke();
      g.fillStyle = C.mapHazard; circle(g, cx + Math.cos(rot) * r * 1.1, cy + Math.sin(rot) * r * 1.1, 2.2); g.fill();
      return true;
    }
    default:
      return false;
  }
}
