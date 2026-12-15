// 협곡 기지(파워팔레즈, look 'canyon') 그림 — 표시 전용, 청크 캐시에 함께 그린다. mapLooks.js가 맵이 canyon일 때 여기로 넘긴다.
//  - 바깥(void) = 협곡 위 고원 바위(보랏빛 바위판·금·작은 수정 무리·청록 외계 덤불)
//  - 협곡(CHASM '5') = 3/4 시점 낭떠러지: 위 칸이 땅이면 지층 절벽 면 → 아래로 갈수록 어둠 + 옅은 안개 줄, 바닥 가장자리엔 난간
//  - 터널 복도 = 거친 바위 바닥 + 양옆 작업등
//  - 바닥 mesa(메사 바위판)·metalpad(착륙 철판)·basalt(현무암 기둥 머리), 벽 수정, 바닥 수정 조각, 고유 소품 13종, 미션 지점 6종
// 3/4 시점 규칙(발자국 안: 위 = 윗면, 아래 = 정면)과 색 규칙(토큰만)은 mapRender.js와 같다.
import { TILE_CODE } from '/shared/constants.js';
import { withAlpha } from './palette.js';

const TAU = Math.PI * 2;
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); };
const codeOf = (map, x, y) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? TILE_CODE.VOID : map.tileCodes[y * map.width + x]);
const isFloorCode = (c) => c === TILE_CODE.ROOM || c === TILE_CODE.HALL || c === TILE_CODE.PROP;

/** 작은 수정 결정(위로 뾰족한 육각 기둥 — 왼쪽 밝은 면 · 오른쪽 어두운 면). 빛 번짐 없음 */
export function crystal(g, x, y, w, h, C, lean = 0) {
  const tip = x + w / 2 + lean;
  g.fillStyle = C.mgCrystalDark;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h * 0.72); g.lineTo(tip, y - h); g.lineTo(x + w, y - h * 0.72); g.lineTo(x + w, y); g.closePath(); g.fill();
  g.fillStyle = C.mgCrystal;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h * 0.72); g.lineTo(tip, y - h); g.lineTo(x + w * 0.5 + lean * 0.5, y); g.closePath(); g.fill();
  g.fillStyle = withAlpha(C.mgCrystalHi, 0.8); g.fillRect(x + w * 0.18, y - h * 0.62, Math.max(1, w * 0.12), h * 0.45);
}

/* ───────── 바깥: 고원 바위 ───────── */

export function canyonVoid(g, map, x, y, px, py, ts, C) {
  const h = hash(x, y);
  g.fillStyle = C.mapVoid; g.fillRect(px, py, ts + 1, ts + 1);
  if (h % 3 === 0) { g.fillStyle = C.mapVoidB; ell(g, px + 11 + (h % 10), py + 10 + ((h >> 6) % 12), ts * 0.3, ts * 0.2, (h % 5) * 0.3); g.fill(); } // 바위판 얼룩(칸 안에서만)
  // 바위 금: 이웃 칸과 비슷한 방향으로
  if (h % 4 === 1) {
    g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(px + (h % 10), py + 3 + ((h >> 4) % 8)); g.lineTo(px + ts * 0.55, py + ts * 0.5); g.lineTo(px + ts - ((h >> 7) % 8), py + ts - 4); g.stroke();
  }
  if (h % 9 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + ((h >> 3) % ts), py + ((h >> 9) % ts), 1.2); g.fill(); }
  if (h % 37 === 3) { // 작은 수정 무리
    const bx = px + 6 + (h % 14), by = py + ts - 6;
    g.fillStyle = withAlpha(C.void, 0.25); ell(g, bx + 6, by + 1, 9, 3); g.fill();
    crystal(g, bx, by, 5, 12, C, -1); crystal(g, bx + 5, by, 6, 17, C, 1); crystal(g, bx + 11, by, 4, 9, C, 1);
  } else if (h % 29 === 5) { // 청록 외계 덤불: 둥근 잎 뭉치 + 가는 촉수 줄기
    const bx = px + ts / 2, by = py + ts * 0.7;
    g.strokeStyle = C.mapAlienPlantDark; g.lineWidth = 1.6;
    g.beginPath(); for (let i = -2; i <= 2; i++) { g.moveTo(bx, by); g.quadraticCurveTo(bx + i * 3, by - 6, bx + i * 5, by - 10 - (i % 2 ? 2 : 0)); } g.stroke();
    g.fillStyle = C.mapAlienPlant; for (let i = -2; i <= 2; i++) { circle(g, bx + i * 5, by - 10 - (i % 2 ? 2 : 0), 1.8); g.fill(); }
    g.fillStyle = C.mapAlienPlantDark; ell(g, bx, by, 6, 2.5); g.fill();
  } else if (h % 23 === 7) { // 둥근 돌
    g.fillStyle = withAlpha(C.void, 0.25); ell(g, px + 17, py + 18, 6, 2.6); g.fill();
    g.fillStyle = C.mapRockFace; ell(g, px + 16, py + 15, 6, 4.5); g.fill();
    g.fillStyle = C.mapRockFaceHi; ell(g, px + 14.5, py + 13, 3.2, 2); g.fill();
  }
  // 바로 아래가 협곡이면 바위 끝(밝은 입술)
  if (codeOf(map, x, y + 1) === TILE_CODE.CHASM) { g.fillStyle = C.mapRockFaceHi; g.fillRect(px, py + ts - 3, ts + 1, 3); }
  return true;
}

/* ───────── 협곡(낭떠러지) ───────── */

export function canyonChasm(g, map, x, y, px, py, ts, C) {
  const isCh = (cx, cy) => codeOf(map, cx, cy) === TILE_CODE.CHASM;
  // 위로 몇 칸째 협곡인가(절벽 면은 땅 바로 아래 칸 1.3칸 높이)
  let depth = 0; while (depth < 4 && isCh(x, y - depth - 1)) depth++;
  const top = py - depth * ts; // 절벽 꼭대기(땅 끝) y
  const faceH = ts * 1.3;
  // 바탕: 위는 덜 어둡고 깊은 곳은 짙게
  g.fillStyle = depth >= 2 ? C.mapChasmDeep : C.mapChasm; g.fillRect(px, py, ts + 1, ts + 1);
  if (depth < 3) {
    const gr = g.createLinearGradient(0, top, 0, top + ts * 3.2);
    gr.addColorStop(0, C.mapChasm); gr.addColorStop(1, C.mapChasmDeep);
    g.fillStyle = gr; g.fillRect(px, py, ts + 1, ts + 1);
  }
  // 절벽 면(지층): 위가 땅인 줄부터 아래로 faceH
  if (depth < 2) {
    const y0 = Math.max(py, top), y1 = Math.min(py + ts, top + faceH);
    if (y1 > y0) {
      g.save(); g.beginPath(); g.rect(px, y0, ts + 1, y1 - y0); g.clip();
      const gr = g.createLinearGradient(0, top, 0, top + faceH);
      gr.addColorStop(0, C.mapRockFaceHi); gr.addColorStop(0.55, C.mapRockFace); gr.addColorStop(1, withAlpha(C.mapRockFaceLo, 0));
      g.fillStyle = gr; g.fillRect(px, top, ts + 1, faceH);
      g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.3;
      g.beginPath();
      for (const f of [0.22, 0.44, 0.68]) { const wy = (sx) => top + faceH * f + Math.sin((px + sx) * 0.08 + f * 7) * 2; g.moveTo(px, wy(0)); for (let sx = 8; sx <= ts; sx += 8) g.lineTo(px + sx, wy(sx)); }
      g.stroke();
      const h = hash(x, Math.round(top / ts));
      if (h % 3 === 0) { g.beginPath(); g.moveTo(px + 6 + (h % 16), top + 2); g.lineTo(px + 4 + (h % 16), top + faceH * 0.5); g.stroke(); }
      if (h % 5 === 0) crystal(g, px + 4 + (h % 18), top + faceH * 0.58, 4, 9, C, 1); // 절벽에 박힌 수정
      g.restore();
    }
  }
  // 안개 줄(옅은 단색 타원 — 움직임은 mapFx)
  const hm = hash(x * 3, y * 5);
  if (depth >= 1 && hm % 9 === 0) { g.fillStyle = C.mapMist; ell(g, px + (hm % ts), py + ((hm >> 5) % ts), ts * 1.1, ts * 0.12); g.fill(); }
  if (depth >= 2 && hm % 11 === 1) { g.fillStyle = withAlpha(C.mgCrystal, 0.22); circle(g, px + (hm % 26) + 3, py + ((hm >> 7) % 26) + 3, 1); g.fill(); } // 아득한 바닥의 수정 반짝(점)
  // 옆이 땅: 그 쪽에 절벽 옆면 그늘
  for (const ox of [-1, 1]) {
    if (isCh(x + ox, y)) continue;
    const sx = ox < 0 ? px : px + ts - 6;
    g.fillStyle = withAlpha(C.mapRockFaceLo, 0.9); g.fillRect(sx, py, 6, ts + 1);
    g.fillStyle = withAlpha(C.mapRockSeam, 0.6); g.fillRect(ox < 0 ? px + 6 : px + ts - 7, py, 1, ts + 1);
  }
  // 아래가 땅: 그 땅의 가장자리(밝은 선 + 바위 턱)
  if (!isCh(x, y + 1)) { g.fillStyle = C.mapRockTop; g.fillRect(px, py + ts - 4, ts + 1, 4); g.fillStyle = C.mapRockFaceHi; g.fillRect(px, py + ts - 4, ts + 1, 1.2); }
  // 바로 위가 바닥(방·복도 끝): 난간(기둥 + 가로대)
  const up = codeOf(map, x, y - 1);
  if (isFloorCode(up)) {
    g.fillStyle = withAlpha(C.void, 0.3); g.fillRect(px, py + 1, ts + 1, 3);
    g.fillStyle = C.mapGuide;
    if ((x % 2) === 0) g.fillRect(px + 2, py - 9, 3, 12);
    g.fillRect(px, py - 9, ts + 1, 2); g.fillRect(px, py - 4, ts + 1, 1.5);
    g.fillStyle = C.mapHazard; if (x % 4 === 0) g.fillRect(px + 2, py - 9, 3, 3);
  }
  if (isFloorCode(codeOf(map, x - 1, y)) || isFloorCode(codeOf(map, x + 1, y))) { // 옆 바닥 끝에도 세로 난간
    const left = isFloorCode(codeOf(map, x - 1, y));
    g.fillStyle = C.mapGuide; g.fillRect(left ? px : px + ts - 2, py - 6, 2, ts + 4);
  }
  return true;
}

/* ───────── 터널 벽(바위) ───────── */

function tunnelCells(map) {
  if (map._tunnelCells) return map._tunnelCells;
  const set = new Set();
  for (const c of map.corridors ?? []) {
    if (!String(c.id ?? '').startsWith('tunnel')) continue;
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (map.roomGrid[y * map.width + x] < 0) set.add(y * map.width + x);
  }
  return (map._tunnelCells = set);
}
/** 이 벽 칸이 터널을 둘러싼 바위인가(기지 건물 벽이 아니라) */
export function isTunnelWall(map, x, y) {
  const set = tunnelCells(map);
  if (!set.size) return false;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const i = (y + oy) * map.width + x + ox;
    if (set.has(i)) return true;
    if (map.roomGrid[i] >= 0) return false; // 방과 맞닿은 벽은 건물 벽
  }
  return false;
}

/** 터널 바위 윗면 */
export function canyonRockTop(g, x, y, px, py, ts, C) {
  const h = hash(x, y);
  g.fillStyle = C.mapRockTop; g.fillRect(px, py, ts + 1, ts + 1);
  g.fillStyle = withAlpha(C.mapRockFaceHi, 0.45); ell(g, px + (h % ts), py + ((h >> 6) % ts), ts * 0.4, ts * 0.22); g.fill();
  g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(px + (h % 12), py + 4); g.lineTo(px + 10 + (h % 7), py + ts * 0.5); g.lineTo(px + 6 + ((h >> 3) % 16), py + ts - 3); g.stroke();
  if (h % 7 === 0) crystal(g, px + 8 + (h % 12), py + ts - 6, 4, 10, C, 1);
}

/** 터널 바위 정면(벽 정면 좌표계: 0,0 = 왼쪽 위, 폭 ts, 높이 fh) — 지층 + 받침 철골 */
export function canyonRockFace(g, x, y, ts, fh, C) {
  const gr = g.createLinearGradient(0, 0, 0, fh);
  gr.addColorStop(0, C.mapRockFaceHi); gr.addColorStop(0.5, C.mapRockFace); gr.addColorStop(1, C.mapRockFaceLo);
  g.fillStyle = gr; g.fillRect(0, 0, ts, fh);
  g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.4;
  g.beginPath();
  for (const f of [0.3, 0.58, 0.8]) { const wy = (sx) => fh * f + Math.sin((x * ts + sx) * 0.09 + f * 9) * 2.2; g.moveTo(0, wy(0)); for (let sx = 8; sx <= ts; sx += 8) g.lineTo(sx, wy(sx)); }
  g.stroke();
  g.fillStyle = C.mapRockTop; g.fillRect(0, 0, ts, 2.5);
  if (x % 5 === 0) { // 터널 받침 철골(세로 기둥 + 위 가로보 끝)
    g.fillStyle = C.mgMetalDark; g.fillRect(ts / 2 - 3, 2, 6, fh - 2);
    g.fillStyle = C.mgMetal; g.fillRect(ts / 2 - 3, 2, 2, fh - 2);
    g.fillStyle = C.mapHazard; g.fillRect(ts / 2 - 3, fh - 7, 6, 3);
  }
}

/* ───────── 복도: 터널 ───────── */

export function canyonCorridor(g, map, c, ts, C) {
  if (!String(c.id ?? '').startsWith('tunnel')) return false;
  const horiz = c.w >= c.h;
  for (let yy = c.y; yy < c.y + c.h; yy++) for (let xx = c.x; xx < c.x + c.w; xx++) {
    const i = yy * map.width + xx;
    if (map.roomGrid[i] >= 0 || map.tileCodes[i] !== TILE_CODE.HALL) continue;
    const px = xx * ts, py = yy * ts, h = hash(xx, yy);
    g.fillStyle = withAlpha(C.mapRockTop, 0.55); g.fillRect(px, py, ts + 1, ts + 1);
    if (h % 3 === 0) { g.fillStyle = withAlpha(C.mapRockFace, 0.6); ell(g, px + (h % ts), py + ((h >> 5) % ts), 7, 4, h % 3); g.fill(); }
    if (h % 5 === 1) { g.fillStyle = C.mapRockFaceHi; circle(g, px + ((h >> 3) % 26) + 3, py + ((h >> 8) % 26) + 3, 1.4); g.fill(); }
    if (h % 7 === 2) { g.strokeStyle = C.mapRockSeam; g.lineWidth = 1; g.beginPath(); g.moveTo(px + 3, py + (h % 20) + 6); g.lineTo(px + ts - 4, py + ((h >> 4) % 20) + 6); g.stroke(); }
  }
  // 가운데 케이블 덮개 판 + 양옆 작업등(앰버 단색 점 — 번짐 없음)
  const len = horiz ? c.w : c.h;
  g.fillStyle = withAlpha(C.mapPropDark, 0.85);
  if (horiz) g.fillRect(c.x * ts, (c.y + c.h / 2) * ts - 2, c.w * ts, 4); else g.fillRect((c.x + c.w / 2) * ts - 2, c.y * ts, 4, c.h * ts);
  for (let t = 2; t < len - 1; t += 5) {
    for (const side of [0.25, c.w >= c.h ? c.h - 0.25 : c.w - 0.25]) {
      const lx = horiz ? (c.x + t) * ts : (c.x + side) * ts, ly = horiz ? (c.y + side) * ts : (c.y + t) * ts;
      g.fillStyle = C.mapPropDark; g.fillRect(lx - 3, ly - 3, 6, 6);
      g.fillStyle = C.mapLamp; g.fillRect(lx - 1.5, ly - 1.5, 3, 3);
    }
  }
  return true;
}

/* ───────── 바닥 재질 ───────── */

export function canyonFloor(g, kind, x, y, px, py, ts, tint, C) {
  const h = hash(x * 3 + 1, y * 7 + 5);
  switch (kind) {
    case 'mesa': { // 메사 꼭대기 바위판: 큰 판 윤곽 + 옅은 색조 + 작은 돌
      g.fillStyle = withAlpha(C.mapRockTop, 0.55); g.fillRect(px, py, ts, ts);
      g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.3;
      g.beginPath();
      if (x % 3 === 0) { g.moveTo(px + 1 + (h % 3), py); g.lineTo(px + 2, py + ts); }
      if (y % 2 === 0) { g.moveTo(px, py + 2 + (h % 4)); g.lineTo(px + ts, py + 1 + ((h >> 3) % 4)); }
      g.stroke();
      if (h % 4 === 0) { g.fillStyle = withAlpha(C.mapRockFaceHi, 0.5); ell(g, px + (h % 24) + 4, py + ((h >> 5) % 24) + 4, 5, 2.2); g.fill(); }
      if (h % 13 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + 10, py + 20, 1.3); g.fill(); }
      return true;
    }
    case 'metalpad': { // 착륙·작업 철판: 미끄럼 방지 무늬(비스듬한 짧은 홈) + 4칸마다 노란 표시
      g.fillStyle = C.mapDecoDark;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const sx = px + 3 + c * 8, sy = py + 3 + r * 8;
        g.save(); g.translate(sx + 2, sy + 2); g.rotate((r + c) % 2 ? 0.7 : -0.7); g.fillRect(-2.5, -0.8, 5, 1.6); g.restore();
      }
      if (x % 4 === 0) { g.fillStyle = withAlpha(C.mapHazard, 0.45); g.fillRect(px, py, 2, ts); }
      if (y % 4 === 0) { g.fillStyle = withAlpha(C.mapHazard, 0.45); g.fillRect(px, py, ts, 2); }
      return true;
    }
    case 'basalt': { // 현무암 기둥 머리: 육각 타일(행마다 반 칸 어긋남)
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(px, py, ts, ts);
      const off = (y % 2) * (ts / 2);
      g.strokeStyle = C.mapRockSeam; g.lineWidth = 1.4;
      for (let k = -1; k <= 1; k++) {
        const cx = px + off + k * ts + ts / 2, cy = py + ts / 2, r = ts * 0.52;
        g.beginPath();
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62); }
        g.closePath(); g.stroke();
      }
      if (h % 5 === 0) { g.fillStyle = withAlpha(C.mapRockFaceHi, 0.25); ell(g, px + ts / 2, py + ts / 2 - 3, 6, 2); g.fill(); }
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 벽 장식 ───────── */

export function canyonWall(g, kind, px, py, ts, tint, C, seed) {
  if (kind !== 'crystals') return false;
  // 벽을 뚫고 자란 수정 무리(아래가 큰 것)
  const n = 3 + (seed % 2);
  for (let i = 0; i < n; i++) {
    const k = hash(seed + i, i * 7);
    const w = 4 + (k % 4), hgt = ts * (0.4 + ((k >> 4) % 6) / 12);
    crystal(g, px + 2 + i * ((ts - 8) / n), py + ts - 2, w, hgt, C, ((k >> 8) % 3) - 1);
  }
  return true;
}

/* ───────── 바닥 소품 ───────── */

export const CANYON_ITEM_SIZE = { shards: [2, 1] };
export const CANYON_FLAT = new Set(['shards']);

export function canyonItem(g, it, ts, C) {
  if (it.kind !== 'shards') return false;
  const x = it.x * ts, y = it.y * ts, w = it.w * ts, h = it.h * ts, seed = Math.abs(it.seed ?? 0);
  for (let i = 0; i < 5 * it.w; i++) {
    const k = hash(seed + i, i * 13);
    const sx = x + 3 + (k % Math.max(1, w - 6)), sy = y + 6 + ((k >> 6) % Math.max(1, h - 8));
    g.fillStyle = withAlpha(C.void, 0.22); ell(g, sx + 1, sy + 1, 3, 1.2); g.fill();
    g.save(); g.translate(sx, sy); g.rotate(((k >> 10) % 7) * 0.4);
    g.fillStyle = k % 2 ? C.mgCrystal : C.mgCrystalDark; g.beginPath(); g.moveTo(-3, 0); g.lineTo(0, -1.8); g.lineTo(4, 0); g.lineTo(0, 1.6); g.closePath(); g.fill();
    g.restore();
  }
  return true;
}

/* ───────── 고유 소품 (3/4 시점, 발자국 안) ───────── */

export function canyonProp(g, p, ts, C, H) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const { box3, cylinder, drawSolidBase } = H;
  const seed = hash(p.x * 7 + 3, p.y * 11 + 1);
  switch (p.kind) {
    case 'lander': { // 착륙선: 착륙 다리 넷 + 둥근 선체(윗면 해치·창) + 그을린 착륙 자국
      drawSolidBase(g, p, ts, C);
      g.fillStyle = withAlpha(C.void, 0.3); ell(g, x + w / 2, y + h * 0.7, w * 0.44, h * 0.26); g.fill();
      g.strokeStyle = C.mgMetalDark; g.lineWidth = 3;
      for (const [dx, dy] of [[-0.42, 0.42], [0.42, 0.42], [-0.32, 0.05], [0.32, 0.05]]) { g.beginPath(); g.moveTo(x + w / 2 + dx * w * 0.5, y + h * 0.45); g.lineTo(x + w / 2 + dx * w, y + h * 0.5 + dy * h); g.stroke(); g.fillStyle = C.mgMetal; ell(g, x + w / 2 + dx * w, y + h * 0.5 + dy * h, 4, 2); g.fill(); }
      const cx = x + w / 2, rx = w * 0.32;
      cylinder(g, cx, y + h * 0.22, y + h * 0.56, rx, C.mapPropFront, C.mapPropTop, C);
      g.fillStyle = C.mapProp; ell(g, cx, y + h * 0.22, rx * 0.7, rx * 0.28); g.fill();
      g.fillStyle = C.mapGlass; ell(g, cx, y + h * 0.2, rx * 0.36, rx * 0.15); g.fill();
      g.fillStyle = C.mapScreen; for (let i = -1; i <= 1; i++) { g.fillRect(cx + i * rx * 0.5 - 3, y + h * 0.36, 6, 4); }
      g.fillStyle = C.mapHazard; g.fillRect(cx - rx, y + h * 0.48, rx * 2, 3);
      return true;
    }
    case 'vat': { // 배양 통(식당 단백질 배양): 원통 + 위 유리 뚜껑 속 보라 배양액 + 눈금
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, rx = w * 0.36;
      cylinder(g, cx, y + h * 0.28, y + h * 0.78, rx, C.mgMetalDark, C.mgPlasmaDark, C, C.mgMetal);
      g.fillStyle = withAlpha(C.mgPlasma, 0.7); ell(g, cx, y + h * 0.28, rx * 0.78, rx * 0.3); g.fill();
      g.fillStyle = withAlpha(C.mgCrystalHi, 0.5); circle(g, cx - rx * 0.3, y + h * 0.27, 1.6); g.fill(); circle(g, cx + rx * 0.2, y + h * 0.3, 1.2); g.fill();
      g.fillStyle = C.mapScreen; g.fillRect(cx - 5, y + h * 0.5, 10, 5);
      return true;
    }
    case 'specimen': { // 표본 보관 유리관: 받침 상자 + 유리 원통 속 떠 있는 외계 생물
      const b = box3(g, x + 2, y + h * 0.55, w - 4, h * 0.42, ts * 0.3, C.mapProp, C.mapPropFront, C);
      const cx = x + w / 2, rx = w * 0.3;
      g.fillStyle = withAlpha(C.mgGlass, 0.35); g.fillRect(cx - rx, y + 4, rx * 2, b.ty - y - 2);
      g.fillStyle = withAlpha(C.mgAlien, 0.22); g.fillRect(cx - rx, y + h * 0.2, rx * 2, b.ty - y - h * 0.2 + 2);
      g.fillStyle = C.mgAlien; ell(g, cx, y + h * 0.32, rx * 0.5, rx * 0.42); g.fill();
      g.strokeStyle = C.mgAlienDark; g.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(cx + i * 3, y + h * 0.36); g.quadraticCurveTo(cx + i * 6, y + h * 0.44, cx + i * 4, y + h * 0.5); g.stroke(); }
      g.fillStyle = C.mgCrystalHi; circle(g, cx, y + h * 0.3, 2); g.fill();
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.5; g.strokeRect(cx - rx, y + 4, rx * 2, b.ty - y - 2);
      g.fillStyle = C.mgMetal; g.fillRect(cx - rx - 1, y + 2, rx * 2 + 2, 4);
      g.fillStyle = withAlpha(C.mapPaper, 0.3); g.fillRect(cx - rx + 2, y + 8, 2, b.ty - y - 12);
      return true;
    }
    case 'coil': { // 플라즈마 코일: 받침 + 감긴 구리 고리 줄 + 위 절연 원판
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, rx = w * 0.3;
      cylinder(g, cx, y + h * 0.2, y + h * 0.82, rx, C.mgMetalDark, C.mapPropTop, C);
      g.strokeStyle = C.wireCopper; g.lineWidth = 2;
      for (let yy = y + h * 0.28; yy < y + h * 0.8; yy += 4) { g.beginPath(); g.ellipse(cx, yy, rx, rx * 0.2, 0, 0, Math.PI); g.stroke(); }
      g.fillStyle = C.mgPlasma; ell(g, cx, y + h * 0.2, rx * 0.45, rx * 0.18); g.fill();
      g.fillStyle = C.mgMetal; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; circle(g, cx + Math.cos(a) * rx * 0.8, y + h * 0.2 + Math.sin(a) * rx * 0.32, 1.6); g.fill(); }
      return true;
    }
    case 'winch': { // 케이블 감는 원치: 받침 상자 + 가로 드럼(감긴 케이블) + 기어 + 경고 띠
      const b = box3(g, x + 2, y + 4, w - 4, h - 6, ts * 0.45, C.mapPropDark, C.mapPropFront, C);
      const dy = b.ty + b.th * 0.5, dx0 = b.tx + 8, dx1 = b.tx + b.tw - 8;
      g.fillStyle = C.mgMetalDark; g.fillRect(dx0, dy - 9, dx1 - dx0, 18);
      g.strokeStyle = C.mapCable; g.lineWidth = 2;
      for (let xx = dx0 + 2; xx < dx1; xx += 3) { g.beginPath(); g.moveTo(xx, dy - 8); g.lineTo(xx + 2, dy + 8); g.stroke(); }
      g.fillStyle = C.mgMetal; circle(g, dx0, dy, 9); g.fill(); circle(g, dx1, dy, 9); g.fill();
      g.fillStyle = C.mapInk; circle(g, dx0, dy, 3); g.fill(); circle(g, dx1, dy, 3); g.fill();
      g.save(); g.beginPath(); g.rect(b.tx, b.fy, b.tw, b.fd); g.clip();
      g.fillStyle = C.mapHazard; for (let i = b.tx - 8; i < b.tx + b.tw; i += 10) { g.beginPath(); g.moveTo(i, b.fy + b.fd); g.lineTo(i + 5, b.fy + b.fd); g.lineTo(i + 10, b.fy); g.lineTo(i + 5, b.fy); g.fill(); }
      g.restore();
      return true;
    }
    case 'pylon': { // 케이블 지주: 둥근 받침 + 기둥 + 위 도르래
      const cx = x + w / 2;
      g.fillStyle = withAlpha(C.void, 0.3); ell(g, cx + 2, y + h - 4, w * 0.42, h * 0.16); g.fill();
      g.fillStyle = C.mgMetalDark; ell(g, cx, y + h - 6, w * 0.4, h * 0.16); g.fill();
      g.fillStyle = C.mgMetal; g.fillRect(cx - 3, y + 4, 6, h - 10);
      g.fillStyle = C.mapHazard; g.fillRect(cx - 3, y + h * 0.5, 6, 3);
      g.fillStyle = C.mgMetalDark; circle(g, cx, y + 6, 5); g.fill();
      g.fillStyle = C.mapInk; circle(g, cx, y + 6, 1.8); g.fill();
      return true;
    }
    case 'crystals': { // 바닥에서 솟은 큰 수정 무리(받침 바위 + 큰 결정 여럿)
      g.fillStyle = withAlpha(C.void, 0.3); ell(g, x + w / 2 + 2, y + h - 5, w * 0.46, h * 0.16); g.fill();
      g.fillStyle = C.mapRockFace; ell(g, x + w / 2, y + h - 7, w * 0.45, h * 0.18); g.fill();
      g.fillStyle = C.mapRockFaceHi; ell(g, x + w / 2 - 3, y + h - 9, w * 0.3, h * 0.08); g.fill();
      const n = Math.max(3, Math.round(p.w * 1.6));
      const order = [...Array(n).keys()].sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2)).reverse();
      for (const i of order) {
        const k = hash(seed + i, i);
        const cw = w / n * 0.9, ch = h * (0.45 + (1 - Math.abs(i - (n - 1) / 2) / n) * 0.5) * (0.85 + (k % 5) / 25);
        crystal(g, x + 4 + i * ((w - 8 - cw) / Math.max(1, n - 1)), y + h - 8, cw, ch, C, (i - (n - 1) / 2) * 1.4);
      }
      return true;
    }
    case 'mast': { // 신호탑 기둥(위에서 본 격자 탑 + 접시) — 받침 위 격자 + 둥근 접시
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, cy = y + h / 2;
      g.strokeStyle = C.mgMetal; g.lineWidth = 2;
      g.strokeRect(cx - w * 0.28, cy - h * 0.28, w * 0.56, h * 0.56);
      g.beginPath(); g.moveTo(cx - w * 0.28, cy - h * 0.28); g.lineTo(cx + w * 0.28, cy + h * 0.28); g.moveTo(cx + w * 0.28, cy - h * 0.28); g.lineTo(cx - w * 0.28, cy + h * 0.28); g.stroke();
      g.fillStyle = C.mapPropTop; ell(g, cx, cy - h * 0.06, w * 0.24, h * 0.2, -0.3); g.fill();
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = C.mapInk; circle(g, cx, cy - h * 0.06, 2.5); g.fill();
      g.fillStyle = C.mapCross; g.fillRect(cx - 2, y + 4, 4, 4); // 꼭대기 표시등(붉은 단색)
      return true;
    }
    case 'telescope': { // 천체 망원경: 둥근 받침 + 기울어진 경통 + 접안부
      drawSolidBase(g, p, ts, C);
      const cx = x + w / 2, cy = y + h * 0.6;
      g.fillStyle = C.mgMetalDark; ell(g, cx, cy, w * 0.26, h * 0.12); g.fill();
      g.save(); g.translate(cx, cy - h * 0.12); g.rotate(-0.6);
      g.fillStyle = C.mapPropTop; g.fillRect(-w * 0.1, -h * 0.42, w * 0.2, h * 0.56);
      g.fillStyle = C.mapPropFront; g.fillRect(w * 0.04, -h * 0.42, w * 0.06, h * 0.56);
      g.fillStyle = C.mgNight; ell(g, 0, -h * 0.42, w * 0.1, h * 0.04); g.fill();
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 1.5; g.strokeRect(-w * 0.1, -h * 0.42, w * 0.2, h * 0.56);
      g.fillStyle = C.mgMetal; g.fillRect(-w * 0.13, -h * 0.12, w * 0.26, 4);
      g.restore();
      g.fillStyle = C.mgMetal; g.fillRect(cx - 2, cy - h * 0.14, 4, h * 0.14);
      return true;
    }
    case 'datarack': { // 탐사 기록 서버장: 높은 상자 + 정면 단자·표시등 줄
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, h * 0.62, C.mapPropDark, C.mapInk, C);
      for (let r = 0; r < 5; r++) {
        const ry = b.fy + 4 + r * ((b.fd - 8) / 5);
        g.fillStyle = C.mapPropDark; g.fillRect(b.tx + 3, ry, b.tw - 6, (b.fd - 8) / 5 - 2);
        g.fillStyle = (hash(seed + r, r) % 3 === 0) ? C.ok : C.mapScreen; g.fillRect(b.tx + 5, ry + 2, 2, 2);
        g.fillStyle = C.mapGuide; g.fillRect(b.tx + 10, ry + 2, b.tw - 16, 1.5);
      }
      return true;
    }
    case 'refinery': { // 정제 플랜트: 큰 받침 + 탑 둘 + 연결관 + 플라즈마 창
      const b = box3(g, x + 2, y + h * 0.4, w - 4, h * 0.58, ts * 0.4, C.mapPropDark, C.mapPropFront, C);
      cylinder(g, x + w * 0.3, y + 6, b.ty + b.th * 0.5, w * 0.16, C.mgMetal, C.mapPropTop, C);
      cylinder(g, x + w * 0.7, y + h * 0.18, b.ty + b.th * 0.5, w * 0.13, C.mgMetal, C.mapPropTop, C);
      g.fillStyle = C.mgMetalDark; g.fillRect(x + w * 0.3, y + h * 0.3, w * 0.4, 5);
      g.fillStyle = C.mgPlasmaDark; g.fillRect(b.tx + 8, b.fy + 4, b.tw - 16, b.fd - 8);
      g.fillStyle = C.mgPlasma; g.fillRect(b.tx + 10, b.fy + b.fd * 0.45, b.tw - 20, b.fd * 0.5 - 6);
      g.strokeStyle = C.mgMetal; g.lineWidth = 1.5; g.strokeRect(b.tx + 8, b.fy + 4, b.tw - 16, b.fd - 8);
      return true;
    }
    case 'drillrig': { // 시추 장비: 큰 철판 받침 + 위에서 본 탑 격자 + 가운데 시추 구멍(수정빛 코어)
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.38, C.mapPropDark, C.mapPropFront, C);
      const cx = b.tx + b.tw / 2, cy = b.ty + b.th / 2, r = Math.min(b.tw, b.th) * 0.38;
      g.strokeStyle = C.mgMetal; g.lineWidth = 3;
      g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; g.moveTo(cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 1.2); g.lineTo(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35); } g.stroke();
      g.lineWidth = 1.5; g.strokeRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
      g.fillStyle = C.mapChasmDeep; circle(g, cx, cy, r * 0.32); g.fill();
      g.fillStyle = C.mgCrystal; circle(g, cx, cy, r * 0.14); g.fill();
      g.fillStyle = C.mgBit; g.fillRect(cx - 2, cy - r * 0.9, 4, r * 0.6);
      g.save(); g.beginPath(); g.rect(b.tx, b.fy, b.tw, b.fd); g.clip();
      g.fillStyle = C.mapHazard; for (let i = b.tx - 8; i < b.tx + b.tw; i += 10) { g.beginPath(); g.moveTo(i, b.fy + b.fd); g.lineTo(i + 5, b.fy + b.fd); g.lineTo(i + 10, b.fy); g.lineTo(i + 5, b.fy); g.fill(); }
      g.restore();
      return true;
    }
    case 'corerack': { // 코어 시료 받침대: 낮은 틀 + 눕힌 지층 코어 여럿
      const b = box3(g, x + 2, y + 4, w - 4, h - 6, ts * 0.3, C.mapPropDark, C.mapPropFront, C);
      const bands = [C.mgStrata1, C.mgStrata2, C.mgStrata3, C.mgStrata4];
      const n = Math.max(2, Math.round(p.h * 1.5));
      for (let i = 0; i < n; i++) {
        const ry = b.ty + 3 + i * ((b.th - 6) / n), rh = (b.th - 6) / n - 2;
        for (let k = 0; k < 5; k++) { g.fillStyle = k === (i + 2) % 5 ? C.mgCrystal : bands[(k + i) % 4]; g.fillRect(b.tx + 4 + k * ((b.tw - 8) / 5), ry, (b.tw - 8) / 5 + 0.5, rh); }
      }
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 미션 지점 (협곡 미니게임 6종) ───────── */

export function canyonStation(g, st, ix, iy, iw, ih, status, time, C) {
  const cx = ix + iw / 2, cy = iy + ih / 2;
  switch (st.type) {
    case 'drill': { // 지층 단면 + 드릴 비트
      const bands = [C.mgStrata1, C.mgStrata2, C.mgStrata3, C.mgStrata4];
      for (let i = 0; i < 4; i++) { g.fillStyle = bands[i]; g.fillRect(ix, iy + (ih / 4) * i, iw, ih / 4 + 0.5); }
      g.fillStyle = C.mgCrystal; g.fillRect(ix, iy + ih * 0.5, iw, 2);
      g.fillStyle = C.mgMetal; g.fillRect(cx - 1.5, iy, 3, ih * 0.6);
      g.fillStyle = C.mgBit; g.beginPath(); g.moveTo(cx - 4, iy + ih * 0.6); g.lineTo(cx + 4, iy + ih * 0.6); g.lineTo(cx, iy + ih * 0.82); g.closePath(); g.fill();
      return true;
    }
    case 'stars': { // 밤하늘 판 + 이어진 별 넷
      g.fillStyle = C.mgNight; g.fillRect(ix, iy, iw, ih);
      const pts = [[0.15, 0.7], [0.4, 0.3], [0.65, 0.55], [0.88, 0.2]];
      g.strokeStyle = C.mgNightLine; g.lineWidth = 1.2; g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](ix + a * iw, iy + b * ih)); g.stroke();
      g.fillStyle = C.mgStar; for (const [a, b] of pts) { circle(g, ix + a * iw, iy + b * ih, 1.8); g.fill(); }
      return true;
    }
    case 'crystal': { // 밝기 다른 수정 넷(어두움 → 밝음)
      const shades = [C.mgCrystalDim, C.mgCrystalDark, C.mgCrystal, C.mgCrystalHi];
      for (let i = 0; i < 4; i++) {
        const fx = ix + iw * (0.12 + i * 0.25), hgt = ih * (0.55 + (i % 2) * 0.25);
        g.fillStyle = shades[i]; g.beginPath(); g.moveTo(fx - 3, iy + ih); g.lineTo(fx - 3, iy + ih - hgt * 0.75); g.lineTo(fx, iy + ih - hgt); g.lineTo(fx + 3, iy + ih - hgt * 0.75); g.lineTo(fx + 3, iy + ih); g.closePath(); g.fill();
      }
      return true;
    }
    case 'plasma': { // 탱크 셋(높이 다름) + 사이 관
      const lv = [0.35, 0.8, 0.55];
      for (let i = 0; i < 3; i++) {
        const tx = ix + iw * (0.08 + i * 0.33), tw = iw * 0.22;
        g.fillStyle = C.mgNight; g.fillRect(tx, iy + 1, tw, ih - 2);
        g.fillStyle = C.mgPlasma; g.fillRect(tx, iy + 1 + (ih - 2) * (1 - lv[i]), tw, (ih - 2) * lv[i]);
        g.strokeStyle = C.mgMetal; g.lineWidth = 1; g.strokeRect(tx, iy + 1, tw, ih - 2);
      }
      g.fillStyle = C.mgMetalDark; g.fillRect(ix + iw * 0.3, cy, iw * 0.1, 2); g.fillRect(ix + iw * 0.63, cy, iw * 0.1, 2);
      return true;
    }
    case 'relay': { // 3×3 버튼(일부만 켜짐) — 내 단계면 켜진 칸이 천천히 옮겨 감(초당 1번 미만)
      const step = status === 'active' ? Math.floor(time * 0.8) : 0;
      const s = Math.min(iw, ih) / 3;
      for (let i = 0; i < 9; i++) {
        const on = (i * 5 + step) % 3 !== 0;
        g.fillStyle = on ? C.mgCrystal : C.mgRelayOff;
        g.fillRect(cx - s * 1.5 + (i % 3) * s + 0.8, cy - s * 1.5 + Math.floor(i / 3) * s + 0.8, s - 1.6, s - 1.6);
      }
      return true;
    }
    case 'specimen': { // 페트리 접시 + 외계 생물 둘(하나는 눈이 셋)
      g.fillStyle = withAlpha(C.mgGlass, 0.4); ell(g, cx, cy + 1, iw * 0.46, ih * 0.38); g.fill();
      for (const [dx, eyes] of [[-0.2, 1], [0.2, 3]]) {
        const ax = cx + dx * iw;
        g.fillStyle = C.mgAlien; circle(g, ax, cy, ih * 0.22); g.fill();
        g.fillStyle = C.mgCrystalHi; for (let e = 0; e < eyes; e++) { circle(g, ax + (e - (eyes - 1) / 2) * 2.6, cy - 1, 1); g.fill(); }
      }
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 메사 관제소 바닥(허브) ───────── */

export function canyonHub(g, map, ts, C) {
  const cx = map.emergency.x * ts, cy = map.emergency.y * ts;
  g.save(); g.translate(cx, cy);
  // 착륙 육각 표시 + 바깥 고리 + 동서 케이블 방향 화살표
  g.strokeStyle = withAlpha(C.mapGuide, 0.9); g.lineWidth = 2;
  for (const r of [4.4, 6.2]) {
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * ts, Math.sin(a) * r * ts * 0.92); }
    g.closePath(); g.stroke();
  }
  g.fillStyle = withAlpha(C.mapHazard, 0.55);
  for (const d of [-1, 1]) {
    g.beginPath(); g.moveTo(d * 6.9 * ts, 0); g.lineTo(d * 5.6 * ts, -0.6 * ts); g.lineTo(d * 5.6 * ts, 0.6 * ts); g.closePath(); g.fill();
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.fillStyle = withAlpha(C.mgCrystal, 0.5); circle(g, Math.cos(a) * 5.3 * ts, Math.sin(a) * 5.3 * ts * 0.92, 0.12 * ts); g.fill(); }
  g.restore();
}
