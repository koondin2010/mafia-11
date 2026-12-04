// 맵 렌더 — 16×16 타일 청크를 필요할 때만 오프스크린 캔버스에 그려 캐시(LRU)하고, 보이는 청크만 합성한다.
// 맵 전체를 한 장으로 그리지 않는다(모바일 메모리 보호). 장식은 전부 단색 도형, 그림자·글로우 없음.
import { WORLD, TILE_CODE } from '/shared/constants.js';
import { colors, withAlpha } from './palette.js';
import { visibleWorldRect } from './camera.js';

const CHUNK = WORLD.CHUNK;
const MAX_CHUNKS = 16;
const MAX_CHUNK_RES = 2; // 청크 해상도 상한(배율) — 메모리 보호

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};

/** 모서리 깎인 사각형 경로 (px) */
export function chamferPath(g, x, y, w, h, c) {
  g.beginPath();
  g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c);
  g.closePath();
}

/* ───────── 소품 ───────── */

function drawProp(g, p, ts, C) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const inset = 3;
  g.lineWidth = 2;
  switch (p.kind) {
    case 'console': {
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.fillStyle = C.mapGlass; g.fillRect(x + 8, y + 8, Math.max(6, w - 16), Math.max(6, Math.min(h - 16, 14)));
      break;
    }
    case 'crate': {
      const [fill, edge] = p.color === 'blue' ? [C.mapCrateBlue, C.mapCrateBlueEdge] : p.color === 'green' ? [C.mapCrateGreen, C.mapCrateGreenEdge] : [C.mapCrate, C.mapCrateEdge];
      g.fillStyle = fill; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.strokeStyle = edge; g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.beginPath(); g.moveTo(x + inset, y + inset); g.lineTo(x + w - inset, y + h - inset); g.moveTo(x + w - inset, y + inset); g.lineTo(x + inset, y + h - inset); g.stroke();
      break;
    }
    case 'bed': {
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.fillStyle = C.mapPropEdge; g.fillRect(x + 6, y + 6, w - 12, Math.min(18, h * 0.22));
      break;
    }
    case 'pipe': {
      g.strokeStyle = C.mapGuide; g.lineWidth = 8; g.lineCap = 'butt';
      g.beginPath();
      if (w >= h) { g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); } else { g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); }
      g.stroke();
      g.fillStyle = C.mapPropEdge;
      const n = Math.max(p.w, p.h);
      for (let i = 1; i < n; i += 3) {
        if (w >= h) g.fillRect(x + i * ts - 2, y + h / 2 - 6, 4, 12); else g.fillRect(x + w / 2 - 6, y + i * ts - 2, 12, 4);
      }
      break;
    }
    case 'tank': { // 배양/연료 탱크: 금속 테 + 색 있는 액체
      const r = Math.min(w, h) / 2 - 4;
      g.fillStyle = C.mapProp; g.strokeStyle = C.mapPropEdge;
      g.beginPath(); g.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = C.mapLiquid; g.beginPath(); g.arc(x + w / 2, y + h / 2, r * 0.68, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.mapGlass; g.globalAlpha = 0.35; g.beginPath(); g.arc(x + w / 2 - r * 0.22, y + h / 2 - r * 0.22, r * 0.22, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      break;
    }
    case 'plant': { // 화분
      const cx = x + w / 2, cy = y + h / 2;
      g.fillStyle = C.mapPot; g.fillRect(cx - ts * 0.26, cy + ts * 0.02, ts * 0.52, ts * 0.36);
      g.fillStyle = C.mapPlant;
      for (const [ox, oy, r] of [[-0.18, -0.08, 0.2], [0.16, -0.1, 0.19], [0, -0.26, 0.2]]) { g.beginPath(); g.arc(cx + ox * ts, cy + oy * ts, r * ts, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = C.mapPlantLight;
      g.beginPath(); g.arc(cx - 0.04 * ts, cy - 0.2 * ts, 0.09 * ts, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'barrel': { // 드럼통
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * 0.38;
      g.fillStyle = C.mapBarrel; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.mapBarrelBand; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r * 0.62, 0, Math.PI * 2); g.stroke();
      break;
    }
    case 'reactor': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      for (const k of [0.42, 0.3]) { g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * k, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = withAlpha(p.tint ?? '#6E5A3C', 0.9); g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.16, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'engine': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle = C.mapProp;
      for (let i = 0; i < 4; i++) g.fillRect(x + 8, y + 10 + i * ((h - 20) / 4), w - 16, (h - 20) / 8);
      break;
    }
    case 'shield': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * 0.34;
      g.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.closePath(); g.stroke();
      break;
    }
    case 'table': {
      g.fillStyle = C.mapProp; g.strokeStyle = C.mapPropEdge;
      chamferPath(g, x + inset, y + inset, w - inset * 2, h - inset * 2, 6); g.fill(); g.stroke();
      break;
    }
    case 'locker': {
      g.fillStyle = C.mapProp; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      g.beginPath();
      if (w >= h) for (let i = 1; i < p.w; i++) { g.moveTo(x + i * ts, y + 2); g.lineTo(x + i * ts, y + h - 2); }
      else for (let i = 1; i < p.h; i++) { g.moveTo(x + 2, y + i * ts); g.lineTo(x + w - 2, y + i * ts); }
      g.stroke();
      break;
    }
    case 'screen': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle = C.mapGlass; g.fillRect(x + 6, y + 6, w - 12, h - 12);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      break;
    }
    case 'bench': {
      g.fillStyle = C.mapProp; g.fillRect(x + 6, y + 4, w - 12, h - 8);
      break;
    }
    case 'antenna': {
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      break;
    }
    case 'planter': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      for (let i = 0; i < p.w * 2; i++) for (let j = 0; j < p.h; j++) {
        g.fillStyle = (i + j) % 3 === 0 ? C.mapPlantLight : C.mapPlant;
        g.beginPath(); g.arc(x + 10 + i * (ts / 2), y + ts / 2 + j * ts, 6.5, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    case 'window': {
      g.fillStyle = C.mapGlass; g.fillRect(x, y, w, h);
      g.fillStyle = C.mapStar;
      for (let i = 0; i < p.w + p.h; i++) g.fillRect(x + ((hash(i, p.x) % 100) / 100) * w, y + ((hash(p.y, i) % 100) / 100) * h, 1.5, 1.5);
      break;
    }
    case 'door': {
      g.fillStyle = C.mapPropDark; g.fillRect(x, y, w, h);
      g.strokeStyle = C.warn; g.globalAlpha = 0.35; g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < p.h * 2; i++) { g.moveTo(x, y + i * (ts / 2)); g.lineTo(x + w, y + i * (ts / 2) + ts / 2); }
      g.stroke(); g.globalAlpha = 1;
      break;
    }
    case 'emergencyTable':
      break; // 허브 연출에서 원형으로 그린다
    default:
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  }
}

function drawHub(g, map, ts, C) {
  const cx = map.emergency.x * ts, cy = map.emergency.y * ts;
  g.strokeStyle = C.line; g.lineWidth = 2;
  for (const r of [3.4, 5.6, 7.6]) { g.beginPath(); g.arc(cx, cy, r * ts, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = C.accent; g.lineWidth = 3; g.globalAlpha = 0.55;
  g.beginPath(); g.arc(cx, cy, 2.45 * ts, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  // 원형 테이블 + 긴급 버튼
  g.fillStyle = C.mapProp; g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 1.9 * ts, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = C.mapPropDark; g.beginPath(); g.arc(cx, cy, 0.95 * ts, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.accent; g.beginPath(); g.arc(cx, cy, 0.6 * ts, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.accentInk; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 0.42 * ts, 0, Math.PI * 2); g.stroke();
}

function drawMissionPoint(g, o, ts, C) {
  const x = o.x * ts, y = o.y * ts, s = ts * 0.78;
  g.fillStyle = C.mapProp; g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.fillRect(x - s / 2, y - s / 2, s, s); g.strokeRect(x - s / 2, y - s / 2, s, s);
  g.fillStyle = C.mapGlass; g.fillRect(x - s / 2 + 5, y - s / 2 + 5, s - 10, s * 0.35);
  g.fillStyle = C.accent; g.beginPath(); g.arc(x + s / 2 - 7, y + s / 2 - 7, 3.2, 0, Math.PI * 2); g.fill(); // 대기 상태 표시등(정지)
}

/* ───────── 청크 ───────── */

function renderChunk(map, cx, cy, res) {
  const C = colors();
  const ts = map.tileSize;
  const size = CHUNK * ts;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(size * res);
  const g = cv.getContext('2d');
  g.scale(res, res);
  g.translate(-cx * size, -cy * size);
  const tx0 = cx * CHUNK, ty0 = cy * CHUNK;
  const tx1 = Math.min(map.width, tx0 + CHUNK), ty1 = Math.min(map.height, ty0 + CHUNK);
  const code = (x, y) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? TILE_CODE.VOID : map.tileCodes[y * map.width + x]);
  const isFloor = (c) => c === TILE_CODE.ROOM || c === TILE_CODE.HALL || c === TILE_CODE.PROP;

  // 1) 타일
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      const c = code(x, y);
      const px = x * ts, py = y * ts;
      if (c === TILE_CODE.VOID) {
        g.fillStyle = C.void; g.fillRect(px, py, ts, ts);
        if (hash(x, y) % 29 === 0) { g.fillStyle = C.mapStar; g.fillRect(px + (hash(y, x) % ts), py + (hash(x + 7, y) % ts), 1.5, 1.5); }
      } else if (c === TILE_CODE.WALL) {
        // 바닥과 맞닿은 벽 = 어두운 벽, 그 외 = 선체 철판(패널 이음새)
        let nearFloor = false;
        for (let oy = -1; oy <= 1 && !nearFloor; oy++) for (let ox = -1; ox <= 1; ox++) if (isFloor(code(x + ox, y + oy))) { nearFloor = true; break; }
        if (nearFloor) { g.fillStyle = C.mapWall; g.fillRect(px, py, ts, ts); }
        else {
          g.fillStyle = C.mapHull; g.fillRect(px, py, ts, ts);
          g.fillStyle = C.mapHullSeam;
          if (x % 4 === 0) g.fillRect(px, py, 1.5, ts);
          if (y % 3 === 0) g.fillRect(px, py, ts, 1.5);
          if (hash(x, y) % 37 === 0) { g.fillRect(px + ts / 2 - 2, py + ts / 2 - 2, 4, 4); } // 리벳
        }
      } else {
        const inRoom = map.roomGrid[y * map.width + x] >= 0;
        const alt = (x + y) % 2 === 0;
        g.fillStyle = inRoom ? (alt ? C.mapFloorA : C.mapFloorB) : (alt ? C.mapHallA : C.mapHallB);
        g.fillRect(px, py, ts, ts);
      }
    }
  }
  // 벽 윗면 밝은 선(바닥과 맞닿은 변)
  g.fillStyle = C.mapWallEdge;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (code(x, y) !== TILE_CODE.WALL) continue;
      const px = x * ts, py = y * ts;
      if (isFloor(code(x, y + 1))) g.fillRect(px, py + ts - 2, ts, 2);
      if (isFloor(code(x, y - 1))) g.fillRect(px, py, ts, 2);
      if (isFloor(code(x - 1, y))) g.fillRect(px, py, 2, ts);
      if (isFloor(code(x + 1, y))) g.fillRect(px + ts - 2, py, 2, ts);
    }
  }

  // 선체 외곽선(우주와 맞닿은 변)
  g.fillStyle = C.mapHullEdge;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (code(x, y) !== TILE_CODE.WALL) continue;
      const px = x * ts, py = y * ts;
      if (code(x, y + 1) === TILE_CODE.VOID) g.fillRect(px, py + ts - 3, ts, 3);
      if (code(x, y - 1) === TILE_CODE.VOID) g.fillRect(px, py, ts, 3);
      if (code(x - 1, y) === TILE_CODE.VOID) g.fillRect(px, py, 3, ts);
      if (code(x + 1, y) === TILE_CODE.VOID) g.fillRect(px + ts - 3, py, 3, ts);
    }
  }

  const x0 = tx0 * ts - ts * 2, y0 = ty0 * ts - ts * 2, x1 = tx1 * ts + ts * 2, y1 = ty1 * ts + ts * 2;
  const hits = (rx, ry, rw, rh) => rx * ts < x1 && (rx + rw) * ts > x0 && ry * ts < y1 && (ry + rh) * ts > y0;

  // 2) 복도 중앙 안내선
  g.strokeStyle = C.mapGuide; g.lineWidth = 2; g.setLineDash([12, 10]);
  for (const c of map.corridors) {
    if (!hits(c.x, c.y, c.w, c.h)) continue;
    g.beginPath();
    if (c.w >= c.h) { g.moveTo(c.x * ts, (c.y + c.h / 2) * ts); g.lineTo((c.x + c.w) * ts, (c.y + c.h / 2) * ts); }
    else { g.moveTo((c.x + c.w / 2) * ts, c.y * ts); g.lineTo((c.x + c.w / 2) * ts, (c.y + c.h) * ts); }
    g.stroke();
  }
  g.setLineDash([]);

  // 3) 방: 바닥 포인트 라인 + 바닥에 새긴 이름
  for (const r of map.rooms) {
    if (!hits(r.x, r.y, r.w, r.h)) continue;
    g.strokeStyle = withAlpha(r.tint, 0.55); g.lineWidth = 2;
    chamferPath(g, (r.x + 0.75) * ts, (r.y + 0.75) * ts, (r.w - 1.5) * ts, (r.h - 1.5) * ts, Math.max(0, r.cut - 0.4) * ts);
    g.stroke();
    g.fillStyle = C.mapLabel;
    g.font = `700 ${Math.round(ts * 0.62)}px ${C.font}`;
    g.textBaseline = 'top';
    g.fillText(r.name, (r.x + Math.max(1.4, r.cut + 0.6)) * ts, (r.y + 1.25) * ts);
  }
  if (map.rooms.some((r) => r.id === map.hubRoomId && hits(r.x, r.y, r.w, r.h))) drawHub(g, map, ts, C);

  // 4) 소품, 미션 지점
  for (const p of map.props) {
    if (!hits(p.x, p.y, p.w, p.h)) continue;
    const room = map.rooms.find((r) => r.id === p.roomId);
    drawProp(g, { ...p, tint: room?.tint }, ts, C);
  }
  for (const o of map.objects) if (o.type === 'mission' && hits(o.x - 1, o.y - 1, 2, 2)) drawMissionPoint(g, o, ts, C);
  return cv;
}

export function createMapRenderer(map) {
  const cache = new Map(); // key → { cv, res }
  const ts = map.tileSize;
  const size = CHUNK * ts;
  const nx = Math.ceil(map.width / CHUNK), ny = Math.ceil(map.height / CHUNK);

  return {
    /** 카메라 변환이 적용된 상태의 ctx에 보이는 청크만 그린다 */
    draw(g, cam, dpr) {
      const res = Math.min(MAX_CHUNK_RES, cam.scale * dpr);
      const v = visibleWorldRect(cam);
      const cx0 = Math.max(0, Math.floor(v.x / size)), cy0 = Math.max(0, Math.floor(v.y / size));
      const cx1 = Math.min(nx - 1, Math.floor((v.x + v.w) / size)), cy1 = Math.min(ny - 1, Math.floor((v.y + v.h) / size));
      const C = colors();
      g.fillStyle = C.void;
      g.fillRect(v.x, v.y, v.w, v.h);
      const seam = 1 / (cam.scale * dpr); // 청크 사이 이음새 방지
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const key = cx + cy * nx;
          let e = cache.get(key);
          if (!e || Math.abs(e.res - res) > 0.01) {
            e = { cv: renderChunk(map, cx, cy, res), res };
          }
          cache.delete(key); cache.set(key, e); // LRU 갱신
          g.drawImage(e.cv, cx * size, cy * size, size + seam, size + seam);
        }
      }
      while (cache.size > MAX_CHUNKS) cache.delete(cache.keys().next().value);
    },
    clear() { cache.clear(); },
    get cachedChunks() { return cache.size; },
  };
}
