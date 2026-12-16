// 고대 사원(temple) 그림 — 표시 전용(충돌·시야·검증과 무관), 청크 캐시에 함께 그린다. 색은 전부 토큰.
//  - 바깥: 사원을 둘러싼 밀림(잎 덩이·고사리·노란 꽃)
//  - 벽: 노란 사암 블록(엇갈린 줄눈·새긴 문양). 구역에 따라 서쪽 = 이끼·덩굴이 뒤덮음, 동쪽 = 발굴대가 깐 케이블·배관
//  - 바닥: 판석 · 태양 모자이크 · 별 새김 · 이끼 덮인 돌 · 묘실 광택석 · 장비 매트
//  - 돌 길: 굴러오는 돌이 지나가는 회랑 바닥의 닳은 홈 + 시작 돌문 + 끝 돌무더기(templeTracks)
//  - 고유 소품·벽 장식·바닥 소품·미션 지점(사원 미니게임 6종)·태양 제단(허브)
// 3/4 시점 규칙은 mapRender.js와 같다: 그림은 발자국(충돌 타일) 안에서 위 = 윗면, 아래 = 정면.
import { withAlpha } from './palette.js';
import { drawGlyph } from '../minigames/templeGlyphs.js';

const TAU = Math.PI * 2;
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); };

/* ───────── 구역(이끼 / 첨단) — 방 바닥 재질로 정하고 둘레 3칸까지 번진다 ───────── */

const ZONE = { NONE: 0, MOSS: 1, TECH: 2 };
function zoneGrid(map) {
  if (map._templeZone) return map._templeZone;
  const z = new Uint8Array(map.width * map.height);
  for (const r of map.rooms) {
    const f = r.deco?.floor;
    const k = f === 'mossy' ? ZONE.MOSS : f === 'techmat' ? ZONE.TECH : ZONE.NONE;
    if (!k) continue;
    for (let y = Math.max(0, r.y - 3); y < Math.min(map.height, r.y + r.h + 3); y++) for (let x = Math.max(0, r.x - 3); x < Math.min(map.width, r.x + r.w + 3); x++) z[y * map.width + x] = k;
  }
  map._templeZone = z;
  return z;
}
export const templeZone = (map, x, y) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? 0 : zoneGrid(map)[y * map.width + x]);

/** 풀 포기(가는 잎 몇 가닥) */
function grassTuft(g, x, y, s, C, light = false) {
  g.strokeStyle = light ? C.mapFoliageLight : C.mapMoss; g.lineWidth = 1.3; g.lineCap = 'round';
  g.beginPath();
  for (let i = -2; i <= 2; i++) { g.moveTo(x + i * 1.2, y); g.quadraticCurveTo(x + i * 2.2, y - s * 0.6, x + i * 3, y - s * (0.8 + (i % 2 ? 0.2 : 0))); }
  g.stroke(); g.lineCap = 'butt';
}
/** 덩굴 한 가닥(위에서 늘어짐) + 잎 */
function vineStrand(g, x, y0, len, C, seed) {
  g.strokeStyle = C.mapFoliageDark; g.lineWidth = 1.8;
  g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + 3, y0 + len * 0.3, x - 3, y0 + len * 0.7, x + 1, y0 + len); g.stroke();
  for (let k = 0; k < Math.max(2, Math.floor(len / 7)); k++) {
    const t = (k + 0.5) / Math.max(2, Math.floor(len / 7));
    const lx = x + Math.sin(t * 5 + seed) * 2.5, ly = y0 + t * len;
    g.fillStyle = (k + seed) % 2 ? C.mapFoliageLight : C.mapFoliage; ell(g, lx + ((k + seed) % 2 ? 2.6 : -2.6), ly, 2.8, 1.7, (k + seed) % 2 ? 0.6 : -0.6); g.fill();
  }
}

/* ───────── 바깥: 밀림 ───────── */

export function templeVoid(g, map, x, y, px, py, ts, C) {
  g.fillStyle = C.mapVoid; g.fillRect(px, py, ts + 1, ts + 1);
  const h = hash(x, y);
  // 큰 잎 덩이(두 칸에 걸쳐 이어 보이게) — 어두운 아래 + 밝은 위
  for (let i = 0; i < 2; i++) {
    const k = hash(x * 2 + i, y * 5 + 3);
    if (k % 3 === 0) continue;
    const bx = px + (k % ts), by = py + ((k >> 7) % ts), r = ts * (0.28 + ((k >> 12) % 8) / 40);
    g.fillStyle = C.mapFoliageDark; circle(g, bx + 1.5, by + 2.5, r); g.fill();
    g.fillStyle = i ? C.mapFoliage : C.mapVoidB; circle(g, bx, by, r * 0.85); g.fill();
  }
  if (h % 5 === 0) { // 고사리 잎(갈래)
    const bx = px + ts * 0.5, by = py + ts * 0.75;
    g.strokeStyle = C.mapFoliageLight; g.lineWidth = 1.2;
    g.beginPath();
    for (let i = -2; i <= 2; i++) { g.moveTo(bx, by); g.quadraticCurveTo(bx + i * 4, by - 6, bx + i * 8, by - 10 + Math.abs(i) * 2); }
    g.stroke();
  }
  if (h % 9 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + ((h >> 3) % ts), py + ((h >> 9) % ts), 1.6); g.fill(); } // 노란 꽃
  if (h % 47 === 0) { // 무너진 돌 조각(밀림 속 옛 담)
    g.fillStyle = C.mapWallFaceLo; g.fillRect(px + 6, py + 12, 14, 8);
    g.fillStyle = C.mapWallFace; g.fillRect(px + 6, py + 10, 14, 4);
    g.fillStyle = C.mapMoss; g.fillRect(px + 8, py + 10, 7, 2);
  }
}

/* ───────── 벽 윗면 · 벽 정면 ───────── */

export function templeWallTop(g, map, x, y, px, py, ts, nearFloor, C) {
  const h = hash(x, y);
  const zone = templeZone(map, x, y);
  g.fillStyle = nearFloor ? C.mapWallTop : C.mapHull; g.fillRect(px, py, ts + 1, ts + 1);
  // 큰 사암 블록 줄눈(2줄 · 엇갈림)
  g.fillStyle = nearFloor ? C.mapWallSeam : C.mapHullSeam;
  for (let r = 0; r < 2; r++) {
    g.fillRect(px, py + r * 16, ts, 1.2);
    const off = (r + y) % 2 ? 0 : 16;
    g.fillRect(px + off, py + r * 16, 1.2, 16);
  }
  if (h % 6 === 0) { g.fillStyle = withAlpha(C.mapPaper, 0.06); g.fillRect(px + 3, py + 3 + (h % 2) * 16, 12, 4); } // 풍화된 밝은 결
  if (zone === ZONE.MOSS || (!nearFloor && h % 11 === 0)) { // 이끼·풀이 덮은 지붕돌
    const n = zone === ZONE.MOSS ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const k = hash(x * 3 + i, y * 7 + 2);
      g.fillStyle = withAlpha(i % 2 ? C.mapMoss : C.mapMossDark, 0.85);
      ell(g, px + (k % ts), py + ((k >> 6) % ts), ts * (0.22 + ((k >> 11) % 5) / 25), ts * 0.14); g.fill();
    }
    if (zone === ZONE.MOSS && h % 3 === 0) grassTuft(g, px + (h % 20) + 6, py + ts - 4, 9, C, true);
  } else if (zone === ZONE.TECH && !nearFloor && (y % 6 === 0)) { // 발굴대가 지붕 위로 깐 케이블 + 고정쇠
    g.fillStyle = C.mapTech; g.fillRect(px, py + 14, ts + 1, 4);
    g.fillStyle = withAlpha(C.mapTechLine, 0.6); if (x % 3 === 0) g.fillRect(px + 12, py + 12, 4, 8);
  }
}

export function templeWallFace(g, map, x, y, ts, fh, C) {
  const h = hash(x, y);
  const zone = templeZone(map, x, y + 1);
  const gr = g.createLinearGradient(0, 0, 0, fh);
  gr.addColorStop(0, C.mapWallFaceHi); gr.addColorStop(0.55, C.mapWallFace); gr.addColorStop(1, C.mapWallFaceLo);
  g.fillStyle = gr; g.fillRect(0, 0, ts, fh);
  // 블록 줄(엇갈린 세로 줄눈) — 이웃 칸과 이어진다
  g.fillStyle = C.mapWallSeam;
  const rows = Math.max(2, Math.round(fh / 13));
  for (let r = 1; r < rows; r++) g.fillRect(0, (fh * r) / rows, ts, 1.2);
  for (let r = 0; r < rows; r++) {
    const off = ((r + x) % 2) * (ts / 2);
    g.fillRect(off, (fh * r) / rows, 1.2, fh / rows);
  }
  g.fillStyle = withAlpha(C.mapPaper, 0.12); g.fillRect(0, 0, ts, 1.5); // 윗모서리
  // 새긴 문양(가끔 · 블록 가운데)
  if (h % 9 === 0 && fh > 24) drawGlyph(g, h % 8, ts / 2, fh * 0.42, Math.min(16, fh * 0.4), withAlpha(C.mapWallSeam, 0.9), { carvedColor: withAlpha(C.mapPaper, 0.18), width: 1.4 });
  if (h % 13 === 1) { // 금 간 돌
    g.strokeStyle = withAlpha(C.mapRockSeam, 0.9); g.lineWidth = 1;
    g.beginPath(); g.moveTo(6 + (h % 14), 2); g.lineTo(10 + (h % 10), fh * 0.4); g.lineTo(4 + (h % 18), fh * 0.75); g.stroke();
  }
  if (zone === ZONE.MOSS) { // 덩굴이 늘어지고 발치에 이끼
    if (h % 2 === 0) vineStrand(g, 6 + (h % 18), -2, fh * (0.5 + ((h >> 4) % 4) / 10), C, h % 5);
    g.fillStyle = withAlpha(C.mapMoss, 0.8);
    ell(g, ts * 0.5 + ((h >> 3) % 8) - 4, fh - 2, ts * 0.5, 4); g.fill();
    g.fillStyle = withAlpha(C.mapMossDark, 0.8); g.fillRect(0, fh - 2, ts, 2);
  } else if (zone === ZONE.TECH && h % 3 === 0) { // 벽을 따라 고정한 전선관 + 꺾쇠
    g.fillStyle = C.mapTech; g.fillRect(0, fh * 0.3, ts, 3);
    g.fillStyle = C.mgMetal; g.fillRect(ts / 2 - 2, fh * 0.3 - 2, 4, 7);
  }
}

/* ───────── 복도(회랑): 큰 판석 ───────── */

export function templeCorridor(g, map, c, ts, C) {
  for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) {
    const h = hash(x * 5 + 1, y * 3 + 2);
    const px = x * ts, py = y * ts;
    // 판석: 두 칸짜리 돌(가로 엇갈림) 윤곽 + 결
    g.strokeStyle = withAlpha(C.mapRockSeam, 0.55); g.lineWidth = 1.2;
    g.beginPath();
    if ((x + (y % 2)) % 2 === 0) { g.moveTo(px + 0.5, py); g.lineTo(px + 0.5, py + ts); }
    g.moveTo(px, py + 0.5); g.lineTo(px + ts, py + 0.5);
    g.stroke();
    if (h % 4 === 0) { g.fillStyle = withAlpha(C.mapPaper, 0.05); g.fillRect(px + 4, py + 5, ts - 10, 5); }
    if (h % 17 === 0) { g.strokeStyle = withAlpha(C.mapRockSeam, 0.7); g.beginPath(); g.moveTo(px + 6, py + 8); g.lineTo(px + 14, py + 18); g.lineTo(px + 12, py + 26); g.stroke(); }
    const zone = templeZone(map, x, y);
    if (zone === ZONE.MOSS && h % 3 === 0) { g.fillStyle = withAlpha(C.mapMoss, 0.55); ell(g, px + (h % 22) + 5, py + 2, 7, 2.2); g.fill(); grassTuft(g, px + (h % 22) + 5, py + 3, 6, C); }
    if (zone === ZONE.TECH && y === c.y + c.h - 1 && c.w > c.h) { g.fillStyle = C.mapTech; g.fillRect(px, py + ts - 5, ts + 0.5, 3); } // 회랑 가장자리를 따라 깐 케이블
  }
  return true;
}

/* ───────── 돌 길 홈 · 돌문 · 돌무더기 ───────── */

export function templeTracks(g, map, ts, C, hits) {
  for (const b of map.boulders ?? []) {
    const p = b.path;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], c = p[i];
      const x0 = Math.min(a.x, c.x), y0 = Math.min(a.y, c.y), x1 = Math.max(a.x, c.x), y1 = Math.max(a.y, c.y);
      if (!hits(x0 - 1.5, y0 - 1.5, x1 - x0 + 3, y1 - y0 + 3)) continue;
      const horiz = a.y === c.y;
      // 닳아서 오목한 넓은 홈(가운데 어둡고, 양 가장자리에 밝은 턱)
      const W = 2.1 * ts;
      g.fillStyle = withAlpha(C.mapRockSeam, 0.28);
      if (horiz) g.fillRect(x0 * ts, a.y * ts - W / 2, (x1 - x0) * ts, W); else g.fillRect(a.x * ts - W / 2, y0 * ts, W, (y1 - y0) * ts);
      g.fillStyle = withAlpha(C.mapRockSeam, 0.22);
      if (horiz) g.fillRect(x0 * ts, a.y * ts - W * 0.22, (x1 - x0) * ts, W * 0.44); else g.fillRect(a.x * ts - W * 0.22, y0 * ts, W * 0.44, (y1 - y0) * ts);
      g.fillStyle = withAlpha(C.mapPaper, 0.1);
      if (horiz) { g.fillRect(x0 * ts, a.y * ts - W / 2, (x1 - x0) * ts, 1.5); g.fillRect(x0 * ts, a.y * ts + W / 2 - 1.5, (x1 - x0) * ts, 1.5); }
      else { g.fillRect(a.x * ts - W / 2, y0 * ts, 1.5, (y1 - y0) * ts); g.fillRect(a.x * ts + W / 2 - 1.5, y0 * ts, 1.5, (y1 - y0) * ts); }
      // 홈 안 긁힌 자국(구른 방향으로 짧은 줄)
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.5); g.lineWidth = 1;
      const len = Math.max(x1 - x0, y1 - y0);
      for (let t = 0.5; t < len; t += 1.3) {
        const k = hash(Math.round(t * 10), b.id.length * 31 + i);
        const off = ((k % 9) - 4) * 0.18 * ts;
        g.beginPath();
        if (horiz) { const sx = (x0 + t) * ts; g.moveTo(sx, a.y * ts + off); g.lineTo(sx + ts * 0.5, a.y * ts + off); }
        else { const sy = (y0 + t) * ts; g.moveTo(a.x * ts + off, sy); g.lineTo(a.x * ts + off, sy + ts * 0.5); }
        g.stroke();
      }
    }
    // 시작: 돌문(바닥에 깐 반원 문턱 + 양옆 돌기둥 받침) — 돌 자체는 mapFx가 그린다(굴러가면 비어 보이게)
    const s = p[0], n = p[1];
    if (hits(s.x - 2, s.y - 2, 4, 4)) {
      const dx = Math.sign(n.x - s.x), dy = Math.sign(n.y - s.y);
      g.save(); g.translate(s.x * ts, s.y * ts); g.rotate(Math.atan2(dy, dx));
      g.fillStyle = withAlpha(C.void, 0.35); ell(g, -0.4 * ts, 0, 0.9 * ts, 1.25 * ts); g.fill();
      g.strokeStyle = C.mapGoldDark; g.lineWidth = 2.5;
      g.beginPath(); g.arc(-0.4 * ts, 0, 1.25 * ts, -Math.PI / 2, Math.PI / 2, true); g.stroke();
      for (const sy of [-1, 1]) { g.fillStyle = C.mapWallFaceLo; g.fillRect(-0.9 * ts, sy * 1.35 * ts - 0.25 * ts, 0.9 * ts, 0.5 * ts); g.fillStyle = C.mapWallFaceHi; g.fillRect(-0.9 * ts, sy * 1.35 * ts - 0.25 * ts, 0.9 * ts, 0.15 * ts); }
      g.restore();
    }
    // 끝: 부서진 돌 조각 무더기(납작하게 — 지나다녀도 된다)
    const e = p[p.length - 1];
    if (hits(e.x - 2, e.y - 2, 4, 4)) {
      for (let i = 0; i < 9; i++) {
        const k = hash(i * 13 + b.id.length, i * 7);
        const rx = e.x * ts + ((k % 40) - 20) * 1.3, ry = e.y * ts + (((k >> 6) % 30) - 15) * 1.3, r = 2.5 + ((k >> 11) % 4);
        g.fillStyle = withAlpha(C.void, 0.2); ell(g, rx + 1, ry + 1.5, r, r * 0.6); g.fill();
        g.fillStyle = i % 2 ? C.mapBoulder : C.mapBoulderLo; ell(g, rx, ry, r, r * 0.7); g.fill();
      }
    }
  }
}

/* ───────── 바닥 재질 ───────── */

export function templeFloor(g, kind, x, y, px, py, ts, tint, C) {
  const h = hash(x * 3 + 1, y * 7 + 5);
  switch (kind) {
    case 'flagstone': { // 큰 판석(2×2 칸 돌) — 윤곽·결·가끔 금
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.6); g.lineWidth = 1.3;
      g.beginPath();
      if (x % 2 === 0) { g.moveTo(px + 0.5, py); g.lineTo(px + 0.5, py + ts); }
      if ((y + (Math.floor(x / 2) % 2)) % 2 === 0) { g.moveTo(px, py + 0.5); g.lineTo(px + ts, py + 0.5); }
      g.stroke();
      if (h % 3 === 0) { g.fillStyle = withAlpha(C.mapPaper, 0.05); ell(g, px + (h % 20) + 6, py + ((h >> 5) % 20) + 6, 8, 3); g.fill(); }
      if (h % 23 === 0) { g.strokeStyle = withAlpha(C.mapRockSeam, 0.8); g.lineWidth = 1; g.beginPath(); g.moveTo(px + 4, py + 6); g.lineTo(px + 15, py + 13); g.lineTo(px + 20, py + 26); g.stroke(); }
      return true;
    }
    case 'sunmosaic': { // 작은 돌 모자이크(금·사암 번갈아) — 가운데 태양 무늬는 templeHub
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const k = hash(x * 4 + c, y * 4 + r);
        g.fillStyle = k % 7 === 0 ? withAlpha(C.mapGold, 0.45) : withAlpha(k % 2 ? C.mapPaper : C.mapRockSeam, 0.06 + (k % 3) * 0.03);
        g.fillRect(px + c * 8 + 0.5, py + r * 8 + 0.5, 7, 7);
      }
      return true;
    }
    case 'starfloor': { // 관측탑: 어두운 돌판에 새긴 작은 별·궤도 선
      g.fillStyle = withAlpha(C.void, 0.18); g.fillRect(px, py, ts, ts);
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.5); g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
      if (h % 3 === 0) {
        const sx = px + (h % 22) + 5, sy = py + ((h >> 5) % 22) + 5;
        g.fillStyle = withAlpha(C.mapGold, 0.75);
        g.beginPath(); g.moveTo(sx, sy - 3.5); g.lineTo(sx + 1, sy - 1); g.lineTo(sx + 3.5, sy); g.lineTo(sx + 1, sy + 1); g.lineTo(sx, sy + 3.5); g.lineTo(sx - 1, sy + 1); g.lineTo(sx - 3.5, sy); g.lineTo(sx - 1, sy - 1); g.closePath(); g.fill();
      }
      return true;
    }
    case 'mossy': { // 이끼·풀이 덮은 무너진 돌바닥
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.45); g.lineWidth = 1.2;
      g.beginPath();
      if (x % 2 === 0) { g.moveTo(px + 0.5, py); g.lineTo(px + 0.5, py + ts); }
      if (y % 2 === 0) { g.moveTo(px, py + 0.5); g.lineTo(px + ts, py + 0.5); }
      g.stroke();
      for (let i = 0; i < 3; i++) {
        const k = hash(x * 3 + i, y * 5 + 7);
        if (k % 3 === 0) continue;
        g.fillStyle = withAlpha(i % 2 ? C.mapMoss : C.mapMossDark, 0.55 + (k % 4) * 0.08);
        ell(g, px + (k % ts), py + ((k >> 6) % ts), ts * (0.2 + ((k >> 12) % 6) / 30), ts * (0.12 + ((k >> 9) % 4) / 40)); g.fill();
      }
      if (h % 4 === 0) grassTuft(g, px + (h % 22) + 5, py + ((h >> 7) % 18) + 12, 8, C, h % 8 === 0);
      if (h % 19 === 0) { g.fillStyle = C.mapVoidFleck; circle(g, px + 16, py + 10, 1.8); g.fill(); }
      return true;
    }
    case 'tombstone': { // 묘실·보물고: 매끈한 어두운 돌판 + 4칸마다 금 상감 줄
      g.fillStyle = withAlpha(C.void, 0.14); g.fillRect(px, py, ts, ts);
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.6); g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
      g.fillStyle = withAlpha(C.mapPaper, 0.06); g.fillRect(px + 2, py + 2, ts - 4, 2);
      g.fillStyle = withAlpha(C.mapGold, 0.5);
      if (x % 4 === 0) g.fillRect(px, py, 2, ts);
      if (y % 4 === 0) g.fillRect(px, py, ts, 2);
      if (x % 4 === 0 && y % 4 === 0) { g.fillStyle = C.mapGold; g.fillRect(px - 2, py - 2, 6, 6); }
      return true;
    }
    case 'techmat': { // 발굴 장비 구역: 돌바닥 위 고무 매트(격자 홈) + 노란 테두리 줄
      g.fillStyle = withAlpha(C.mapTech, 0.75); g.fillRect(px, py, ts, ts);
      g.fillStyle = withAlpha(C.mapPaper, 0.05);
      for (let i = 4; i < ts; i += 8) { g.fillRect(px + i, py + 2, 1, ts - 4); g.fillRect(px + 2, py + i, ts - 4, 1); }
      if (x % 5 === 0) { g.fillStyle = withAlpha(C.mapTechLine, 0.5); g.fillRect(px, py, 2, ts); }
      if (h % 29 === 0) { g.fillStyle = withAlpha(C.mapMoss, 0.4); ell(g, px + 8, py + ts - 3, 6, 2); g.fill(); } // 틈에서 자란 풀
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 벽 장식 ───────── */

export function templeWall(g, kind, px, py, ts, tint, C, seed) {
  switch (kind) {
    case 'torch': { // 벽걸이 횃불: 쇠 받침 + 나무 자루 + 불꽃(정적 — 흔들림은 mapFx)
      g.fillStyle = withAlpha(C.void, 0.25); ell(g, px + ts / 2, py + ts * 0.55, 8, 3); g.fill();
      g.fillStyle = C.mgMetalDark; g.fillRect(px + ts / 2 - 5, py + ts * 0.45, 10, 3);
      g.fillStyle = C.mgWoodDark; g.beginPath(); g.moveTo(px + ts / 2 - 3, py + ts * 0.47); g.lineTo(px + ts / 2 + 3, py + ts * 0.47); g.lineTo(px + ts / 2 + 1.5, py + ts * 0.05); g.lineTo(px + ts / 2 - 1.5, py + ts * 0.05); g.closePath(); g.fill();
      g.fillStyle = withAlpha(C.mapFlame, 0.25); circle(g, px + ts / 2, py - ts * 0.08, 10); g.fill();
      g.fillStyle = C.mapFlame; g.beginPath(); g.moveTo(px + ts / 2 - 4.5, py + ts * 0.06); g.quadraticCurveTo(px + ts / 2 - 5, py - ts * 0.2, px + ts / 2, py - ts * 0.38); g.quadraticCurveTo(px + ts / 2 + 5, py - ts * 0.2, px + ts / 2 + 4.5, py + ts * 0.06); g.closePath(); g.fill();
      g.fillStyle = C.mapFlameCore; ell(g, px + ts / 2, py - ts * 0.04, 2.2, 4); g.fill();
      return true;
    }
    case 'relief': { // 부조 판: 앉은 사람 실루엣 + 태양 원반
      g.fillStyle = withAlpha(C.mapWallSeam, 0.5); g.fillRect(px + 3, py - ts * 0.35, ts - 6, ts * 0.85);
      g.fillStyle = withAlpha(C.mapPaper, 0.12); g.fillRect(px + 3, py - ts * 0.35, ts - 6, 1.5);
      g.fillStyle = withAlpha(C.mapWallFaceLo, 0.95);
      circle(g, px + ts / 2, py - ts * 0.12, 4); g.fill(); // 머리
      g.fillRect(px + ts / 2 - 5, py - ts * 0.02, 10, 10); // 몸
      g.fillRect(px + ts / 2 - 8, py + ts * 0.3, 16, 3); // 앉은 다리
      g.strokeStyle = withAlpha(C.mapGold, 0.8); g.lineWidth = 1.5; circle(g, px + ts / 2, py - ts * 0.12, 7.5); g.stroke(); // 후광
      return true;
    }
    case 'glyphs': { // 새긴 문양 두 줄
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) drawGlyph(g, (seed + i * 3 + j * 5) % 8, px + 8 + i * 16, py - ts * 0.18 + j * 15, 11, withAlpha(C.mapWallSeam, 0.95), { carvedColor: withAlpha(C.mapPaper, 0.16), width: 1.2 });
      return true;
    }
    case 'cracked': { // 쩍 갈라진 벽 + 틈의 이끼 + 떨어진 조각
      g.strokeStyle = withAlpha(C.mapRockSeam, 0.95); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(px + 8 + (seed % 8), py - ts * 0.4); g.lineTo(px + 14, py - ts * 0.1); g.lineTo(px + 10, py + ts * 0.15); g.lineTo(px + 18, py + ts * 0.45); g.stroke();
      g.fillStyle = withAlpha(C.mapMoss, 0.85); ell(g, px + 13, py + ts * 0.05, 3, 6, 0.3); g.fill();
      g.fillStyle = C.mapWallFaceLo; g.fillRect(px + 20, py + ts * 0.62, 5, 3);
      return true;
    }
    case 'spout': { // 수로 물 나오는 돌 머리 + 떨어지는 물줄기
      g.fillStyle = C.mapWallFaceLo; ell(g, px + ts / 2, py + ts * 0.05, 8, 6); g.fill();
      g.fillStyle = C.mapWallFaceHi; ell(g, px + ts / 2, py + ts * 0.02, 6, 4); g.fill();
      g.fillStyle = C.mapInk; circle(g, px + ts / 2 - 3, py, 1.2); g.fill(); circle(g, px + ts / 2 + 3, py, 1.2); g.fill();
      g.fillStyle = withAlpha(C.mgWater, 0.75); g.fillRect(px + ts / 2 - 2, py + ts * 0.18, 4, ts * 0.55);
      g.fillStyle = withAlpha(C.mgWater, 0.4); ell(g, px + ts / 2, py + ts * 0.75, 7, 2.5); g.fill();
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 바닥 소품 ───────── */

export const TEMPLE_ITEM_SIZE = { urn: [1, 1], rubble: [1, 1], scroll: [1, 1], fern: [1, 1], grass: [2, 2], flowers: [1, 1], mosspatch: [2, 1], coins: [2, 1], case: [1, 1], jerrycan: [1, 1] };
export const TEMPLE_FLAT = new Set(['grass', 'mosspatch', 'coins', 'scroll']);

export function templeItem(g, it, ts, C) {
  const x = it.x * ts, y = it.y * ts, w = it.w * ts, h = it.h * ts, seed = Math.abs(it.seed ?? 0);
  const cx = x + w / 2, cy = y + h / 2;
  const shadow = (sx, sy, rx, ry) => { g.fillStyle = withAlpha(C.void, 0.24); ell(g, sx + 1.5, sy + 2, rx, ry); g.fill(); };
  switch (it.kind) {
    case 'urn': { // 토기 항아리: 둥근 배 + 목 + 띠 무늬
      shadow(cx, cy + 9, 9, 3);
      g.fillStyle = C.mgPotDark; ell(g, cx, cy + 2, 9, 10); g.fill();
      g.fillStyle = C.mgPot; ell(g, cx - 1.5, cy, 7, 8.5); g.fill();
      g.fillStyle = C.mgPotDark; g.fillRect(cx - 4, cy - 12, 8, 5);
      g.fillStyle = C.mgPot; g.fillRect(cx - 5, cy - 13, 10, 2.5);
      g.fillStyle = withAlpha(C.mapGold, 0.7); g.fillRect(cx - 8, cy + 1, 16, 2);
      return true;
    }
    case 'rubble': { // 무너진 돌 조각
      for (let i = 0; i < 4; i++) {
        const k = hash(seed + i, i * 5);
        const rx = cx + ((k % 16) - 8), ry = cy + (((k >> 5) % 12) - 6), r = 3 + ((k >> 9) % 4);
        shadow(rx, ry + r * 0.5, r, r * 0.4);
        g.fillStyle = C.mapWallFaceLo; g.fillRect(rx - r, ry - r * 0.4, r * 2, r * 1.2);
        g.fillStyle = C.mapWallFaceHi; g.fillRect(rx - r, ry - r * 0.8, r * 2, r * 0.6);
      }
      return true;
    }
    case 'scroll': { // 펼친 양피지 + 문양 몇 줄
      g.fillStyle = withAlpha(C.void, 0.2); g.fillRect(x + 6, y + 9, ts - 10, ts - 14);
      g.fillStyle = C.mapPaper; g.fillRect(x + 5, y + 8, ts - 10, ts - 15);
      g.fillStyle = C.mgWood; g.fillRect(x + 3, y + 7, 3, ts - 13); g.fillRect(x + ts - 6, y + 7, 3, ts - 13);
      g.fillStyle = withAlpha(C.mapInk, 0.6); for (let i = 0; i < 3; i++) g.fillRect(x + 9, y + 12 + i * 4, ts - 18 - (i % 2) * 5, 1.5);
      return true;
    }
    case 'fern': { // 고사리 덤불
      for (let i = -3; i <= 3; i++) {
        g.strokeStyle = i % 2 ? C.mapFoliage : C.mapFoliageLight; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(cx, cy + 8); g.quadraticCurveTo(cx + i * 3, cy - 2, cx + i * 5.5, cy - 9 + Math.abs(i) * 2); g.stroke();
      }
      return true;
    }
    case 'grass': { // 풀밭(돌 틈을 덮은 풀)
      for (let i = 0; i < 6 * it.w * it.h; i++) {
        const k = hash(seed + i, i * 3);
        const gx = x + (k % Math.max(1, w)), gy = y + 6 + ((k >> 7) % Math.max(1, h - 6));
        g.fillStyle = withAlpha(C.mapMoss, 0.35); ell(g, gx, gy, 6, 2.5); g.fill();
        grassTuft(g, gx, gy, 7 + (k % 4), C, k % 3 === 0);
      }
      return true;
    }
    case 'flowers': { // 노란 들꽃
      for (let i = 0; i < 5; i++) {
        const k = hash(seed + i * 7, i);
        const fx = x + 6 + (k % (ts - 12)), fy = y + 8 + ((k >> 5) % (ts - 14));
        g.strokeStyle = C.mapFoliage; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, fy + 6); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = i % 2 ? C.mapGold : C.mapFlameCore; circle(g, fx, fy, 2.4); g.fill();
        g.fillStyle = C.mapFlame; circle(g, fx, fy, 0.9); g.fill();
      }
      return true;
    }
    case 'mosspatch': { // 이끼 깔린 자리
      for (let i = 0; i < 5 * it.w; i++) {
        const k = hash(seed + i, i * 11);
        g.fillStyle = withAlpha(i % 2 ? C.mapMoss : C.mapMossDark, 0.7);
        ell(g, x + (k % Math.max(1, w)), y + ((k >> 6) % Math.max(1, h)), 6 + (k % 4), 3); g.fill();
      }
      return true;
    }
    case 'coins': { // 바닥에 흩어진 금화
      for (let i = 0; i < 7 * it.w; i++) {
        const k = hash(seed + i * 3, i);
        const fx = x + 4 + (k % Math.max(1, w - 8)), fy = y + 6 + ((k >> 6) % Math.max(1, h - 10));
        g.fillStyle = C.mapGoldDark; ell(g, fx + 0.5, fy + 1, 3, 1.8); g.fill();
        g.fillStyle = C.mapGold; ell(g, fx, fy, 3, 1.8); g.fill();
      }
      return true;
    }
    case 'case': { // 장비 하드케이스(검정 + 노란 걸쇠)
      shadow(cx, cy + 7, 11, 3);
      g.fillStyle = C.mapTech; g.fillRect(cx - 11, cy - 6, 22, 13);
      g.fillStyle = withAlpha(C.mapPaper, 0.1); g.fillRect(cx - 11, cy - 6, 22, 3);
      g.fillStyle = C.mapTechLine; g.fillRect(cx - 7, cy - 2, 3, 4); g.fillRect(cx + 4, cy - 2, 3, 4);
      return true;
    }
    case 'jerrycan': { // 연료통
      shadow(cx, cy + 9, 8, 3);
      g.fillStyle = C.mapHazard; g.fillRect(cx - 7, cy - 8, 14, 17);
      g.fillStyle = withAlpha(C.void, 0.2); g.fillRect(cx + 3, cy - 8, 4, 17);
      g.fillStyle = C.mapPropDark; g.fillRect(cx - 4, cy - 11, 6, 3);
      g.strokeStyle = withAlpha(C.void, 0.3); g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - 6, cy - 6); g.lineTo(cx + 5, cy + 7); g.stroke();
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 고유 소품 (3/4 시점, 발자국 안) ───────── */

export function templeProp(g, p, ts, C, H) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const { box3, cylinder, drawSolidBase } = H;
  const cx = x + w / 2;
  const seed = hash(p.x * 7 + 3, p.y * 11 + 1);
  switch (p.kind) {
    case 'pillar': { // 사암 기둥: 받침 + 홈 파인 원통 + 머리돌(위에 이끼)
      drawSolidBase(g, p, ts, C);
      const rx = w * 0.36;
      cylinder(g, cx, y + 4, y + h - 8, rx, C.mapWallFace, C.mapWallFaceHi, C, C.mapWallTopEdge);
      g.strokeStyle = withAlpha(C.mapWallSeam, 0.8); g.lineWidth = 1.2;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * rx * 0.36, y + 8); g.lineTo(cx + i * rx * 0.36, y + h - 6); g.stroke(); }
      g.fillStyle = withAlpha(C.mapMoss, 0.75); ell(g, cx - 3, y + 4, rx * 0.6, rx * 0.2); g.fill();
      return true;
    }
    case 'brazier': { // 불 화로: 돌 받침 + 쇠 그릇 + 불꽃(흔들림은 mapFx)
      drawSolidBase(g, p, ts, C);
      cylinder(g, cx, y + h * 0.35, y + h - 6, w * 0.32, C.mgMetalDark, C.mapInk, C, C.mgMetal);
      g.fillStyle = withAlpha(C.mapFlame, 0.3); circle(g, cx, y + h * 0.25, w * 0.45); g.fill();
      g.fillStyle = C.mapFlame; g.beginPath(); g.moveTo(cx - w * 0.22, y + h * 0.36); g.quadraticCurveTo(cx - w * 0.2, y, cx, y - h * 0.1); g.quadraticCurveTo(cx + w * 0.2, y, cx + w * 0.22, y + h * 0.36); g.closePath(); g.fill();
      g.fillStyle = C.mapFlameCore; ell(g, cx, y + h * 0.26, w * 0.09, h * 0.12); g.fill();
      return true;
    }
    case 'idol': { // 대신전 제단 위 금빛 신상(앉은 모습 + 태양 원반)
      const b = box3(g, x + 2, y + 4, w - 4, h - 4, ts * 0.5, C.mapPropTop, C.mapPropFront, C);
      g.fillStyle = C.mapGoldDark; circle(g, cx, b.ty - 4, ts * 0.62); g.fill();
      g.fillStyle = C.mapGold; circle(g, cx, b.ty - 5, ts * 0.52); g.fill();
      g.fillStyle = C.mapGoldDark; g.fillRect(cx - ts * 0.3, b.ty - 4, ts * 0.6, b.th + 4);
      g.fillStyle = C.mapGold; circle(g, cx, b.ty - 8, ts * 0.22); g.fill();
      g.fillRect(cx - ts * 0.26, b.ty - 2, ts * 0.52, b.th);
      for (let i = 0; i < 3; i++) drawGlyph(g, (seed + i) % 8, b.tx + b.tw * (0.2 + i * 0.3), b.fy + b.fd / 2, 9, withAlpha(C.mapInk, 0.6), { width: 1.1 });
      return true;
    }
    case 'orrery': { // 별 관측탑 청동 천구의: 받침 + 겹친 고리 + 가운데 금 구슬
      drawSolidBase(g, p, ts, C);
      const ccx = cx, ccy = y + h * 0.45, r = Math.min(w, h) * 0.4;
      g.strokeStyle = C.mapGoldDark; g.lineWidth = 3;
      ell(g, ccx, ccy, r, r * 0.38); g.stroke();
      ell(g, ccx, ccy, r * 0.42, r, 0.5); g.stroke();
      g.strokeStyle = C.mapGold; g.lineWidth = 1.5;
      ell(g, ccx, ccy, r * 0.95, r * 0.3, -0.35); g.stroke();
      g.fillStyle = C.mapGold; circle(g, ccx, ccy, r * 0.2); g.fill();
      g.fillStyle = C.mapInk; g.fillRect(ccx - 2, ccy + r * 0.3, 4, h * 0.5 - r * 0.3);
      return true;
    }
    case 'fallen': { // 쓰러진 기둥 토막(누운 원통) + 이끼
      g.fillStyle = withAlpha(C.void, 0.25); ell(g, cx + 2, y + h - 3, w * 0.48, 4); g.fill();
      g.fillStyle = C.mapWallFaceLo; g.fillRect(x + 6, y + h * 0.2, w - 12, h * 0.68);
      g.fillStyle = C.mapWallFace; g.fillRect(x + 6, y + h * 0.2, w - 12, h * 0.32);
      g.fillStyle = C.mapWallFaceHi; ell(g, x + w - 6, y + h * 0.54, 6, h * 0.34); g.fill();
      g.strokeStyle = C.mapWallSeam; g.lineWidth = 1; ell(g, x + w - 6, y + h * 0.54, 3.5, h * 0.2); g.stroke();
      g.fillStyle = withAlpha(C.mapMoss, 0.85); ell(g, x + w * 0.35, y + h * 0.24, w * 0.18, 4); g.fill();
      grassTuft(g, x + w * 0.6, y + h * 0.24, 8, C, true);
      return true;
    }
    case 'statuette': case 'guardian': { // 석상(작은 것 / 큰 수호상): 받침 + 짐승 머리 상
      const big = p.kind === 'guardian';
      const b = box3(g, x + 3, y + h * 0.4, w - 6, h * 0.6 - 2, ts * 0.25, C.mapWallFaceHi, C.mapWallFaceLo, C, C.mapWallTopEdge);
      const sx = cx, sy = b.ty;
      g.fillStyle = C.mapWallFace; g.fillRect(sx - w * 0.22, sy - h * (big ? 0.5 : 0.35), w * 0.44, h * (big ? 0.5 : 0.35));
      g.fillStyle = C.mapWallFaceHi; circle(g, sx, sy - h * (big ? 0.55 : 0.4), w * (big ? 0.22 : 0.2)); g.fill();
      g.fillStyle = C.mapWallFaceLo; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(sx + d * w * 0.1, sy - h * (big ? 0.7 : 0.52)); g.lineTo(sx + d * w * 0.2, sy - h * (big ? 0.85 : 0.62)); g.lineTo(sx + d * w * 0.2, sy - h * (big ? 0.62 : 0.46)); g.closePath(); g.fill(); } // 귀
      g.fillStyle = C.mapGold; circle(g, sx - w * 0.07, sy - h * (big ? 0.56 : 0.41), 1.6); g.fill(); circle(g, sx + w * 0.07, sy - h * (big ? 0.56 : 0.41), 1.6); g.fill(); // 금 눈
      if (big && seed % 2) { g.fillStyle = withAlpha(C.mapMoss, 0.8); ell(g, sx + w * 0.15, sy - h * 0.2, 5, 3); g.fill(); }
      return true;
    }
    case 'roots': { // 거대한 나무뿌리 덩이(돌을 감싼 뿌리)
      g.fillStyle = withAlpha(C.void, 0.25); ell(g, cx + 2, y + h - 4, w * 0.48, 5); g.fill();
      g.fillStyle = C.mapWallFaceLo; ell(g, cx, y + h * 0.55, w * 0.4, h * 0.36); g.fill();
      g.strokeStyle = C.mgWoodDark; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI + 0.3;
        g.beginPath(); g.moveTo(cx, y + 4); g.quadraticCurveTo(cx + Math.cos(a) * w * 0.5, y + h * 0.3, cx + Math.cos(a) * w * 0.46, y + h - 4); g.stroke();
      }
      g.strokeStyle = C.mgWood; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI + 0.3; g.beginPath(); g.moveTo(cx, y + 4); g.quadraticCurveTo(cx + Math.cos(a) * w * 0.5 - 1, y + h * 0.3, cx + Math.cos(a) * w * 0.46 - 1, y + h - 6); g.stroke(); }
      g.lineCap = 'butt';
      return true;
    }
    case 'shrine': { // 뿌리 사당 작은 제단: 돌 상 + 촛불 둘 + 제물 그릇
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.35, C.mapPropTop, C.mapPropFront, C);
      g.fillStyle = C.mgPot; ell(g, cx, b.ty + b.th * 0.55, 8, 3.5); g.fill();
      g.fillStyle = C.mapGold; circle(g, cx - 2, b.ty + b.th * 0.45, 2); g.fill(); circle(g, cx + 3, b.ty + b.th * 0.5, 1.6); g.fill();
      for (const d of [-1, 1]) {
        const tx = cx + d * b.tw * 0.36;
        g.fillStyle = C.mapPaper; g.fillRect(tx - 1.5, b.ty + 2, 3, b.th * 0.5);
        g.fillStyle = C.mapFlame; ell(g, tx, b.ty, 1.8, 3.2); g.fill();
      }
      return true;
    }
    case 'sluice': { // 수로 수문: 쇠 틀 + 돌 손잡이 바퀴
      const b = box3(g, x + 2, y + 2, w - 4, h - 2, ts * 0.3, C.mgMetal, C.mgMetalDark, C);
      g.strokeStyle = C.mapInk; g.lineWidth = 2; circle(g, cx, b.ty + b.th / 2, Math.min(b.th, b.tw) * 0.32); g.stroke();
      g.beginPath(); g.moveTo(cx - 5, b.ty + b.th / 2); g.lineTo(cx + 5, b.ty + b.th / 2); g.moveTo(cx, b.ty + b.th / 2 - 5); g.lineTo(cx, b.ty + b.th / 2 + 5); g.stroke();
      return true;
    }
    case 'sarcophagus': { // 왕의 금관: 돌 받침 + 금 뚜껑(얼굴 가면·팔짱) + 옆면 새김
      const b = box3(g, x + 3, y + 3, w - 6, h - 6, ts * 0.5, C.mapGold, C.mapGoldDark, C, C.mapFlameCore);
      g.fillStyle = withAlpha(C.mapGoldDark, 0.7); g.fillRect(b.tx + 6, b.ty + 4, b.tw - 12, b.th - 8);
      g.fillStyle = C.mapGold; ell(g, b.tx + b.tw * 0.18, b.ty + b.th / 2, b.th * 0.3, b.th * 0.36); g.fill(); // 얼굴 가면(머리 쪽 = 왼쪽)
      g.fillStyle = C.mapInk; g.fillRect(b.tx + b.tw * 0.15, b.ty + b.th * 0.42, 2, 2); g.fillRect(b.tx + b.tw * 0.15, b.ty + b.th * 0.56, 2, 2);
      g.strokeStyle = C.mapGoldDark; g.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(b.tx + b.tw * (0.35 + i * 0.14), b.ty + 5); g.lineTo(b.tx + b.tw * (0.35 + i * 0.14), b.ty + b.th - 5); g.stroke(); }
      for (let i = 0; i < 5; i++) drawGlyph(g, (seed + i) % 8, b.tx + b.tw * (0.1 + i * 0.2), b.fy + b.fd / 2, 10, withAlpha(C.mapInk, 0.55), { width: 1.1 });
      return true;
    }
    case 'chest': { // 보물 상자: 나무 + 금 테두리 + 살짝 열린 뚜껑에서 금빛
      const b = box3(g, x + 2, y + 3, w - 4, h - 3, ts * 0.42, C.mgWood, C.mgWoodDark, C, C.mapGold);
      g.fillStyle = C.mapGold; g.fillRect(b.tx, b.ty + b.th * 0.5 - 1, b.tw, 2); g.fillRect(b.tx + b.tw / 2 - 2, b.fy + 2, 4, b.fd - 4);
      g.fillStyle = withAlpha(C.mapFlameCore, 0.8); g.fillRect(b.tx + 3, b.ty + 2, b.tw - 6, 2);
      return true;
    }
    case 'goldpile': { // 금화 더미(봉긋)
      drawSolidBase(g, p, ts, C);
      g.fillStyle = C.mapGoldDark; ell(g, cx, y + h * 0.62, w * 0.42, h * 0.3); g.fill();
      g.fillStyle = C.mapGold; ell(g, cx, y + h * 0.52, w * 0.36, h * 0.3); g.fill();
      for (let i = 0; i < 9; i++) { const k = hash(seed + i, i); g.fillStyle = i % 2 ? C.mapFlameCore : C.mapGoldDark; ell(g, x + w * 0.2 + (k % (w * 0.6)), y + h * 0.35 + ((k >> 5) % (h * 0.35)), 2.6, 1.4); g.fill(); }
      g.fillStyle = C.mgCrystalHi; circle(g, cx + 4, y + h * 0.4, 2.2); g.fill(); // 보석 하나
      return true;
    }
    case 'holotable': { // 발굴 본부 지도 탁자: 장비 상자 위 지형 스캔 화면(사원 평면도 선)
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.42, C.mapTech, C.mapPropDark, C, C.mapTechLine);
      g.fillStyle = C.mapGlass; g.fillRect(b.tx + 5, b.ty + 4, b.tw - 10, b.th - 7);
      g.strokeStyle = withAlpha(C.mapScreen, 0.75); g.lineWidth = 1.2;
      g.strokeRect(b.tx + 10, b.ty + 8, b.tw * 0.3, b.th * 0.35); g.strokeRect(b.tx + b.tw * 0.5, b.ty + 10, b.tw * 0.35, b.th * 0.5);
      g.beginPath(); g.moveTo(b.tx + 10 + b.tw * 0.3, b.ty + 14); g.lineTo(b.tx + b.tw * 0.5, b.ty + 14); g.stroke();
      g.fillStyle = C.mapTechLine; g.fillRect(b.tx + 3, b.fy + 3, b.tw - 6, 1.5);
      return true;
    }
    case 'server': { // 서버 랙(작은 불빛 줄)
      const b = box3(g, x + 3, y + 2, w - 6, h - 2, ts * 0.9, C.mapTech, C.mapPropDark, C, C.mgMetal);
      for (let i = 0; i < 6; i++) {
        const ly = b.fy + 4 + i * ((b.fd - 6) / 6);
        if (ly > b.fy + b.fd - 3) break;
        g.fillStyle = withAlpha(C.mapPaper, 0.08); g.fillRect(b.tx + 3, ly, b.tw - 6, 2.5);
        g.fillStyle = (seed + i) % 3 ? C.mapScreen : C.mapTechLine; g.fillRect(b.tx + b.tw - 8, ly, 3, 2.5);
      }
      return true;
    }
    case 'scanbed': { // 유물 분석 침대: 금속 판 + 위에 놓인 유물 + 스캐너 아치
      const b = box3(g, x + 2, y + 3, w - 4, h - 3, ts * 0.32, C.mgMetal, C.mgMetalDark, C);
      g.fillStyle = C.mapGold; ell(g, b.tx + b.tw * 0.4, b.ty + b.th / 2, b.tw * 0.16, b.th * 0.28); g.fill();
      g.fillStyle = C.mapTech; g.fillRect(b.tx + b.tw * 0.62, b.ty - 3, 5, b.th + 3);
      g.fillStyle = withAlpha(C.mapScreen, 0.6); g.fillRect(b.tx + b.tw * 0.62 + 1, b.ty, 3, b.th - 2);
      return true;
    }
    case 'floodlight': { // 작업등(삼각대 + 사각 등)
      g.strokeStyle = C.mapInk; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx, y + 8); g.lineTo(x + 4, y + h - 2); g.moveTo(cx, y + 8); g.lineTo(x + w - 4, y + h - 2); g.moveTo(cx, y + 8); g.lineTo(cx, y + h - 1); g.stroke();
      g.fillStyle = C.mapTech; g.fillRect(cx - 8, y + 1, 16, 9);
      g.fillStyle = C.mapFlameCore; g.fillRect(cx - 6, y + 3, 12, 5);
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 미션 지점 (사원 미니게임 6종) ───────── */

export function templeStation(g, st, ix, iy, iw, ih, status, time, C) {
  const cx = ix + iw / 2, cy = iy + ih / 2;
  switch (st.type) {
    case 'glyphs': { // 석판 + 문양 셋(맨 앞 금)
      g.fillStyle = C.mgStoneLight; g.fillRect(ix, iy, iw, ih);
      for (let i = 0; i < 3; i++) drawGlyph(g, (i * 3 + 1) % 8, ix + iw * (0.2 + i * 0.3), cy, Math.min(ih, iw / 3) * 0.8, i === 0 ? C.mgGoldDark : C.mgCarve, { width: 1.3 });
      return true;
    }
    case 'rings': { // 겹친 원반 + 금 홈 + 위 태양 표시
      g.fillStyle = C.mgStone; circle(g, cx, cy, Math.min(iw, ih) * 0.5); g.fill();
      g.strokeStyle = C.mgCarve; g.lineWidth = 1;
      for (const k of [0.5, 0.33, 0.18]) { circle(g, cx, cy, Math.min(iw, ih) * k); g.stroke(); }
      g.strokeStyle = C.mgGold; g.lineWidth = 2;
      const a = status === 'active' ? -Math.PI / 2 + Math.sin(time * 0.6) * 0.6 : -Math.PI / 2 + 0.8;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * Math.min(iw, ih) * 0.2, cy + Math.sin(a) * Math.min(iw, ih) * 0.2); g.lineTo(cx + Math.cos(a) * Math.min(iw, ih) * 0.48, cy + Math.sin(a) * Math.min(iw, ih) * 0.48); g.stroke();
      g.fillStyle = C.mgGold; circle(g, cx, cy, 2); g.fill();
      return true;
    }
    case 'brush': { // 흙 위 반쯤 드러난 금 유물 + 붓
      g.fillStyle = C.mgDirt; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = C.mgGold; ell(g, cx - 2, cy + 1, iw * 0.25, ih * 0.3); g.fill();
      g.fillStyle = withAlpha(C.mgDirt, 0.7); g.fillRect(cx - 2, iy, iw * 0.5, ih);
      g.fillStyle = C.mgWood; g.save(); g.translate(cx + iw * 0.28, cy - 1); g.rotate(-0.7); g.fillRect(-1.5, -ih * 0.4, 3, ih * 0.55); g.fillStyle = C.mgStoneLight; g.fillRect(-3, ih * 0.12, 6, 4); g.restore();
      return true;
    }
    case 'dials': { // 다이얼 창 셋
      g.fillStyle = C.mgStoneDark; g.fillRect(ix, iy, iw, ih);
      for (let i = 0; i < 3; i++) {
        const dx = ix + iw * (0.06 + i * 0.32), dw = iw * 0.26;
        g.fillStyle = C.mgStoneLight; g.fillRect(dx, iy + 2, dw, ih - 4);
        drawGlyph(g, i * 2, dx + dw / 2, cy, Math.min(dw, ih) * 0.7, C.mgCarve, { width: 1.1 });
      }
      return true;
    }
    case 'scanner': { // 지하 투시 화면: 격자 + 신호 막대 + 금 마름모
      g.fillStyle = C.mgNight; g.fillRect(ix, iy, iw, ih);
      g.strokeStyle = withAlpha(C.mgCrystalHi, 0.3); g.lineWidth = 1;
      for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(ix + (iw * k) / 3, iy); g.lineTo(ix + (iw * k) / 3, iy + ih); g.moveTo(ix, iy + (ih * k) / 3); g.lineTo(ix + iw, iy + (ih * k) / 3); g.stroke(); }
      g.fillStyle = C.mgGold; g.beginPath(); g.moveTo(ix + iw * 0.7, iy + ih * 0.2); g.lineTo(ix + iw * 0.8, iy + ih * 0.5); g.lineTo(ix + iw * 0.7, iy + ih * 0.8); g.lineTo(ix + iw * 0.6, iy + ih * 0.5); g.closePath(); g.fill();
      g.fillStyle = C.mgCrystalHi; for (let k = 0; k < 3; k++) g.fillRect(ix + 3 + k * 4, iy + ih - 3 - (k + 1) * 3, 3, (k + 1) * 3);
      return true;
    }
    case 'tiles': { // 3×3 돌판 + 금 길
      const s = Math.min(iw, ih) / 3;
      const path = new Set([7, 4, 1]);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = path.has(i) ? C.mgGold : C.mgStoneLight;
        g.fillRect(cx - s * 1.5 + (i % 3) * s + 0.8, cy - s * 1.5 + Math.floor(i / 3) * s + 0.8, s - 1.6, s - 1.6);
      }
      return true;
    }
    default:
      return false;
  }
}

/* ───────── 태양 제단(허브) 바닥 ───────── */

export function templeHub(g, map, ts, C) {
  const cx = map.emergency.x * ts, cy = map.emergency.y * ts;
  g.save(); g.translate(cx, cy);
  // 금 상감 고리 둘 + 12 빛살(긴 것 · 짧은 것 번갈아) + 고리 사이 문양
  g.strokeStyle = withAlpha(C.mapGoldDark, 0.9); g.lineWidth = 3;
  for (const r of [4.2, 7.4]) { g.beginPath(); g.arc(0, 0, r * ts, 0, TAU); g.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2, long = i % 2 === 0 ? 7.2 : 5.6;
    g.fillStyle = withAlpha(i % 2 === 0 ? C.mapGold : C.mapGoldDark, 0.6);
    g.beginPath(); g.moveTo(Math.cos(a) * long * ts, Math.sin(a) * long * ts);
    g.lineTo(Math.cos(a + 0.12) * 4.3 * ts, Math.sin(a + 0.12) * 4.3 * ts); g.lineTo(Math.cos(a - 0.12) * 4.3 * ts, Math.sin(a - 0.12) * 4.3 * ts);
    g.closePath(); g.fill();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    drawGlyph(g, i, Math.cos(a) * 6.3 * ts, Math.sin(a) * 6.3 * ts, ts * 0.7, withAlpha(C.mapGoldDark, 0.85), { width: 1.6 });
  }
  // 제단 둘레 돌 원판(긴급 테이블이 그 위에 선다)
  g.fillStyle = withAlpha(C.mapWallFaceLo, 0.75); g.beginPath(); g.arc(0, 0, 3.1 * ts, 0, TAU); g.fill();
  g.fillStyle = withAlpha(C.mapWallFace, 0.8); g.beginPath(); g.arc(0, -3, 3.0 * ts, 0, TAU); g.fill();
  g.strokeStyle = C.mapGold; g.lineWidth = 2; g.beginPath(); g.arc(0, -3, 3.0 * ts, 0, TAU); g.stroke();
  g.restore();
}
