// 맵 렌더 — 16×16 타일 청크를 필요할 때만 오프스크린 캔버스에 그려 캐시(LRU)하고, 보이는 청크만 합성한다.
// 맵 전체를 한 장으로 그리지 않는다(모바일 메모리 보호). 장식은 전부 단색 도형, 그림자·글로우 없음.
import { WORLD, TILE_CODE } from '/shared/constants.js';
import { touchLen } from '/shared/shapes.js';
import { propEllipse } from '/shared/propShapes.js';
import { colors, withAlpha } from './palette.js';
import { visibleWorldRect } from './camera.js';
import { WALL_ITEMS, drawWallItem, placeFloorItems, drawFloorItem, drawTableClutter, placeRoomLabels } from './mapDecor.js';
import { drawVoidTile, drawWallTopTile, drawWallTopDetail, drawLookFace, drawOutdoorFloor, NATURAL_FLOORS, drawCorridorLook, drawOutdoorRoomEdge, drawLookFloor, drawDarkRoomTile, drawLookWall, drawLookProp, drawLookStation, canyonChasm, canyonHub, templeHub, templeTracks } from './mapLooks.js';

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

/** 방 윤곽: 둥근 방(shape 'round')은 타원(곡선 벽 shared/shapes.js와 같은 모양), 아니면 모서리 깎은 팔각형 */
export function roomPath(g, r, x, y, w, h, c) {
  if (r.shape !== 'round') { chamferPath(g, x, y, w, h, c); return; }
  g.beginPath();
  g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
}

/* ───────── 소품 ───────── */

/* ───────── 3/4 시점 공통 ─────────
 * 카메라가 남쪽 위에서 내려다본다. 물체는 "발자국(충돌 타일 영역)" 안에서 위쪽 = 윗면, 아래쪽 d = 정면으로 그린다.
 * ★ 그림이 발자국 밖으로 나가지 않는다 → 보이는 크기 = 막히는 영역(안 보이는 벽·떠 보이는 물건 없음).
 *   발자국 아래에는 접지 그림자 한 줄(3px)만 깐다. */
const SHADE = 0.26; // 접지 그림자 진하기

/** 상자: 윗면 + 정면 + 모서리 광택 + 외곽선. 반환 = 윗면/정면 영역 */
function box3(g, x, y, w, h, d, top, front, C, edge = C.mapPropEdge) {
  d = Math.min(d, h * 0.7);
  g.fillStyle = withAlpha(C.void, SHADE); g.fillRect(x + 3, y + h, w - 6, 3);
  g.fillStyle = front; g.fillRect(x, y + h - d, w, d);
  g.fillStyle = withAlpha(C.void, 0.16); g.fillRect(x, y + h - 3, w, 3); // 정면 아래 어둡게
  g.fillStyle = top; g.fillRect(x, y, w, h - d);
  g.fillStyle = edge; g.fillRect(x + 1, y + h - d - 1, w - 2, 1.5); // 윗면 앞 모서리
  g.fillStyle = withAlpha(C.mapPaper, 0.08); g.fillRect(x + 1, y + 1, w - 2, 2); // 윗면 뒤쪽 반사
  g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
  return { tx: x, ty: y, tw: w, th: h - d, fy: y + h - d, fd: d };
}

/** 세운 원통(탱크·드럼통): 위 타원 + 몸통 + 아래 둥근 바닥. 반환 = 몸통 좌표 */
function cylinder(g, cx, top, bottom, rx, body, topFill, C, rim = C.mapPropEdge) {
  const ry = rx * 0.42;
  g.fillStyle = withAlpha(C.void, SHADE); g.beginPath(); g.ellipse(cx + 2, bottom + 2, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = body; g.beginPath();
  g.moveTo(cx - rx, top); g.lineTo(cx - rx, bottom); g.ellipse(cx, bottom, rx, ry, 0, Math.PI, 0, true); g.lineTo(cx + rx, top); g.closePath(); g.fill();
  // 원통 명암: 왼쪽 밝은 띠 · 오른쪽 어두운 띠
  g.save(); g.clip();
  g.fillStyle = withAlpha(C.mapPaper, 0.14); g.fillRect(cx - rx * 0.72, top, rx * 0.22, bottom - top + ry);
  g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(cx + rx * 0.45, top, rx * 0.6, bottom - top + ry);
  g.restore();
  g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = topFill; g.beginPath(); g.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = rim; g.lineWidth = 1.5; g.stroke();
  return { ry };
}

/** 낮은 받침판 — 둥근 소품이 올라가는 충돌 영역 전체(보이는 영역 = 막히는 영역) */
function drawSolidBase(g, p, ts, C) {
  const e = propEllipse(p); // 둥글게 막는 소품(shared/propShapes.js)은 받침판도 같은 타원
  if (e) {
    const cx = e.cx * ts, cy = e.cy * ts, rx = e.rx * ts - 1, ry = e.ry * ts - 1, d = ts * 0.12;
    g.fillStyle = withAlpha(C.void, SHADE); g.beginPath(); g.ellipse(cx + 2, cy + 3, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.mapWallBase; g.beginPath(); g.ellipse(cx, cy + d / 2, rx, ry - d / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.mapPropDark; g.beginPath(); g.ellipse(cx, cy - d / 2, rx, ry - d / 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = C.mapGuide; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    return;
  }
  box3(g, p.x * ts + 1, p.y * ts + 1, p.w * ts - 2, p.h * ts - 2, ts * 0.14, C.mapPropDark, C.mapWallBase, C, C.mapGuide);
}

function drawProp(g, p, ts, C) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const tint = p.tint ?? '#6E7680';
  g.lineWidth = 2;
  if (drawLookProp(g, p, ts, C, LOOK_HELPERS)) return; // 맵 고유 소품(온실·사막)
  switch (p.kind) {
    case 'console': { // 콘솔: 윗면에 기울어진 화면 + 버튼 줄, 정면에 환기 홈
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.34, C.mapProp, C.mapPropFront, C);
      const sh = Math.max(6, Math.min(b.th - 12, 14)), sw = b.tw - 12;
      g.fillStyle = C.mapInk; g.fillRect(b.tx + 5, b.ty + 4, sw + 2, sh + 2);
      g.fillStyle = C.mapGlass; g.fillRect(b.tx + 6, b.ty + 5, sw, sh);
      g.fillStyle = C.mapScreen; g.globalAlpha = 0.55;
      for (let i = 0; i < Math.min(3, Math.floor(sh / 4)); i++) g.fillRect(b.tx + 8, b.ty + 7 + i * 4, Math.max(4, sw * (0.3 + ((hash(p.x + i, p.y) % 40) / 100))), 1.5);
      g.globalAlpha = 1;
      const bcol = [C.ok, C.accent, C.mapCross, C.mapScreen];
      const by = b.ty + 5 + sh + 3;
      if (by + 3 < b.fy - 1) for (let bx = b.tx + 7, k = 0; bx < b.tx + b.tw - 10; bx += 7, k++) { g.fillStyle = (hash(p.x * 7 + k, p.y) % 3 === 0) ? bcol[k % 4] : C.mapPropDark; g.fillRect(bx, by, 4, 3); }
      g.fillStyle = C.mapPropDark;
      for (let vx = b.tx + 8; vx < b.tx + b.tw - 8; vx += 6) g.fillRect(vx, b.fy + b.fd * 0.35, 3, b.fd * 0.35);
      break;
    }
    case 'crate': { // 나무·플라스틱 상자: 윗면 X 보강 + 모서리 철판, 정면 판자 줄 + 운송 라벨
      const [fill, edge] = p.color === 'blue' ? [C.mapCrateBlue, C.mapCrateBlueEdge] : p.color === 'green' ? [C.mapCrateGreen, C.mapCrateGreenEdge] : [C.mapCrate, C.mapCrateEdge];
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.42, edge, fill, C, withAlpha(C.mapPaper, 0.5));
      g.strokeStyle = withAlpha(C.void, 0.28); g.lineWidth = 2;
      g.beginPath(); g.moveTo(b.tx + 4, b.ty + 4); g.lineTo(b.tx + b.tw - 4, b.ty + b.th - 4); g.moveTo(b.tx + b.tw - 4, b.ty + 4); g.lineTo(b.tx + 4, b.ty + b.th - 4); g.stroke();
      g.fillStyle = C.mapPropDark;
      for (const [cx2, cy2] of [[b.tx + 2, b.ty + 2], [b.tx + b.tw - 7, b.ty + 2], [b.tx + 2, b.fy + b.fd - 7], [b.tx + b.tw - 7, b.fy + b.fd - 7]]) g.fillRect(cx2, cy2, 5, 5);
      g.fillStyle = withAlpha(C.void, 0.2);
      for (let i = 1; i < 3; i++) g.fillRect(b.tx + 2, b.fy + (b.fd * i) / 3, b.tw - 4, 1.5);
      if (w >= ts * 1.5) { g.fillStyle = C.mapPaper; g.fillRect(b.tx + b.tw / 2 - 8, b.fy + 3, 16, b.fd - 7); g.fillStyle = C.mapInk; g.fillRect(b.tx + b.tw / 2 - 6, b.fy + 5, 12, 1.5); g.fillRect(b.tx + b.tw / 2 - 6, b.fy + 8, 7, 1.5); }
      break;
    }
    case 'bed': { // 침대: 낮은 틀 + 매트리스 + 베개 + 앞으로 늘어진 방 색 담요
      const b = box3(g, x + 3, y + 3, w - 6, h - 6, ts * 0.26, C.mapProp, C.mapPropFront, C);
      g.fillStyle = C.mapPropTop; g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, b.th - 3);
      g.fillStyle = C.mapPaper; g.fillRect(b.tx + 6, b.ty + 5, b.tw - 12, Math.min(14, b.th * 0.2));
      g.fillStyle = withAlpha(C.void, 0.15); g.fillRect(b.tx + 6, b.ty + 5 + Math.min(14, b.th * 0.2) - 2, b.tw - 12, 2);
      const by0 = b.ty + b.th * 0.42;
      g.fillStyle = withAlpha(tint, 0.85); g.fillRect(b.tx + 3, by0, b.tw - 6, b.fy - by0 + b.fd * 0.6); // 담요가 정면으로 늘어짐
      g.fillStyle = withAlpha(C.mapPaper, 0.18); g.fillRect(b.tx + 3, by0, b.tw - 6, 3);
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(b.tx + 3, b.fy, b.tw - 6, b.fd * 0.6);
      g.strokeStyle = withAlpha(C.void, 0.25); g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.tx + 7, b.ty + b.th * 0.72); g.lineTo(b.tx + b.tw - 7, b.ty + b.th * 0.66); g.stroke();
      break;
    }
    case 'pipe': { // 바닥 배관: 둥근 명암(위 밝게 · 아래 어둡게) + 플랜지
      const horiz = w >= h;
      const n = Math.max(p.w, p.h);
      if (horiz) {
        const py = y + h / 2 - 5;
        g.fillStyle = withAlpha(C.void, SHADE); g.fillRect(x, py + 10, w, 3);
        g.fillStyle = C.mapGuide; g.fillRect(x, py, w, 10);
        g.fillStyle = C.mapPropEdge; g.fillRect(x, py + 1.5, w, 2);
        g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(x, py + 7, w, 3);
        for (let i = 1; i < n; i += 3) { g.fillStyle = C.mapPropDark; g.fillRect(x + i * ts - 3, py - 3, 6, 16); g.fillStyle = C.mapPropEdge; g.fillRect(x + i * ts - 3, py - 3, 6, 2); }
      } else {
        const px = x + w / 2 - 5;
        g.fillStyle = withAlpha(C.void, SHADE); g.fillRect(px + 10, y, 3, h);
        g.fillStyle = C.mapGuide; g.fillRect(px, y, 10, h);
        g.fillStyle = C.mapPropEdge; g.fillRect(px + 1.5, y, 2, h);
        g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(px + 7, y, 3, h);
        for (let i = 1; i < n; i += 3) { g.fillStyle = C.mapPropDark; g.fillRect(px - 3, y + i * ts - 3, 16, 6); g.fillStyle = C.mapPropEdge; g.fillRect(px - 3, y + i * ts - 3, 16, 2); }
      }
      break;
    }
    case 'tank': { // 유리 탱크: 금속 뚜껑·받침 + 액체(위 수면) + 반사
      drawSolidBase(g, p, ts, C);
      const rx = w / 2 - 6, cx = x + w / 2;
      const top = y + rx * 0.42 + 5, bottom = y + h - rx * 0.42 - ts * 0.2;
      cylinder(g, cx, top, bottom, rx, C.mapGlass, C.mapPropTop, C);
      const lvl = top + (bottom - top) * 0.35;
      g.save(); g.beginPath(); g.moveTo(cx - rx + 3, lvl); g.lineTo(cx - rx + 3, bottom); g.ellipse(cx, bottom, rx - 3, (rx - 3) * 0.42, 0, Math.PI, 0, true); g.lineTo(cx + rx - 3, lvl); g.closePath();
      g.fillStyle = C.mapLiquid; g.globalAlpha = 0.75; g.fill(); g.restore();
      g.fillStyle = C.mapLiquid; g.beginPath(); g.ellipse(cx, lvl, rx - 3, (rx - 3) * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = withAlpha(C.mapPaper, 0.3); g.beginPath(); g.ellipse(cx - rx * 0.2, lvl - 1, rx * 0.4, rx * 0.1, 0, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 3; i++) { g.fillStyle = withAlpha(C.mapPaper, 0.35); g.beginPath(); g.arc(cx - rx * 0.3 + i * rx * 0.28, bottom - (bottom - lvl) * (0.3 + 0.2 * i), 2, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = withAlpha(C.mapPaper, 0.22); g.fillRect(cx - rx * 0.7, top + 6, 3, bottom - top - 6);
      // 뚜껑 위 밸브
      g.fillStyle = C.mapPropDark; g.beginPath(); g.ellipse(cx, top, rx * 0.35, rx * 0.15, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.mapBarrel; g.fillRect(cx - 2, top - 5, 4, 5);
      break;
    }
    case 'plant': { // 화분: 사각 화분(윗면 흙) + 위로 솟은 잎
      const cx = x + w / 2;
      const b = box3(g, cx - ts * 0.3, y + ts * 0.42, ts * 0.6, ts * 0.5, ts * 0.26, C.mapPot, withAlpha(C.mapPot, 1), C);
      g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(b.tx, b.fy, b.tw, b.fd); // 화분 정면은 한 톤 어둡게
      g.fillStyle = C.mapInk; g.fillRect(b.tx + 3, b.ty + 2, b.tw - 6, b.th - 3); // 흙
      g.fillStyle = C.mapPlant;
      for (const [ox, oy, r] of [[-0.17, -0.02, 0.17], [0.16, -0.04, 0.16], [0, -0.2, 0.18], [-0.08, -0.32, 0.11]]) { g.beginPath(); g.arc(cx + ox * ts, y + ts * 0.42 + oy * ts, r * ts, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = C.mapPlantLight;
      g.beginPath(); g.arc(cx - 0.05 * ts, y + ts * 0.18, 0.08 * ts, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx + 0.14 * ts, y + ts * 0.34, 0.06 * ts, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'barrel': { // 드럼통: 원통 + 띠 두 줄 + 뚜껑 마개
      const cx = x + w / 2, rx = w * 0.34;
      const top = y + rx * 0.42 + 4, bottom = y + h - rx * 0.42 - 4;
      cylinder(g, cx, top, bottom, rx, C.mapBarrel, C.mapBarrel, C);
      g.fillStyle = withAlpha(C.mapPaper, 0.15); g.beginPath(); g.ellipse(cx, top, rx, rx * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.mapBarrelBand; g.lineWidth = 2;
      for (const f of [0.35, 0.75]) { const by = top + (bottom - top) * f; g.beginPath(); g.ellipse(cx, by, rx, rx * 0.42, 0, 0, Math.PI); g.stroke(); }
      g.fillStyle = C.mapPropDark; g.beginPath(); g.arc(cx + rx * 0.35, top, 2.4, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'reactor': { // 원자로: 큰 몸체 · 윗면 동심원 노심 · 정면 환기창 + 경고 줄무늬
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.6, C.mapPropDark, C.mapPropFront, C);
      const cx = b.tx + b.tw / 2, cy = b.ty + b.th / 2, r = Math.min(b.tw, b.th) * 0.42;
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
      for (const k of [1, 0.72]) { g.beginPath(); g.ellipse(cx, cy, r * k, r * k * 0.8, 0, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = withAlpha(tint, 0.95); g.beginPath(); g.ellipse(cx, cy, r * 0.42, r * 0.34, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = withAlpha(C.mapPaper, 0.4); g.beginPath(); g.ellipse(cx - r * 0.12, cy - r * 0.1, r * 0.14, r * 0.08, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.beginPath(); g.rect(b.tx + 2, b.fy + b.fd - 8, b.tw - 4, 5); g.clip();
      g.fillStyle = C.mapHazard; for (let i = b.tx - 10; i < b.tx + b.tw; i += 10) { g.beginPath(); g.moveTo(i, b.fy + b.fd - 3); g.lineTo(i + 5, b.fy + b.fd - 3); g.lineTo(i + 10, b.fy + b.fd - 8); g.lineTo(i + 5, b.fy + b.fd - 8); g.fill(); }
      g.restore();
      g.fillStyle = C.mapInk; for (let i = 0; i < 4; i++) g.fillRect(b.tx + 10 + i * ((b.tw - 20) / 4), b.fy + 5, (b.tw - 20) / 4 - 6, b.fd - 18);
      break;
    }
    case 'engine': { // 엔진: 윗면 실린더 줄 · 정면 철망
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.55, C.mapPropDark, C.mapPropFront, C);
      const n = Math.max(2, Math.round(b.th / ts) + 1);
      for (let i = 0; i < n; i++) {
        const cy = b.ty + 6 + i * ((b.th - 12) / n);
        g.fillStyle = C.mapProp; g.fillRect(b.tx + 6, cy, b.tw - 12, (b.th - 12) / n - 4);
        g.fillStyle = C.mapPropEdge; g.fillRect(b.tx + 6, cy, b.tw - 12, 1.5);
      }
      g.fillStyle = C.mapInk; g.fillRect(b.tx + 6, b.fy + 4, b.tw - 12, b.fd - 9);
      g.strokeStyle = C.mapGuide; g.lineWidth = 1;
      g.beginPath(); for (let i = b.tx + 9; i < b.tx + b.tw - 6; i += 5) { g.moveTo(i, b.fy + 5); g.lineTo(i, b.fy + b.fd - 6); } g.stroke();
      g.fillStyle = withAlpha(tint, 0.9); g.fillRect(b.tx + 6, b.fy + 4, 6, 3);
      break;
    }
    case 'shield': { // 방어막 발생기: 윗면 육각 렌즈 · 정면 표시등 줄
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.45, C.mapPropDark, C.mapPropFront, C);
      const cx = b.tx + b.tw / 2, cy = b.ty + b.th / 2, r = Math.min(b.tw, b.th) * 0.38;
      g.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82); }
      g.closePath(); g.fillStyle = withAlpha(tint, 0.35); g.fill(); g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.stroke();
      for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? C.mapScreen : C.mapPropDark; g.fillRect(b.tx + 10 + i * ((b.tw - 20) / 5), b.fy + b.fd / 2 - 2, 5, 4); }
      break;
    }
    case 'table': { // 테이블: 밝은 상판 + 얇은 앞판 + 위에 잡동사니
      const b = box3(g, x + 3, y + 3, w - 6, h - 6, ts * 0.22, C.mapPropTop, C.mapPropFront, C, withAlpha(C.mapPaper, 0.4));
      drawTableClutter(g, p, ts, C, hash(p.x * 31 + 5, p.y * 17 + 3), b);
      break;
    }
    case 'locker': { // 사물함(벽에 붙은 키 큰 장): 윗면은 얇게, 정면 문짝·환기 틈·손잡이·이름표
      const horiz = w >= h;
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, horiz ? h * 0.68 : ts * 0.4, C.mapPropTop, C.mapProp, C);
      const cells = Math.max(p.w, p.h);
      for (let i = 0; i < cells; i++) {
        const lx = horiz ? b.tx + i * ts : b.tx, ly = horiz ? b.fy : b.ty + i * ts, cw = horiz ? ts - (i === cells - 1 ? 4 : 0) : b.tw, ch = horiz ? b.fd : ts;
        if (i) { g.fillStyle = C.mapInk; if (horiz) g.fillRect(lx - 1, b.fy, 2, b.fd); else g.fillRect(b.tx, ly - 1, b.tw, 2); }
        g.fillStyle = C.mapPropDark; for (let k = 0; k < 3; k++) g.fillRect(lx + 6, ly + 4 + k * 3, cw - 12, 1.5);
        g.fillStyle = C.mapPropEdge; g.fillRect(lx + cw - 8, ly + ch / 2 - 2, 3, 6);
        g.fillStyle = hash(p.x + i, p.y) % 3 === 0 ? withAlpha(tint, 0.9) : C.mapPaper; g.fillRect(lx + 6, ly + ch - 7, 8, 3);
      }
      break;
    }
    case 'screen': { // 대형 화면 콘솔: 윗면 유리 + 그래프
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.28, C.mapPropDark, C.mapPropFront, C);
      g.fillStyle = C.mapGlass; g.fillRect(b.tx + 4, b.ty + 4, b.tw - 8, b.th - 7);
      g.strokeStyle = C.mapScreen; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 6; i++) { const gx = b.tx + 7 + ((b.tw - 14) * i) / 6, gy = b.ty + b.th / 2 + Math.sin(i * 1.3 + p.x) * Math.min(5, b.th / 5); g[i ? 'lineTo' : 'moveTo'](gx, gy); }
      g.stroke(); g.globalAlpha = 1;
      g.fillStyle = C.ok; g.fillRect(b.tx + b.tw - 10, b.fy + b.fd / 2 - 1.5, 4, 3);
      break;
    }
    case 'bench': { // 벤치: 낮은 틀 + 방 색 방석(칸)
      const b = box3(g, x + 5, y + 4, w - 10, h - 8, ts * 0.2, C.mapProp, C.mapPropFront, C);
      g.fillStyle = withAlpha(tint, 0.6); g.fillRect(b.tx + 3, b.ty + 3, b.tw - 6, b.th - 4);
      g.fillStyle = withAlpha(C.void, 0.25);
      if (h >= w) for (let i = 1; i < p.h; i++) g.fillRect(b.tx + 3, y + i * ts - 1, b.tw - 6, 2); else for (let i = 1; i < p.w; i++) g.fillRect(x + i * ts - 1, b.ty + 3, 2, b.th - 4);
      break;
    }
    case 'antenna': { // 통신 장비: 상자 + 윗면 접시
      const b = box3(g, x + 3, y + 3, w - 6, h - 6, ts * 0.36, C.mapProp, C.mapPropFront, C);
      const cx = b.tx + b.tw / 2, cy = b.ty + b.th * 0.62;
      g.fillStyle = C.mapPropTop; g.beginPath(); g.ellipse(cx, cy, b.tw * 0.32, b.th * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.stroke();
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 6, cy - b.th * 0.4); g.stroke();
      g.fillStyle = C.mapCross; g.beginPath(); g.arc(cx + 6, cy - b.th * 0.4, 2.2, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 3; i++) { g.fillStyle = i === 0 ? C.ok : C.mapPropDark; g.fillRect(b.tx + 8 + i * 7, b.fy + b.fd / 2 - 1.5, 4, 3); }
      break;
    }
    case 'planter': { // 화단: 흙 상자 + 잎 무더기
      const b = box3(g, x + 2, y + 2, w - 4, h - 4, ts * 0.3, C.mapInk, C.mapPropFront, C);
      for (let i = 0; i < p.w * 2; i++) for (let j = 0; j < p.h; j++) {
        g.fillStyle = (i + j) % 3 === 0 ? C.mapPlantLight : C.mapPlant;
        g.beginPath(); g.arc(b.tx + 8 + i * ((b.tw - 16) / (p.w * 2 - 1)), b.ty + 7 + j * ((b.th - 12) / Math.max(1, p.h - 0.5)), 7, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = withAlpha(C.mapPlant, 0.8); for (let i = 0; i < p.w; i++) g.fillRect(b.tx + 10 + i * ts, b.fy, 4, 5); // 앞으로 늘어진 덩굴
      break;
    }
    case 'window': {
      g.fillStyle = C.mapGlass; g.fillRect(x, y, w, h);
      g.fillStyle = C.mapStar;
      for (let i = 0; i < p.w + p.h; i++) g.fillRect(x + ((hash(i, p.x) % 100) / 100) * w, y + ((hash(p.y, i) % 100) / 100) * h, 1.5, 1.5);
      g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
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
      break; // 허브 연출에서 원통 테이블로 그린다
    default:
      box3(g, x + 3, y + 3, w - 6, h - 6, ts * 0.3, C.mapProp, C.mapPropFront, C);
  }
}

const LOOK_HELPERS = { box3, cylinder, drawSolidBase };

function drawHub(g, map, ts, C) {
  const cx = map.emergency.x * ts, cy = map.emergency.y * ts;
  if (map.look === 'greenhouse') { // 돔 바닥: 분수를 둘러싼 꽃잎 모자이크(디딤돌 12장 + 이끼 고리)
    g.strokeStyle = withAlpha(C.mapFoliage, 0.55); g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, 6.9 * ts, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.save(); g.translate(cx + Math.cos(a) * 4.6 * ts, cy + Math.sin(a) * 4.6 * ts); g.rotate(a);
      g.fillStyle = withAlpha(C.mapPathStone, 0.75); g.beginPath(); g.ellipse(0, 0, 1.05 * ts, 0.42 * ts, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = withAlpha(C.mapFoliageDark, 0.6); g.lineWidth = 1.5; g.stroke();
      g.restore();
      const b = a + Math.PI / 12;
      g.fillStyle = withAlpha([C.mgPetal1, C.mgPetal3, C.mgPetal5][i % 3], 0.8);
      g.beginPath(); g.arc(cx + Math.cos(b) * 6.9 * ts, cy + Math.sin(b) * 6.9 * ts, 0.22 * ts, 0, Math.PI * 2); g.fill();
    }
  } else if (map.look === 'desert') { // 관제 센터 바닥: 모래색 타일에 새긴 8방위 나침반(태양 바늘)
    g.save(); g.translate(cx, cy);
    g.strokeStyle = withAlpha(C.mapRockSeam, 0.7); g.lineWidth = 2;
    for (const r of [4.2, 7.2]) { g.beginPath(); g.arc(0, 0, r * ts, 0, Math.PI * 2); g.stroke(); }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2, long = i % 2 === 0 ? 7 : 5.2;
      g.fillStyle = withAlpha(i % 2 === 0 ? C.mapRockFace : C.mapRockTop, 0.55);
      g.beginPath(); g.moveTo(Math.cos(a) * long * ts, Math.sin(a) * long * ts);
      g.lineTo(Math.cos(a + 0.24) * 2.9 * ts, Math.sin(a + 0.24) * 2.9 * ts); g.lineTo(Math.cos(a - 0.24) * 2.9 * ts, Math.sin(a - 0.24) * 2.9 * ts);
      g.closePath(); g.fill();
    }
    g.fillStyle = withAlpha(C.mgSun, 0.9); // 북쪽 바늘 끝 = 태양 표식
    g.beginPath(); g.arc(0, -7.5 * ts, 0.32 * ts, 0, Math.PI * 2); g.fill();
    g.restore();
  } else if (map.look === 'canyon') { // 메사 관제소: 착륙 육각 표시 + 케이블 방향
    canyonHub(g, map, ts, C);
  } else if (map.look === 'temple') { // 태양 제단: 금 상감 고리·빛살·문양
    templeHub(g, map, ts, C);
  } else {
    g.strokeStyle = C.line; g.lineWidth = 2;
    for (const r of [3.4, 5.6, 7.6]) { g.beginPath(); g.ellipse(cx, cy, r * ts, r * ts, 0, 0, Math.PI * 2); g.stroke(); }
  }
  if (map.look === 'greenhouse') { // 돔 가운데 분수: 돌 테두리 + 물(테이블이 물 위에 선 모양)
    g.fillStyle = C.mapPathStone; g.beginPath(); g.arc(cx, cy, 2.75 * ts, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.mgWaterDeep; g.beginPath(); g.arc(cx, cy, 2.45 * ts, 0, Math.PI * 2); g.fill();
    g.strokeStyle = withAlpha(C.mgWater, 0.7); g.lineWidth = 1.5;
    for (const k of [2.2, 2.0]) { g.beginPath(); g.arc(cx, cy, k * ts, 0, Math.PI * 2); g.stroke(); }
  }
  g.strokeStyle = C.accent; g.lineWidth = 3; g.globalAlpha = 0.55;
  g.beginPath(); g.arc(cx, cy, 2.45 * ts, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  // 테이블 받침판(실제 충돌 영역 4×4) → 원통 테이블(상판 + 둘레 정면) + 긴급 버튼(작은 원통 + 유리 덮개)
  const table = map.props.find((p) => p.kind === 'emergencyTable');
  if (table) drawSolidBase(g, table, ts, C);
  const R = 1.78 * ts, D = 0.34 * ts, ry = R * 0.86, topY = cy - D * 0.6;
  g.fillStyle = withAlpha(C.void, SHADE); g.beginPath(); g.ellipse(cx + 2, topY + D + 3, R, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.mapPropFront; g.beginPath(); g.ellipse(cx, topY + D, R, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(cx - R, topY, R * 2, D);
  g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, topY + D, R, ry, 0, 0, Math.PI); g.stroke();
  g.fillStyle = C.mapProp; g.beginPath(); g.ellipse(cx, topY, R, ry, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.stroke();
  g.strokeStyle = withAlpha(C.void, 0.25); g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, topY, R * 0.82, ry * 0.82, 0, 0, Math.PI * 2); g.stroke();
  // 버튼 받침 + 버튼(위로 솟음)
  const bR = 0.62 * ts, bD = 0.18 * ts;
  g.fillStyle = C.mapPropDark; g.beginPath(); g.ellipse(cx, topY, 0.95 * ts, 0.95 * ts * 0.86, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.mafia; g.beginPath(); g.ellipse(cx, topY - bD + bD, bR, bR * 0.86, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(cx - bR, topY - bD, bR * 2, bD);
  g.fillStyle = withAlpha(C.void, 0.3); g.beginPath(); g.ellipse(cx, topY, bR, bR * 0.86, 0, 0, Math.PI); g.fill();
  g.fillStyle = C.accent; g.beginPath(); g.ellipse(cx, topY - bD, bR, bR * 0.86, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.accentInk; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, topY - bD, bR * 0.7, bR * 0.6, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = withAlpha(C.mapPaper, 0.45); g.beginPath(); g.ellipse(cx - bR * 0.3, topY - bD - bR * 0.3, bR * 0.25, bR * 0.12, -0.3, 0, Math.PI * 2); g.fill();
}

/**
 * 미션 스테이션 — 매 프레임 그린다(상태가 바뀌므로 청크 캐시에 넣지 않음).
 * 모양은 미니게임 유형별로 달라서 한눈에 무슨 미션인지 보인다:
 *   hold = 탱크·밸브 콘솔 · wires = 배선 패널 · switches = 배전반(토글 줄) · levers = 레버 콘솔
 *   calibrate = 반원 계기판 · oxygen = 필터 카트리지 랙(산소 생성실 전용)
 * st.wall(벽걸이: 배선·배전반이 위쪽 벽 바로 아래에 있을 때)이면 위 벽 타일에 걸린 패널로 그린다.
 * status: 'idle'(어둡게 + 작은 불) | 'active'(내 현재 단계: 앰버 느린 깜빡임 + 외곽선) | 'done'(내가 끝낸 단계: --ok 불)
 * ★ 상태는 "나" 기준으로만 정해진다. 다른 사람의 완료 여부는 그리지 않는다.
 */
export function drawStation(g, st, ts, status, time, C = colors()) {
  const x = st.x * ts, y = st.y * ts, s = ts * 0.82, h = s / 2;
  const dim = status === 'idle';
  // 몸체 상자(스테이션 중심 기준): 바닥 콘솔은 타일 안, 벽걸이는 위 벽 타일에 걸쳐 아래로 살짝 나온다
  const bx = -h, bw = s;
  const by = st.wall ? -ts * 1.36 : -h, bh = st.wall ? ts * 1.02 : s;
  g.save();
  g.translate(x, y);
  if (st.wall) { // 벽에서 바닥으로 떨어지는 그림자 한 줄
    g.fillStyle = C.mapDecoDark; g.fillRect(bx + 2, by + bh, bw - 4, 4);
  }
  // 3/4 시점: 바닥 콘솔은 아래 d만큼 정면(어두운 앞판), 벽걸이 패널은 위에 얇은 윗면 + 벽에 드리운 오른쪽 그늘
  const d = st.wall ? 0 : ts * 0.24;
  if (!st.wall) { g.fillStyle = withAlpha(C.void, 0.26); g.fillRect(bx + 3, by + bh, bw - 6, 3); }
  else { g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(bx + bw, by + 3, 3, bh - 3); }
  g.fillStyle = C.mapPropDark; g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.fillRect(bx, by, bw, bh); g.strokeRect(bx, by, bw, bh);
  if (d) {
    g.fillStyle = C.mapPropFront; g.fillRect(bx + 1, by + bh - d, bw - 2, d - 1);
    g.fillStyle = C.mapPropEdge; g.fillRect(bx + 1, by + bh - d - 1, bw - 2, 1.5);
    g.fillStyle = C.mapPropDark; for (let vx = bx + 5; vx < bx + bw - 8; vx += 5) g.fillRect(vx, by + bh - d * 0.62, 2.5, d * 0.32);
  } else {
    g.fillStyle = C.mapPropTop; g.fillRect(bx + 1, by + 1, bw - 2, 2.5);
  }
  g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
  g.lineWidth = 2;
  g.globalAlpha = dim ? 0.6 : 1;
  const ix = bx + 4, iy = by + (st.wall ? 5 : 4), iw = bw - 8, ih = bh - (st.wall ? 9 : 8) - d; // 안쪽(윗면)
  switch (st.type) {
    case 'hold': { // 세로 탱크 + 밸브 바퀴
      g.fillStyle = C.mapGlass; g.fillRect(ix, iy, iw * 0.42, ih);
      g.fillStyle = C.mapLiquid; g.globalAlpha = dim ? 0.45 : 0.85;
      g.fillRect(ix, iy + ih * 0.45, iw * 0.42, ih * 0.55); g.globalAlpha = dim ? 0.6 : 1;
      const vx = ix + iw * 0.74, vy = iy + ih * 0.32, vr = s * 0.17;
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
      g.beginPath(); g.arc(vx, vy, vr, 0, Math.PI * 2); g.moveTo(vx - vr, vy); g.lineTo(vx + vr, vy); g.moveTo(vx, vy - vr); g.lineTo(vx, vy + vr); g.stroke();
      break;
    }
    case 'wires': { // 배선 패널: 양옆 단자 + 엇갈린 색 선 세 가닥
      g.fillStyle = C.mapGlass; g.fillRect(ix, iy, iw, ih * 0.72);
      const wc = [C.wire1, C.wire2, C.wire3];
      g.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        const y0 = iy + 4 + i * (ih * 0.22), y1 = iy + 4 + ((i + 1) % 3) * (ih * 0.22);
        g.strokeStyle = wc[i]; g.beginPath(); g.moveTo(ix + 3, y0); g.bezierCurveTo(ix + iw * 0.5, y0, ix + iw * 0.5, y1, ix + iw - 3, y1); g.stroke();
        g.fillStyle = wc[i]; g.fillRect(ix, y0 - 1.5, 3, 3); g.fillRect(ix + iw - 3, y1 - 1.5, 3, 3);
      }
      if (st.wall) { // 아래로 늘어진 굵은 케이블
        g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
        g.beginPath(); g.moveTo(ix + iw * 0.3, iy + ih * 0.72); g.quadraticCurveTo(ix + iw * 0.35, iy + ih, ix + iw * 0.5, iy + ih * 0.9); g.stroke();
      }
      break;
    }
    case 'switches': { // 배전반: 위 표시등 줄 + 아래 토글 줄(위·아래 번갈아)
      const n = 4, cw = iw / n;
      for (let i = 0; i < n; i++) {
        const cx = ix + cw * (i + 0.5);
        g.fillStyle = i % 3 === 0 ? C.ok : C.text3;
        g.beginPath(); g.arc(cx, iy + 3, 2, 0, Math.PI * 2); g.fill();
        g.fillStyle = C.mapGlass; g.fillRect(cx - cw * 0.28, iy + 8, cw * 0.56, ih - 12);
        const up = (i * 5 + 1) % 3 !== 0;
        g.fillStyle = up ? C.accent : C.mapPropEdge;
        g.fillRect(cx - cw * 0.28 + 1, up ? iy + 9 : iy + 8 + (ih - 12) * 0.52, cw * 0.56 - 2, (ih - 12) * 0.46);
      }
      break;
    }
    case 'levers': { // 레버 콘솔: 세로 홈 3개 + 높이가 다른 손잡이 + 초록 눈금
      const n = 3, cw = iw / n;
      for (let i = 0; i < n; i++) {
        const cx = ix + cw * (i + 0.5);
        g.fillStyle = C.mapGlass; g.fillRect(cx - 2, iy + 2, 4, ih - 4);
        g.fillStyle = C.ok; g.globalAlpha = (dim ? 0.6 : 1) * 0.55; g.fillRect(cx - cw * 0.36, iy + ih * (0.2 + i * 0.18), cw * 0.72, 3); g.globalAlpha = dim ? 0.6 : 1;
        const ky = iy + ih * [0.62, 0.28, 0.5][i];
        g.fillStyle = C.mapPropEdge; g.fillRect(cx - cw * 0.34, ky - 3, cw * 0.68, 6);
        g.fillStyle = C.accent; g.fillRect(cx - cw * 0.34, ky - 3, cw * 0.68, 2);
      }
      break;
    }
    case 'calibrate': { // 반원 계기판 + 초록 구간 + 바늘(내 단계일 땐 천천히 왕복)
      const cx = 0, cy = iy + ih * 0.78, r = iw * 0.44;
      g.lineWidth = 4; g.strokeStyle = C.mapGlass;
      g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.stroke();
      g.strokeStyle = C.ok; g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.55, Math.PI * 1.75); g.stroke();
      const swing = status === 'active' ? 0.5 + 0.5 * Math.sin(time * 2.2) : 0.3;
      const a = Math.PI + swing * Math.PI;
      g.strokeStyle = C.text1; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); g.stroke();
      g.fillStyle = C.accent; g.beginPath(); g.arc(cx, cy, 2.5, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'oxygen': { // 필터 카트리지 랙 2×3 (그을린 칸 둘) + 위쪽 압력 막대
      g.fillStyle = C.mapGlass; g.fillRect(ix, iy, iw, ih * 0.16);
      g.fillStyle = C.mapLiquid; g.fillRect(ix, iy, iw * 0.6, ih * 0.16);
      const cw = iw / 3, chh = (ih * 0.8) / 2;
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const fx = ix + c * cw + 1, fy = iy + ih * 0.22 + r * chh;
        const bad = (r * 3 + c) % 4 === 1;
        g.fillStyle = bad ? C.void : C.mapLiquid; g.globalAlpha = (dim ? 0.6 : 1) * (bad ? 0.9 : 0.55);
        g.fillRect(fx, fy, cw - 2, chh - 2); g.globalAlpha = dim ? 0.6 : 1;
        g.strokeStyle = C.mapPropEdge; g.lineWidth = 1; g.strokeRect(fx, fy, cw - 2, chh - 2);
      }
      break;
    }
    default:
      if (!drawLookStation(g, st, ix, iy, iw, ih, status, time, C, dim)) { g.fillStyle = C.mapGlass; g.fillRect(ix, iy, iw, ih); }
  }
  g.globalAlpha = 1;
  // 상태 표시등 (몸체 오른쪽 아래)
  const lx = bx + bw - 6, ly = by + bh - 6;
  if (status === 'active') {
    const blink = 0.55 + 0.45 * Math.sin(time * Math.PI * 1.25); // 약 1.6초 주기
    g.strokeStyle = C.accent; g.lineWidth = 2; g.globalAlpha = 0.5 + 0.5 * blink;
    g.strokeRect(bx - 3, by - 3, bw + 6, bh + 6);
    g.fillStyle = C.accent; g.globalAlpha = 0.35 + 0.65 * blink;
    g.beginPath(); g.arc(lx, ly, 3.6, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = status === 'done' ? C.ok : C.text3;
    g.beginPath(); g.arc(lx, ly, status === 'done' ? 3.4 : 2.4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}


/* ───────── 방 꾸밈 (표시 전용 — 충돌·시야와 무관, 청크 캐시에 함께 그린다) ─────────
 * 레이아웃 rooms[].deco: { floor, edge?, wall: [...] } · 색은 방 tint(옅게) + 토큰. 전체 지도·미니맵은 그대로 */

/** 바닥 재질 한 타일 */
function drawFloorTile(g, kind, x, y, px, py, ts, tint, C) {
  const h = hash(x * 3 + 1, y * 7 + 5);
  switch (kind) {
    case 'hex': { // 육각 판: 엇갈린 줄
      const cx = px + ts / 2 + (y % 2 ? ts / 2 : 0), cy = py + ts / 2, r = ts * 0.5;
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1.5;
      g.beginPath();
      for (let i = 0; i <= 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9); }
      g.stroke();
      if (h % 5 === 0) { g.fillStyle = withAlpha(tint, 0.12); g.fill(); }
      break;
    }
    case 'grate': { // 철망 그레이팅: 가는 홈 + 판 테두리
      g.fillStyle = C.mapDecoDark;
      for (let i = 4; i < ts; i += 6) g.fillRect(px + i, py + 3, 1.5, ts - 6);
      g.strokeStyle = C.mapDecoLight; g.lineWidth = 1; g.strokeRect(px + 1.5, py + 1.5, ts - 3, ts - 3);
      break;
    }
    case 'tile': { // 큰 타일 + 줄눈, 가끔 방 색 타일
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1.5; g.strokeRect(px + 0.75, py + 0.75, ts - 1.5, ts - 1.5);
      if ((x + y * 3) % 7 === 0) { g.fillStyle = withAlpha(tint, 0.16); g.fillRect(px + 2, py + 2, ts - 4, ts - 4); }
      g.fillStyle = C.mapDecoLight; g.fillRect(px + 3, py + 3, ts * 0.4, 2);
      break;
    }
    case 'carpet': { // 카펫: 방 색 결 + 가는 줄
      g.fillStyle = withAlpha(tint, 0.13); g.fillRect(px, py, ts, ts);
      g.fillStyle = C.mapDecoLight;
      for (let i = 2; i < ts; i += 5) g.fillRect(px, py + i, ts, 1);
      break;
    }
    case 'plate': { // 미끄럼 방지 철판: 엇갈린 짧은 홈
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const ox = px + 8 + i * 16, oy = py + 8 + j * 16, d = (i + j) % 2 ? 1 : -1;
        g.moveTo(ox - 3, oy - 3 * d); g.lineTo(ox + 3, oy + 3 * d);
      }
      g.stroke(); g.lineCap = 'butt';
      break;
    }
    case 'circuit': { // 회로 기판: 가끔 꺾인 선 + 단자
      g.strokeStyle = withAlpha(tint, 0.35); g.lineWidth = 1.5; g.fillStyle = withAlpha(tint, 0.5);
      if (h % 3 === 0) {
        const a = 6 + (h % 20), b = 6 + ((h >> 5) % 20);
        g.beginPath(); g.moveTo(px, py + a); g.lineTo(px + b, py + a); g.lineTo(px + b, py + ts); g.stroke();
        g.beginPath(); g.arc(px + b, py + a, 2, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = C.mapDecoDark; g.fillRect(px, py, ts, 1);
      break;
    }
    case 'lanes': { // 화물칸: 큰 판 + 바닥 노란 통로선(4줄마다)
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1;
      if (x % 2 === 0 && y % 2 === 0) g.strokeRect(px + 0.5, py + 0.5, ts * 2 - 1, ts * 2 - 1);
      if (y % 4 === 0 && x % 2 === 0) { g.fillStyle = C.mapHazard; g.globalAlpha = 0.35; g.fillRect(px + 2, py + ts / 2 - 1.5, ts - 4, 3); g.globalAlpha = 1; }
      break;
    }
    default:
  }
  // 바닥 작은 흔적: 배수구 · 볼트 · 긁힌 자국 (타일 해시로 고정)
  const d = h % 41;
  if (d === 0) { // 배수구
    g.fillStyle = C.mapPropDark; g.beginPath(); g.arc(px + ts / 2, py + ts / 2, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = C.mapGuide; g.lineWidth = 1; g.beginPath(); for (let i = -3; i <= 3; i += 3) { g.moveTo(px + ts / 2 + i, py + ts / 2 - 4); g.lineTo(px + ts / 2 + i, py + ts / 2 + 4); } g.stroke();
  } else if (d === 1 || d === 2) { // 볼트 네 개
    g.fillStyle = C.mapDecoLight;
    for (const [ox, oy] of [[4, 4], [ts - 6, 4], [4, ts - 6], [ts - 6, ts - 6]]) g.fillRect(px + ox, py + oy, 2, 2);
  } else if (d === 3) { // 긁힌 자국
    g.strokeStyle = C.mapDecoDark; g.lineWidth = 1; g.beginPath(); g.moveTo(px + 6, py + 20); g.quadraticCurveTo(px + 16, py + 12, px + 27, py + 16); g.stroke();
  }
}

/** 벽(바닥 위쪽 벽면) 장식 하나 — 타일 (px,py) 안, 아래가 방 바닥 */
function drawWallDeco(g, kind, px, py, ts, tint, C, seed) {
  g.save();
  g.lineWidth = 1.5;
  switch (kind) {
    case 'lamp': { // 벽 조명 + 바닥으로 떨어지는 옅은 빛(평평한 단색)
      g.fillStyle = C.mapPropDark; g.fillRect(px + 6, py + ts - 10, ts - 12, 7);
      g.fillStyle = C.mapLamp; g.fillRect(px + 8, py + ts - 8, ts - 16, 3);
      g.globalAlpha = 0.07; g.beginPath(); g.moveTo(px + 6, py + ts); g.lineTo(px + ts - 6, py + ts); g.lineTo(px + ts + 6, py + ts * 2.2); g.lineTo(px - 6, py + ts * 2.2); g.closePath(); g.fill();
      break;
    }
    case 'screen': { // 벽 모니터: 화면 + 글줄
      g.fillStyle = C.mapPropDark; g.fillRect(px + 3, py + 6, ts - 6, ts - 9);
      g.fillStyle = C.mapScreen; g.globalAlpha = 0.55; g.fillRect(px + 5, py + 8, ts - 10, ts - 14);
      g.globalAlpha = 1; g.fillStyle = C.mapGlass;
      for (let i = 0; i < 3; i++) g.fillRect(px + 8, py + 11 + i * 4, 6 + ((seed >> i) % 10), 1.5);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(px + 3, py + 6, ts - 6, ts - 9);
      break;
    }
    case 'pipe': { // 벽을 따라 지나는 배관 두 줄 + 플랜지
      g.fillStyle = C.mapGuide; g.fillRect(px, py + 10, ts, 5); g.fillRect(px, py + 19, ts, 4);
      g.fillStyle = withAlpha(tint, 0.8); g.fillRect(px + ts - 6, py + 8, 3, 9);
      g.fillStyle = C.mapPropEdge; g.fillRect(px + 4, py + 18, 3, 6);
      break;
    }
    case 'gauge': { // 압력계
      g.fillStyle = C.mapPropDark; g.fillRect(px + 6, py + 6, ts - 12, ts - 10);
      g.fillStyle = C.mapGlass; g.beginPath(); g.arc(px + ts / 2, py + ts / 2 + 2, 8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.mapPropEdge; g.stroke();
      const a = -Math.PI * 0.8 + ((seed % 100) / 100) * Math.PI * 0.9;
      g.strokeStyle = withAlpha(tint, 1); g.lineWidth = 2;
      g.beginPath(); g.moveTo(px + ts / 2, py + ts / 2 + 2); g.lineTo(px + ts / 2 + Math.cos(a) * 6, py + ts / 2 + 2 + Math.sin(a) * 6); g.stroke();
      break;
    }
    case 'vent': { // 환기 그릴
      g.fillStyle = C.mapPropDark; g.fillRect(px + 5, py + 8, ts - 10, ts - 12);
      g.fillStyle = C.mapGuide; for (let i = 0; i < 4; i++) g.fillRect(px + 7, py + 10 + i * 4.5, ts - 14, 2);
      break;
    }
    case 'sign': { // 방 색 표지판 + 줄무늬
      g.fillStyle = withAlpha(tint, 0.85); g.fillRect(px + 4, py + 9, ts - 8, ts - 16);
      g.fillStyle = C.mapPropDark; g.fillRect(px + 7, py + 12, ts - 14, 2); g.fillRect(px + 7, py + 16, (ts - 14) * 0.6, 2);
      break;
    }
    case 'shelf': { // 선반 + 병·화분
      g.fillStyle = C.mapPropEdge; g.fillRect(px + 2, py + ts - 9, ts - 4, 3);
      const cols = [C.mapPlant, withAlpha(tint, 0.9), C.mapScreen, C.mapCrate];
      for (let i = 0; i < 3; i++) { g.fillStyle = cols[(seed + i) % cols.length]; g.fillRect(px + 5 + i * 8, py + ts - 9 - (6 + ((seed >> i) % 5)), 5, 6 + ((seed >> i) % 5)); }
      break;
    }
    case 'window': { // 우주 창: 유리 + 별
      g.fillStyle = C.void; g.fillRect(px + 3, py + 5, ts - 6, ts - 9);
      g.fillStyle = C.mapStar; for (let i = 0; i < 4; i++) g.fillRect(px + 5 + ((seed >> (i * 3)) % (ts - 10)), py + 7 + ((seed >> (i * 2 + 1)) % (ts - 14)), 1.5, 1.5);
      g.strokeStyle = C.mapWallEdge; g.strokeRect(px + 3, py + 5, ts - 6, ts - 9);
      g.beginPath(); g.moveTo(px + ts / 2, py + 5); g.lineTo(px + ts / 2, py + ts - 4); g.stroke();
      break;
    }
    case 'rack': { // 무기·공구 거치대
      g.fillStyle = C.mapPropDark; g.fillRect(px + 3, py + 5, ts - 6, ts - 8);
      g.fillStyle = C.mapPropEdge; for (let i = 0; i < 4; i++) g.fillRect(px + 7 + i * 5.5, py + 8, 2.5, ts - 14);
      g.fillStyle = withAlpha(tint, 0.9); g.fillRect(px + 3, py + 5, ts - 6, 2);
      break;
    }
    case 'cross': { // 의무실 표시
      g.fillStyle = C.mapPropDark; g.fillRect(px + 5, py + 6, ts - 10, ts - 10);
      g.fillStyle = C.mapCross; g.fillRect(px + ts / 2 - 2.5, py + 9, 5, ts - 16); g.fillRect(px + 9, py + ts / 2 - 0.5, ts - 18, 5);
      break;
    }
    case 'cable': { // 늘어진 케이블 묶음
      g.strokeStyle = withAlpha(tint, 0.9); g.lineWidth = 2;
      g.beginPath(); g.moveTo(px, py + 12); g.quadraticCurveTo(px + ts / 2, py + 24, px + ts, py + 12); g.stroke();
      g.strokeStyle = C.mapGuide; g.beginPath(); g.moveTo(px, py + 16); g.quadraticCurveTo(px + ts / 2, py + 27, px + ts, py + 16); g.stroke();
      break;
    }
    default:
      if (drawLookWall(g, kind, px, py, ts, tint, C, seed)) break; // 맵 고유 벽 장식(덩굴·뿌리 …)
      if (WALL_ITEMS.has(kind)) drawWallItem(g, kind, px, py, ts, tint, C, seed); // 생활 소품(mapDecor.js)
  }
  g.restore();
}

/** 청크 안 방 꾸밈: 바닥 색조·재질·벽 쪽 테두리, 위쪽 벽면 장식 */
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };

// 복도 벽 장식 — 첫째가 6칸마다(조명·횃불), 나머지는 가끔
const HALL_WALL = {
  ship: ['lamp', 'pipe', 'vent', 'cable', 'pipe'],
  desert: ['lamp', 'vent'],
  canyon: ['lamp', 'cable', 'gauge'],
  temple: ['torch'],
  greenhouse: ['vine', 'vine'],
};

/** 복도 바닥 디테일(그림만): 우주선 점검 뚜껑·때, 사막 벽에 쌓인 모래, 협곡 수정 조각, 사원 이끼·금, 온실 풀 */
function drawHallDressing(g, map, tx0, ty0, tx1, ty1, ts, code, C, cutAt) {
  const W = TILE_CODE.WALL;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (code(x, y) !== TILE_CODE.HALL || map.roomGrid[y * map.width + x] >= 0 || map.outdoorArr?.[y * map.width + x] || cutAt(x, y)) continue;
      const h = hash(x * 7 + 3, y * 11 + 5);
      const px = x * ts, py = y * ts;
      const wl = code(x - 1, y) === W, wr = code(x + 1, y) === W, wu = code(x, y - 1) === W, wd = code(x, y + 1) === W;
      const byWall = wl || wr || wu || wd;
      switch (map.look) {
        case 'desert':
          if (byWall && h % 3 === 0) { // 벽 밑에 쌓인 모래(벽 쪽으로 붙은 반달)
            g.save(); g.beginPath(); g.rect(px, py, ts, ts); g.clip(); // 벽 위로 넘치지 않게
            g.fillStyle = withAlpha(C.mapSandA, 0.28);
            const ex = wl ? px : wr ? px + ts : px + ts * (0.3 + (h % 5) / 10), ey = wu ? py : wd ? py + ts : py + ts / 2;
            ell(g, ex, ey, ts * (wl || wr ? 0.2 : 0.62), ts * (wl || wr ? 0.62 : 0.18)); g.fill();
            g.restore();
          } else if (h % 31 === 0) { g.fillStyle = withAlpha(C.mapRockFace, 0.7); ell(g, px + 10 + (h % 12), py + 12 + ((h >> 4) % 10), 3, 2); g.fill(); }
          break;
        case 'canyon':
          if (h % 23 === 0) { // 수정 조각 세 개
            for (let i = 0; i < 3; i++) {
              const cx = px + 9 + i * 6 + (h >> (i + 2)) % 4, cy = py + ts * 0.7 - (i % 2) * 3, hh = 6 + (h >> (i * 2)) % 6;
              g.fillStyle = i % 2 ? C.mapAlienPlant : C.mapAlienPlantDark;
              g.beginPath(); g.moveTo(cx - 2.5, cy); g.lineTo(cx, cy - hh); g.lineTo(cx + 2.5, cy); g.closePath(); g.fill();
            }
          }
          break;
        case 'temple':
          if (byWall && h % 3 === 0) { // 벽 밑 이끼
            g.fillStyle = withAlpha(C.mapMoss, 0.6);
            for (let i = 0; i < 3; i++) { const ex = px + 6 + ((h >> (i * 3)) % 20), ey = wu ? py + 4 + i * 2 : wd ? py + ts - 5 - i * 2 : py + 8 + i * 7; ell(g, wl ? px + 4 + i * 2 : wr ? px + ts - 5 - i * 2 : ex, ey, 4, 2.5); g.fill(); }
          } else if (h % 13 === 0) { // 판석 금
            g.strokeStyle = withAlpha(C.void, 0.28); g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(px + 4 + (h % 8), py + 5); g.lineTo(px + 14 + (h % 6), py + 15); g.lineTo(px + 10 + ((h >> 3) % 12), py + ts - 4); g.stroke();
          }
          break;
        case 'greenhouse':
          if (byWall && h % 4 === 0) { // 길가 풀 포기
            g.strokeStyle = C.mapFoliage; g.lineWidth = 1.5;
            const bx = px + 8 + (h % 16), by = wd ? py + ts - 2 : py + ts * 0.6;
            g.beginPath(); for (let i = -2; i <= 2; i++) { g.moveTo(bx, by); g.lineTo(bx + i * 2.5, by - 6 - (i % 2 ? 0 : 3)); } g.stroke();
          }
          break;
        default: // 우주선
          if (h % 29 === 0 && !byWall) { // 점검 뚜껑: 볼트 네 개
            g.fillStyle = withAlpha(C.mapPropDark, 0.55); g.fillRect(px + 6, py + 6, ts - 12, ts - 12);
            g.strokeStyle = C.mapPropEdge; g.lineWidth = 1; g.strokeRect(px + 6.5, py + 6.5, ts - 13, ts - 13);
            g.fillStyle = C.mapHullSeam; for (const [bx, by] of [[9, 9], [ts - 11, 9], [9, ts - 11], [ts - 11, ts - 11]]) g.fillRect(px + bx, py + by, 2, 2);
          }
      }
    }
  }
}

function drawRoomDecor(g, map, tx0, ty0, tx1, ty1, ts, code, C, faceOff, cutAt) {
  const roomAt = (x, y) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? -1 : map.roomGrid[y * map.width + x]);
  const isWallish = (c) => c === TILE_CODE.WALL || c === TILE_CODE.VOID;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      const c = code(x, y);
      const px = x * ts, py = y * ts;
      const ri = roomAt(x, y);
      if (ri >= 0 && c !== TILE_CODE.WALL) {
        const r = map.rooms[ri];
        if (!r.deco) continue;
        g.fillStyle = withAlpha(r.tint, 0.07); g.fillRect(px, py, ts, ts); // 방마다 다른 바닥 색조
        if (!drawLookFloor(g, r.deco.floor, x, y, px, py, ts, r.tint, C)) drawFloorTile(g, r.deco.floor, x, y, px, py, ts, r.tint, C);
        if (r.deco.dark) drawDarkRoomTile(g, x, y, px, py, ts, C);
        // 벽과 맞닿은 바닥 가장자리: 방 색 띠(걸레받이) / 경고 줄무늬
        const sides = r.outdoor || cutAt(x, y) ? [] : [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([ox, oy]) => isWallish(code(x + ox, y + oy))); // 대각선·곡선 칸은 drawCuts가 현을 따라 띠를 그린다
        for (const [ox, oy] of sides) {
          const hz = r.deco.edge === 'hazard';
          const t = hz ? 7 : 4; // 띠 두께
          const bx = ox === 1 ? px + ts - t : px, by = oy === 1 ? py + ts - t : py;
          const bw = ox ? t : ts, bh = oy ? t : ts;
          if (hz) {
            g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
            g.fillStyle = C.mapPropDark; g.fillRect(bx, by, bw, bh);
            g.fillStyle = C.mapHazard; g.globalAlpha = 0.6;
            g.beginPath(); for (let i = -ts; i < ts * 2; i += 10) { g.moveTo(px + i, py); g.lineTo(px + i + 5, py); g.lineTo(px + i + 5 - ts, py + ts); g.lineTo(px + i - ts, py + ts); } g.fill();
            g.restore();
          } else {
            g.fillStyle = withAlpha(r.tint, 0.45); g.fillRect(bx, by, bw, bh);
          }
        }
      } else if (c === TILE_CODE.WALL) {
        // 바로 아래가 방 바닥인 벽 = 정면으로 보이는 벽면 → 장식 (해시로 고정)
        if (faceOff(x, y)) continue; // 비스듬한 벽면에는 걸지 않는다
        const below = roomAt(x, y + 1);
        if (below < 0 && code(x, y + 1) === TILE_CODE.HALL && !map.outdoorArr?.[(y + 1) * map.width + x]) { // 복도 벽: 맵마다 드문드문 조명·배관
          const list = HALL_WALL[map.look] ?? HALL_WALL.ship;
          const h = hash(x * 17 + 5, y * 7 + 1);
          if (x % 6 === 0) drawWallDeco(g, list[0], px, py, ts, C.mapGuide, C, h);
          else if (h % 5 === 0 && list.length > 1) drawWallDeco(g, list[1 + (h >> 4) % (list.length - 1)], px, py, ts, C.mapGuide, C, h);
          continue;
        }
        if (below < 0 || code(x, y + 1) === TILE_CODE.WALL) continue;
        const r = map.rooms[below];
        if (!r.deco?.wall?.length) continue;
        const h = hash(x * 13 + 7, y * 5 + 3);
        if (r.deco.wall.includes('pipe') && h % 2 === 0) drawWallDeco(g, 'pipe', px, py, ts, r.tint, C, h); // 배관은 길게 이어지도록 자주
        else if (h % 5 !== 0) drawWallDeco(g, r.deco.wall[(x + (h >> 4)) % r.deco.wall.length], px, py, ts, r.tint, C, h); // 다섯 중 넷 꼴
      }
    }
  }
}

/* ───────── 3/4 시점 벽 ───────── */
const FACE_TALL = 1.45; // 위 타일도 벽일 때 벽 정면 높이(타일)
const FACE_SHORT = 0.72; // 얇은 벽(위가 바로 바닥)일 때

/** 벽 정면: 위 밝게 → 아래 어둡게, 윗선(벽 윗면 모서리) · 가로 이음새 · 세로 판 이음새 · 걸레받이 · 끝 모서리 */
function drawWallFaces(g, map, tx0, ty0, tx1, ty1, ts, code, C, faceOff) {
  const isWall = (x, y) => code(x, y) === TILE_CODE.WALL;
  const floorish = (cc) => cc === TILE_CODE.ROOM || cc === TILE_CODE.HALL || cc === TILE_CODE.PROP;
  const isFace = (x, y) => isWall(x, y) && floorish(code(x, y + 1));
  const grads = {};
  const gradFor = (hpx) => {
    if (grads[hpx]) return grads[hpx];
    const gr = g.createLinearGradient(0, 0, 0, hpx);
    gr.addColorStop(0, C.mapWallFaceHi); gr.addColorStop(0.45, C.mapWallFace); gr.addColorStop(1, C.mapWallFaceLo);
    return (grads[hpx] = gr);
  };
  // 위 청크로 넘어가는 키 큰 벽도 이어지도록 아래 한 줄 더 본다(캔버스 밖은 잘린다)
  for (let y = ty0; y <= Math.min(map.height - 1, ty1); y++) {
    for (let x = tx0; x < tx1; x++) {
      if (!isFace(x, y) || faceOff(x, y)) continue; // 바로 아래가 대각선·곡선 벽이면 그 벽이 비스듬한 정면을 그린다
      const fh = (isWall(x, y - 1) ? FACE_TALL : FACE_SHORT) * ts;
      const px = x * ts, top = (y + 1) * ts - fh;
      g.save();
      g.translate(px, top);
      g.fillStyle = gradFor(fh); g.fillRect(0, 0, ts, fh);
      const ri = map.roomGrid[(y + 1) * map.width + x];
      if (ri >= 0 && map.rooms[ri]?.tint && !map.rooms[ri].outdoor) { g.fillStyle = withAlpha(map.rooms[ri].tint, 0.1); g.fillRect(0, 0, ts, fh); }
      if (drawLookFace(g, map, x, y, ts, fh, C)) { // 맵 고유 벽면(유리·흙벽돌·바위) — 모서리 그늘만 공통
        for (const [ox] of [[-1], [1]]) {
          if (isFace(x + ox, y) || floorish(code(x + ox, y))) continue;
          g.fillStyle = withAlpha(C.void, ox < 0 ? 0.22 : 0.16); g.fillRect(ox < 0 ? 0 : ts - 4, 0, 4, fh);
        }
        g.restore();
        continue;
      }
      // 윗면 모서리(밝은 선) + 바로 아래 그늘 한 줄
      g.fillStyle = C.mapWallTopEdge; g.fillRect(0, 0, ts, 2);
      g.fillStyle = withAlpha(C.void, 0.18); g.fillRect(0, 2, ts, 2);
      // 가로 이음새 + 세로 판 이음새(3칸마다) + 리벳
      const sy = Math.round(fh * 0.4);
      g.fillStyle = C.mapWallSeam; g.fillRect(0, sy, ts, 1.5);
      g.fillStyle = withAlpha(C.mapPaper, 0.06); g.fillRect(0, sy + 1.5, ts, 1);
      if (x % 3 === 0) { g.fillStyle = C.mapWallSeam; g.fillRect(0, 4, 1.5, fh - 10); }
      if (hash(x, y) % 4 === 0) { g.fillStyle = C.mapWallSeam; g.fillRect(4, sy - 4, 2, 2); g.fillRect(ts - 6, sy - 4, 2, 2); }
      // 걸레받이
      g.fillStyle = C.mapWallBase; g.fillRect(0, fh - 5, ts, 5);
      g.fillStyle = withAlpha(C.mapPaper, 0.08); g.fillRect(0, fh - 6, ts, 1);
      // 정면이 끝나는 곳: 바깥 모서리(옆이 바닥)는 밝은 세로선, 안쪽 모서리(옆벽이 내려옴)는 그늘
      for (const [ox, ex] of [[-1, 0], [1, ts - 2]]) {
        if (isFace(x + ox, y)) continue;
        if (floorish(code(x + ox, y))) { g.fillStyle = withAlpha(C.mapWallTopEdge, 0.7); g.fillRect(ex, 0, 2, fh); }
        else { g.fillStyle = withAlpha(C.void, ox < 0 ? 0.28 : 0.2); g.fillRect(ox < 0 ? 0 : ts - 5, 0, 5, fh); }
      }
      g.restore();
    }
  }
}

/** 접지 그림자 — 빛은 위(북쪽)에서: 벽 정면 아래 바닥이 가장 어둡고, 옆벽 쪽은 옅게 */
function drawWallShadows(g, tx0, ty0, tx1, ty1, ts, code, isFloor, C, cutAt) {
  const isWall = (x, y) => code(x, y) === TILE_CODE.WALL;
  const down = g.createLinearGradient(0, 0, 0, ts * 0.45);
  down.addColorStop(0, withAlpha(C.void, 0.42)); down.addColorStop(1, withAlpha(C.void, 0));
  const side = g.createLinearGradient(0, 0, ts * 0.2, 0);
  side.addColorStop(0, withAlpha(C.void, 0.26)); side.addColorStop(1, withAlpha(C.void, 0));
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (!isFloor(code(x, y)) || cutAt(x, y)) continue; // 대각선·곡선 칸 그림자는 drawCuts가 현을 따라
      const px = x * ts, py = y * ts;
      g.save(); g.translate(px, py);
      if (isWall(x, y - 1)) { g.fillStyle = down; g.fillRect(0, 0, ts, ts * 0.45); }
      if (isWall(x - 1, y)) { g.fillStyle = side; g.fillRect(0, 0, ts * 0.2, ts); }
      if (isWall(x + 1, y)) { g.scale(-1, 1); g.translate(-ts, 0); g.globalAlpha = 0.7; g.fillStyle = side; g.fillRect(0, 0, ts * 0.2, ts); }
      g.restore();
      if (isWall(x, y + 1)) { g.fillStyle = withAlpha(C.void, 0.14); g.fillRect(px, py + ts - 3, ts, 3); }
    }
  }
}

/* ───────── 대각선·곡선 벽 (shared/shapes.js — 서버 판정과 같은 다각형) ─────────
 * 칸은 그리드상 바닥 그대로 두고, 벽 쪽 조각(볼록 다각형)만 벽 윗면으로 덮는다.
 * 벽이 현 위쪽에 있으면(남쪽을 보는 벽) 현을 따라 기울인 벽 정면을 세우고, 그 위 칸의 곧은 벽면은 끈다(faceOff) — 곧은 면과 비스듬한 면이 겹치지 않게. */
function polyPath(g, poly, ts) {
  g.moveTo(poly[0][0] * ts, poly[0][1] * ts);
  for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0] * ts, poly[i][1] * ts);
  g.closePath();
}
function drawCuts(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, C, visCut) {
  const list = [];
  for (let y = Math.max(0, ty0 - 1); y <= Math.min(map.height - 1, ty1 + 1); y++) {
    for (let x = Math.max(0, tx0 - 1); x <= Math.min(map.width - 1, tx1); x++) { const c = visCut(x, y); if (c) list.push(c); }
  }
  if (!list.length) return;
  const solidT = (x, y) => { const t = code(x, y); return t === TILE_CODE.WALL || t === TILE_CODE.VOID || t === TILE_CODE.CHASM; };
  const floorish = (t) => t === TILE_CODE.ROOM || t === TILE_CODE.HALL || t === TILE_CODE.PROP;
  const up = (c) => c.n[1] < -0.05 && (c.b[0] - c.a[0]) * ts > 0.5; // 벽이 현 위쪽 → 비스듬한 벽 정면
  // 현을 따라 기울인 좌표: 지역 (u, v) → u ∈ [0, ts]가 현의 a → b, v는 세로 그대로
  const shear = (c, oy) => {
    const ax = c.a[0] * ts, ay = c.a[1] * ts, bx = c.b[0] * ts, by = c.b[1] * ts;
    g.transform((bx - ax) / ts, (by - ay) / ts, 0, 1, ax, ay + oy);
  };
  const chord = (c) => { g.beginPath(); g.moveTo(c.a[0] * ts, c.a[1] * ts); g.lineTo(c.b[0] * ts, c.b[1] * ts); };
  const roomOf = (c) => { const ri = map.roomGrid[c.y * map.width + c.x]; return ri >= 0 ? map.rooms[ri] : null; };
  const down = g.createLinearGradient(0, 0, 0, ts * 0.45);
  down.addColorStop(0, withAlpha(C.void, 0.42)); down.addColorStop(1, withAlpha(C.void, 0));

  // ① 바닥 쪽: 방 색 띠(걸레받이) · 접지 그림자 — 그 칸의 바닥 부분(+ 아래 바닥 칸)에만
  for (const c of list) {
    const r = roomOf(c);
    g.save();
    g.beginPath(); g.rect(c.x * ts, c.y * ts, ts, ts); polyPath(g, c.poly, ts);
    if (up(c) && floorish(code(c.x, c.y + 1)) && !visCut(c.x, c.y + 1)) g.rect(c.x * ts, (c.y + 1) * ts, ts, ts);
    g.clip('evenodd');
    if (r?.deco && !r.outdoor) { g.strokeStyle = withAlpha(r.tint, 0.45); g.lineWidth = 8; chord(c); g.stroke(); }
    g.strokeStyle = withAlpha(C.void, 0.16); g.lineWidth = 6; chord(c); g.stroke();
    if (up(c)) { g.save(); shear(c, 0); g.fillStyle = down; g.fillRect(0, 0, ts, ts * 0.45); g.restore(); }
    g.restore();
  }
  // ② 벽 쪽 조각 = 벽 윗면
  for (const c of list) {
    g.save(); g.beginPath(); polyPath(g, c.poly, ts); g.clip();
    drawTile(c.x, c.y, TILE_CODE.WALL, c.x, c.y, true);
    g.restore();
  }
  // ③ 경계: 남쪽을 보는 쪽은 기울인 벽 정면, 나머지는 벽 윗면 모서리 선
  const grads = {};
  for (const c of list) {
    if (!up(c)) { g.strokeStyle = C.mapWallEdge; g.lineWidth = 2; chord(c); g.stroke(); continue; }
    const thin = solidT(c.x, c.y - 1) && floorish(code(c.x, c.y - 2)) && !visCut(c.x, c.y - 2);
    const fh = (thin ? FACE_SHORT : FACE_TALL) * ts;
    g.save();
    // 벽(막힌 칸 + 벽 조각) 안에서만 — 정면이 위쪽 바닥을 덮지 않게
    g.beginPath();
    for (let y = c.y - 3; y <= c.y; y++) {
      for (let x = c.x - 1; x <= c.x + 1; x++) {
        if (code(x, y) === TILE_CODE.WALL) g.rect(x * ts, y * ts, ts, ts);
        else { const o = visCut(x, y); if (o) polyPath(g, o.poly, ts); }
      }
    }
    g.clip();
    shear(c, -fh);
    const gr = grads[fh] ?? (grads[fh] = (() => {
      const q = g.createLinearGradient(0, 0, 0, fh);
      q.addColorStop(0, C.mapWallFaceHi); q.addColorStop(0.45, C.mapWallFace); q.addColorStop(1, C.mapWallFaceLo);
      return q;
    })());
    g.fillStyle = gr; g.fillRect(0, 0, ts, fh);
    const r = roomOf(c);
    if (r?.tint && !r.outdoor) { g.fillStyle = withAlpha(r.tint, 0.1); g.fillRect(0, 0, ts, fh); }
    if (!drawLookFace(g, map, c.x, c.y - 1, ts, fh, C)) {
      g.fillStyle = C.mapWallTopEdge; g.fillRect(0, 0, ts, 2);
      g.fillStyle = withAlpha(C.void, 0.18); g.fillRect(0, 2, ts, 2);
      const sy = Math.round(fh * 0.4);
      g.fillStyle = C.mapWallSeam; g.fillRect(0, sy, ts, 1.5);
      g.fillStyle = withAlpha(C.mapPaper, 0.06); g.fillRect(0, sy + 1.5, ts, 1);
      g.fillStyle = C.mapWallBase; g.fillRect(0, fh - 5, ts, 5);
      g.fillStyle = withAlpha(C.mapPaper, 0.08); g.fillRect(0, fh - 6, ts, 1);
    }
    g.restore();
  }
}

/* ───────── 바깥 윤곽 계단 → 곧은 대각선 (그림만, 아무도 못 가는 바깥 쪽이라 판정과 무관) ─────────
 * 벽 ↔ 바깥(void) 경계에서 바깥 모서리가 45° 계단으로 2칸 이상 이어지면, 그 칸들을 대각선으로 정확히 반씩 잘라 한 줄로 잇는다.
 * (예전 반 칸 깎기는 톱니가 됐다.) 곧은 벽 정면이 있는 칸·선체 다각형이 맡은 칸은 건드리지 않는다. */
function drawOuterChamfer(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, C, keep, done) {
  const V = TILE_CODE.VOID, W = TILE_CODE.WALL;
  const corner = (x, y, sx, sy) => code(x, y) === W && !keep(x, y, sy)
    && code(x + sx, y) === V && code(x, y + sy) === V && code(x + sx, y + sy) === V
    && code(x - sx, y) !== V && code(x, y - sy) !== V;
  for (let y = ty0 - 1; y <= ty1; y++) {
    for (let x = tx0 - 1; x <= tx1; x++) {
      for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
        if (!corner(x, y, sx, sy)) continue;
        if (!corner(x + sx, y - sy, sx, sy) && !corner(x - sx, y + sy, sx, sy)) continue; // 계단으로 이어질 때만
        const cx = (x + (sx > 0 ? 1 : 0)) * ts, cy = (y + (sy > 0 ? 1 : 0)) * ts;
        const ax = cx - sx * ts, ay = cy, bx = cx, by = cy - sy * ts;
        g.save(); g.beginPath(); g.moveTo(cx, cy); g.lineTo(ax, ay); g.lineTo(bx, by); g.closePath(); g.clip();
        drawTile(x, y, V, x, y, true);
        g.restore();
        g.strokeStyle = C.mapHullEdge; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        done.add(`${x},${y},${sx},0`); done.add(`${x},${y},0,${sy}`);
      }
    }
  }
}

/* ───────── 선체 윤곽 = 레이아웃 hull 다각형 그대로 (우주선·온실·사막) ─────────
 * 아무도 못 가는 선체 철판(바닥과 먼 벽) ↔ 바깥(void) 경계만 다각형으로 다시 칠한다 — 바닥 옆 벽(판정이 있는 곳)은 건드리지 않는다. */
function drawHullPolygon(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, hullTile, C) {
  const pts = map.hull;
  const hullPath = () => { g.beginPath(); pts.forEach(([hx, hy], i) => (i ? g.lineTo(hx * ts, hy * ts) : g.moveTo(hx * ts, hy * ts))); g.closePath(); };
  const tiles = (want) => {
    const out = [];
    for (let y = Math.max(0, ty0 - 1); y <= Math.min(map.height - 1, ty1); y++) for (let x = Math.max(0, tx0 - 1); x <= Math.min(map.width - 1, tx1); x++) if (hullTile(x, y) === want) out.push([x, y]);
    return out;
  };
  const plate = tiles('plate'), space = tiles('space');
  if (!plate.length || !space.length) return;
  const clipTo = (list) => { g.beginPath(); for (const [x, y] of list) g.rect(x * ts, y * ts, ts, ts); g.clip(); };
  // 철판 칸 중 다각형 밖 → 바깥
  g.save(); clipTo(plate);
  g.beginPath(); g.rect(tx0 * ts - ts * 2, ty0 * ts - ts * 2, (tx1 - tx0 + 4) * ts, (ty1 - ty0 + 4) * ts);
  pts.forEach(([hx, hy], i) => (i ? g.lineTo(hx * ts, hy * ts) : g.moveTo(hx * ts, hy * ts))); g.closePath();
  g.clip('evenodd');
  for (const [x, y] of plate) drawTile(x, y, TILE_CODE.VOID, x, y, true);
  g.restore();
  // 바깥 칸 중 다각형 안 → 철판
  g.save(); clipTo(space); hullPath(); g.clip();
  for (const [x, y] of space) drawTile(x, y, TILE_CODE.WALL, x, y, true);
  g.restore();
  // 윤곽선
  g.save(); clipTo([...plate, ...space]); hullPath();
  g.strokeStyle = C.mapHullEdge; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  g.restore();
}
/* ───────── 지붕·선체 구조물(그림만) ───────── */
// 바닥에서 2칸 이상 떨어진 두꺼운 벽 덩어리 위에 맵마다 구조물을 얹는다 — 충돌·시야와 무관, 맵마다 한 번 결정적으로 배치
const ROOF_KINDS = {
  ship: [['hatch', 2, 2], ['radiator', 3, 2], ['viewport', 2, 1], ['pipes', 4, 1]],
  desert: [['solarpanel', 3, 2], ['acunit', 2, 2], ['skylight', 2, 1], ['skylight', 3, 1]], // 평평한 지붕 것만 — 방 안 소품(만질 수 있는 것)과 헷갈리지 않게
};
function placeRoofs(map) {
  const kinds = ROOF_KINDS[map.look];
  if (!kinds) return [];
  const W = map.width, H = map.height, codes = map.tileCodes;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? TILE_CODE.VOID : codes[y * W + x]);
  const floorish = (c) => c === TILE_CODE.ROOM || c === TILE_CODE.HALL || c === TILE_CODE.PROP;
  const deep = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== TILE_CODE.WALL) continue;
    if (map.inHullArr && !map.inHullArr[y * W + x]) continue; // 사막 바위·바깥은 제외
    let ok = true;
    for (let oy = -2; oy <= 3 && ok; oy++) for (let ox = -2; ox <= 2; ox++) { const c = at(x + ox, y + oy); if (floorish(c) || c === TILE_CODE.VOID) { ok = false; break; } }
    if (ok) deep[y * W + x] = 1;
  }
  const used = new Uint8Array(W * H);
  const out = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const h = hash(x * 31 + 7, y * 17 + 3);
      if (h % (map.look === 'desert' ? 19 : 9) !== 0) continue; // 드문드문
      const [kind, w, hh] = kinds[(h >>> 5) % kinds.length];
      let fits = true;
      for (let oy = -1; oy <= hh && fits; oy++) for (let ox = -1; ox <= w; ox++) {
        const xx = x + ox, yy = y + oy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) { fits = false; break; }
        const inside = ox >= 0 && oy >= 0 && ox < w && oy < hh;
        if (used[yy * W + xx] || (inside && !deep[yy * W + xx])) { fits = false; break; }
      }
      if (!fits) continue;
      for (let oy = -1; oy <= hh; oy++) for (let ox = -1; ox <= w; ox++) used[(y + oy) * W + x + ox] = 1;
      out.push({ kind, x, y, w, h: hh, seed: h });
    }
  }
  return out;
}
function drawRoof(g, r, ts, C) {
  const x = r.x * ts, y = r.y * ts, w = r.w * ts, h = r.h * ts;
  g.save(); g.globalAlpha = 0.78; // 배경으로 읽히게 살짝 흐리게
  switch (r.kind) {
    case 'acunit': { // 지붕 냉방기: 낮은 상자 + 둥근 팬 + 날개
      g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(x + 6, y + 9, w - 9, h - 10);
      g.fillStyle = C.mapPropDark; g.fillRect(x + 4, y + 5, w - 8, h - 10);
      g.fillStyle = C.mapProp; g.fillRect(x + 4, y + 5, w - 8, 3);
      const cx = x + w / 2, cy = y + h / 2 + 1, rr = Math.min(w, h) * 0.3;
      g.fillStyle = withAlpha(C.void, 0.4); circleAt(g, cx, cy, rr); g.fill();
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
      g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.09 + (r.seed % 7) / 3; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rr * 0.9, cy + Math.sin(a) * rr * 0.9); } g.stroke();
      circleAt(g, cx, cy, rr); g.stroke();
      break;
    }
    case 'hatch': { // 원형 점검 해치: 판 + 테 + 손잡이 바퀴 + 볼트
      const cx = x + w / 2, cy = y + h / 2, rr = Math.min(w, h) * 0.36;
      g.fillStyle = withAlpha(C.void, 0.25); circleAt(g, cx + 2, cy + 3, rr + 3); g.fill();
      g.fillStyle = C.mapPropDark; circleAt(g, cx, cy, rr + 3); g.fill();
      g.fillStyle = C.mapProp; circleAt(g, cx, cy, rr); g.fill();
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; circleAt(g, cx, cy, rr * 0.55); g.stroke();
      g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rr * 0.55, cy + Math.sin(a) * rr * 0.55); } g.stroke();
      g.fillStyle = C.mapHullSeam; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillRect(cx + Math.cos(a) * (rr + 0.5) - 1.5, cy + Math.sin(a) * (rr + 0.5) - 1.5, 3, 3); }
      break;
    }
    case 'radiator': { // 방열판: 가는 핀 줄 + 양끝 받침
      g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(x + 6, y + 8, w - 8, h - 8);
      g.fillStyle = C.mapPropDark; g.fillRect(x + 4, y + 5, w - 8, h - 10);
      for (let i = 0; x + 8 + i * 6 < x + w - 8; i++) { g.fillStyle = i % 2 ? C.mapPropTop : C.mapProp; g.fillRect(x + 8 + i * 6, y + 8, 3, h - 16); }
      g.fillStyle = C.mapPropEdge; g.fillRect(x + 4, y + 5, w - 8, 2); g.fillRect(x + 4, y + h - 7, w - 8, 2);
      break;
    }
    case 'viewport': { // 바깥이 보이는 창: 둥근 틀 + 별
      g.fillStyle = C.mapPropEdge; roundRectPath(g, x + 3, y + 5, w - 6, h - 10, 6); g.fill();
      g.fillStyle = C.void; roundRectPath(g, x + 6, y + 8, w - 12, h - 16, 4); g.fill();
      g.fillStyle = C.mapStar; for (let i = 0; i < 4; i++) g.fillRect(x + 10 + ((r.seed >> (i * 3)) % (w - 22)), y + 10 + ((r.seed >> (i * 2 + 1)) % Math.max(1, h - 22)), 1.5, 1.5);
      g.fillStyle = withAlpha(C.mapGlass, 0.25); g.fillRect(x + 8, y + 9, (w - 16) * 0.35, 2);
      break;
    }
    case 'pipes': { // 선체를 따라 지나는 굵은 배관 두 줄 + 플랜지
      g.fillStyle = withAlpha(C.void, 0.22); g.fillRect(x, y + 12, w, 12);
      g.fillStyle = C.mapGuide; g.fillRect(x, y + 6, w, 7); g.fillRect(x, y + 17, w, 5);
      g.fillStyle = withAlpha(C.mapPaper, 0.12); g.fillRect(x, y + 6, w, 2);
      g.fillStyle = C.mapPropEdge; for (let i = 1; i < r.w; i++) { g.fillRect(x + i * ts - 2, y + 4, 4, 11); g.fillRect(x + i * ts + 6, y + 15, 3, 9); }
      break;
    }
    case 'skylight': { // 지붕 채광창: 유리 + 틀 + 반사
      g.fillStyle = C.mapPropDark; g.fillRect(x + 3, y + 5, w - 6, h - 10);
      g.fillStyle = withAlpha(C.mapGlass, 0.5); g.fillRect(x + 6, y + 8, w - 12, h - 16);
      g.fillStyle = C.mapPropDark; g.fillRect(x + w / 2 - 1, y + 8, 2, h - 16);
      g.fillStyle = withAlpha(C.mapPaper, 0.35); g.fillRect(x + 8, y + 10, (w - 16) * 0.3, 1.5);
      break;
    }
    default: drawProp(g, { kind: r.kind, x: r.x + 0.1, y: r.y + 0.1, w: r.w - 0.2, h: r.h - 0.2, tint: C.mapGuide }, ts, C); // 맵 소품 그림 그대로(태양광)
  }
  g.restore();
}
const circleAt = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
function roundRectPath(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* ───────── 청크 ───────── */

/** 대각선 벽이 있는 방(방 색 안쪽 선을 그 대각선에 맞춘다) */
function diagRooms(map) {
  const out = new Set();
  for (const c of map.grid?.shapes?.cuts.values() ?? []) if (c.kind === 'diag') { const ri = map.roomGrid[c.y * map.width + c.x]; if (ri >= 0) out.add(ri); }
  return out;
}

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
  const cutsMap = map.grid?.shapes?.cuts;
  const visCut = (x, y) => { // 대각선·곡선 벽 칸 — 소품 칸도 벽 조각을 먼저 깔고 소품을 위에 얹는다(대각선이 끊기지 않게)
    if (!cutsMap || x < 0 || y < 0 || x >= map.width || y >= map.height) return undefined;
    return cutsMap.get(y * map.width + x);
  };
  const cutAt = (x, y) => !!visCut(x, y);
  const touches = (x, y, side, min = 0.3) => { const c = visCut(x, y); return !!c && touchLen(c.poly, x, y, side) > min; };
  const faceOff = (x, y) => code(x, y) === TILE_CODE.WALL && touches(x, y + 1, 0, 0.5);
  const naturalAt = (x, y) => {
    const ri = map.roomGrid[y * map.width + x];
    if (ri < 0) return map.look === 'greenhouse' || map.look === 'temple'; // 온실 복도 = 흙길 · 사원 회랑 = 판석
    return NATURAL_FLOORS.has(map.rooms[ri]?.deco?.floor);
  };

  // 1) 타일
  const nearFloorAt = (x, y) => {
    for (let oy = -1; oy <= 2; oy++) for (let ox = -1; ox <= 1; ox++) if (isFloor(code(x + ox, y + oy))) return true;
    return false;
  };
  const drawTile = (x, y, c, sx = x, sy = y, detail = false) => { // (sx, sy) = 방·바깥 판단에 쓸 칸(모서리 메우기용) · detail = 넘치는 꾸밈까지
    const px = x * ts, py = y * ts;
    if (c === TILE_CODE.VOID) {
      drawVoidTile(g, map, x, y, px, py, ts, C);
      if (detail) drawVoidTile(g, map, x, y, px, py, ts, C, true);
    } else if (c === TILE_CODE.CHASM) { // 협곡 낭떠러지(지나갈 수 없고 시야는 열림)
      canyonChasm(g, map, x, y, px, py, ts, C);
    } else if (c === TILE_CODE.WALL) {
      // 바닥과 맞닿은 벽 = 벽 윗면(3/4 시점에서 위에서 보이는 두께), 그 외 = 선체 철판(패널 이음새)
      const nearFloor = nearFloorAt(x, y);
      if (drawWallTopTile(g, map, x, y, px, py, ts, nearFloor, C)) { if (detail) drawWallTopDetail(g, map, x, y, px, py, ts, nearFloor, C); } else if (nearFloor) {
        g.fillStyle = C.mapWallTop; g.fillRect(px, py, ts, ts);
        g.fillStyle = C.mapHullSeam; if (hash(x, y) % 5 === 0) g.fillRect(px + 4, py + ts / 2, ts - 8, 1.5);
      } else {
        g.fillStyle = C.mapHull; g.fillRect(px, py, ts, ts);
        g.fillStyle = C.mapHullSeam;
        if (x % 4 === 0) g.fillRect(px, py, 1.5, ts);
        if (y % 3 === 0) g.fillRect(px, py, ts, 1.5);
        if (hash(x, y) % 37 === 0) { g.fillRect(px + ts / 2 - 2, py + ts / 2 - 2, 4, 4); } // 리벳
      }
    } else if (map.outdoorArr?.[sy * map.width + sx]) { // 사막 바깥 = 모래밭
      drawOutdoorFloor(g, map, x, y, px, py, ts, map.roomGrid[sy * map.width + sx] >= 0, C);
    } else if (naturalAt(sx, sy)) { // 흙·이끼·판석·데크 방, 온실 흙길: 체커·베벨 없이 한 톤
      const inRoom = map.roomGrid[sy * map.width + sx] >= 0;
      g.fillStyle = inRoom ? C.mapFloorA : C.mapHallA; g.fillRect(px, py, ts + 1, ts + 1);
      if (!inRoom) { const hh = hash(x, y); g.fillStyle = withAlpha(C.mapPathStone, 0.18); if (hh % 4 === 0) { g.beginPath(); g.arc(px + (hh % 26) + 3, py + ((hh >> 5) % 26) + 3, 1.6, 0, Math.PI * 2); g.fill(); } }
    } else {
      const inRoom = map.roomGrid[sy * map.width + sx] >= 0;
      const alt = (x + y) % 2 === 0;
      g.fillStyle = inRoom ? (alt ? C.mapFloorA : C.mapFloorB) : (alt ? C.mapHallA : C.mapHallB);
      g.fillRect(px, py, ts, ts);
      // 바닥 판 베벨: 위·왼쪽 밝게, 아래·오른쪽 어둡게 → 판이 한 장씩 깔린 느낌
      g.fillStyle = C.mapDecoLight; g.fillRect(px, py, ts, 1.5); g.fillRect(px, py, 1.5, ts);
      g.fillStyle = C.mapDecoDark; g.fillRect(px, py + ts - 1.5, ts, 1.5); g.fillRect(px + ts - 1.5, py, 1.5, ts);
    }
  };
  for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) drawTile(x, y, code(x, y));
  // 1-0) 바깥 땅 얼룩(온실·사막)은 바탕을 다 깐 뒤에 — 바깥 칸 안으로만 잘라 칸 경계에서 네모나게 끊기지 않게
  if (map.look === 'greenhouse' || map.look === 'desert') {
    g.save(); g.beginPath();
    let any = false;
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) if (code(x, y) === TILE_CODE.VOID) { g.rect(x * ts, y * ts, ts, ts); any = true; }
    if (any) {
      g.clip();
      for (let y = ty0 - 1; y <= ty1; y++) for (let x = tx0 - 1; x <= tx1; x++) if (code(x, y) === TILE_CODE.VOID) drawVoidTile(g, map, x, y, x * ts, y * ts, ts, C, true);
    }
    g.restore();
  }
  if (map.look === 'greenhouse') { // 덤불 잎 덩이도 같은 방식(벽 칸 안으로만)
    g.save(); g.beginPath();
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) if (code(x, y) === TILE_CODE.WALL) g.rect(x * ts, y * ts, ts, ts);
    g.clip();
    for (let y = ty0 - 1; y <= ty1; y++) for (let x = tx0 - 1; x <= tx1; x++) if (code(x, y) === TILE_CODE.WALL) drawWallTopDetail(g, map, x, y, x * ts, y * ts, ts, nearFloorAt(x, y), C);
    g.restore();
  }
  // 1-0b) 선체 윤곽(우주선·온실·사막): 칸 계단 대신 레이아웃 hull 다각형 그대로
  if (map.hull && map.inHullArr) {
    const hullTile = (x, y) => {
      if (nearFloorAt(x, y)) return null;
      const c = code(x, y);
      if (c === TILE_CODE.WALL && map.inHullArr[y * map.width + x]) return 'plate';
      if (c === TILE_CODE.VOID) return 'space';
      return null;
    };
    map._hullTile = hullTile;
    drawHullPolygon(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, hullTile, C);
  }
  // 1-1) 벽 정면(3/4 시점): 바닥 바로 위 벽 타일 = 남쪽을 보는 벽면. 위 타일도 벽이면 그 타일 아래쪽까지 올라가 키가 크다
  drawWallFaces(g, map, tx0, ty0, tx1, ty1, ts, code, C, faceOff);
  // 1-2) 방 꾸밈 (바닥 재질·색조·벽면 장식) — 레이아웃 deco
  drawRoomDecor(g, map, tx0, ty0, tx1, ty1, ts, code, C, faceOff, cutAt);
  // 1-3) 접지 그림자: 벽 정면 아래 바닥 · 옆벽 쪽 바닥
  drawWallShadows(g, tx0, ty0, tx1, ty1, ts, code, isFloor, C, cutAt);
  // 1-4) 대각선·곡선 벽(판정 있음 — shared/shapes.js): 필요한 곳(45° 계단 3칸 이상 · 둥근 방)만
  drawCuts(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, C, visCut);
  // 1-5) 바깥 윤곽 계단 → 대각선(그림만)
  const chamfered = new Set();
  const keepCell = (x, y, sy) => map._hullTile?.(x, y) === 'plate' // 선체 다각형이 맡음
    || (sy < 0 && isFloor(code(x, y + 1)) && !faceOff(x, y)); // 곧은 벽 정면이 서 있는 칸
  drawOuterChamfer(g, map, tx0, ty0, tx1, ty1, ts, code, drawTile, C, keepCell, chamfered);

  // 벽 윗면 밝은 선(바닥과 맞닿은 변)
  g.fillStyle = C.mapWallEdge;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (code(x, y) !== TILE_CODE.WALL) continue;
      const px = x * ts, py = y * ts;
      // (아래가 바닥인 쪽은 벽 정면이 따로 그린다 · 대각선·곡선 칸 벽 조각과 맞닿은 변은 그 조각의 현이 모서리)
      if (isFloor(code(x, y - 1)) && !touches(x, y - 1, 2)) g.fillRect(px, py, ts, 2);
      if (isFloor(code(x - 1, y)) && !touches(x - 1, y, 1)) g.fillRect(px, py, 2, ts);
      if (isFloor(code(x + 1, y)) && !touches(x + 1, y, 3)) g.fillRect(px + ts - 2, py, 2, ts);
    }
  }

  // 선체 외곽선(우주와 맞닿은 변)
  g.fillStyle = C.mapHullEdge;
  for (let y = ty0; y < ty1; y++) {
    for (let x = tx0; x < tx1; x++) {
      if (code(x, y) !== TILE_CODE.WALL) continue;
      const px = x * ts, py = y * ts;
      const hullDone = (nx, ny) => (map._hullTile?.(x, y) === 'plate' && map._hullTile(nx, ny) === 'space') // 다각형으로 이미 그림
        || chamfered.has(`${x},${y},${nx - x},${ny - y}`); // 대각선으로 잘라 냄
      if (hullDone(x, y + 1) || hullDone(x, y - 1) || hullDone(x - 1, y) || hullDone(x + 1, y)) {
        if (code(x, y + 1) === TILE_CODE.VOID && !hullDone(x, y + 1)) g.fillRect(px, py + ts - 3, ts, 3);
        if (code(x, y - 1) === TILE_CODE.VOID && !hullDone(x, y - 1)) g.fillRect(px, py, ts, 3);
        if (code(x - 1, y) === TILE_CODE.VOID && !hullDone(x - 1, y)) g.fillRect(px, py, 3, ts);
        if (code(x + 1, y) === TILE_CODE.VOID && !hullDone(x + 1, y)) g.fillRect(px + ts - 3, py, 3, ts);
        continue;
      }
      if (code(x, y + 1) === TILE_CODE.VOID) g.fillRect(px, py + ts - 3, ts, 3);
      if (code(x, y - 1) === TILE_CODE.VOID) g.fillRect(px, py, ts, 3);
      if (code(x - 1, y) === TILE_CODE.VOID) g.fillRect(px, py, 3, ts);
      if (code(x + 1, y) === TILE_CODE.VOID) g.fillRect(px + ts - 3, py, 3, ts);
    }
  }

  const x0 = tx0 * ts - ts * 2, y0 = ty0 * ts - ts * 2, x1 = tx1 * ts + ts * 2, y1 = ty1 * ts + ts * 2;
  const hits = (rx, ry, rw, rh) => rx * ts < x1 && (rx + rw) * ts > x0 && ry * ts < y1 && (ry + rh) * ts > y0;

  // 2) 복도 중앙 안내선
  for (const c of map.corridors) { // 맵 고유 길 표시(디딤돌·바퀴 자국) — 아니면 아래 점선
    if (hits(c.x, c.y, c.w, c.h)) c._look = drawCorridorLook(g, map, c, ts, C);
  }
  g.strokeStyle = C.mapGuide; g.lineWidth = 2; g.setLineDash([12, 10]);
  for (const c of map.corridors) {
    if (!hits(c.x, c.y, c.w, c.h) || c._look) continue;
    g.beginPath();
    if (c.w >= c.h) { g.moveTo(c.x * ts, (c.y + c.h / 2) * ts); g.lineTo((c.x + c.w) * ts, (c.y + c.h / 2) * ts); }
    else { g.moveTo((c.x + c.w / 2) * ts, c.y * ts); g.lineTo((c.x + c.w / 2) * ts, (c.y + c.h) * ts); }
    g.stroke();
  }
  g.setLineDash([]);

  // 1-6) 지붕·선체 구조물
  map._roofs ??= placeRoofs(map);
  for (const r of map._roofs) if (hits(r.x, r.y, r.w, r.h)) drawRoof(g, r, ts, C);

  // 2-0) 복도 바닥 디테일
  drawHallDressing(g, map, tx0, ty0, tx1, ty1, ts, code, C, cutAt);

  // 2-1) 사원: 굴러오는 돌이 지나는 닳은 홈 · 돌문 · 끝 돌무더기
  if (map.look === 'temple') templeTracks(g, map, ts, C, hits);

  // 2-2) 바닥 생활 소품 (레이아웃 deco.items — 상호작용 물건과 겹치면 placeFloorItems가 뺀다)
  map._floorItems ??= placeFloorItems(map);
  for (const it of map._floorItems) if (hits(it.x, it.y, it.w, it.h)) drawFloorItem(g, it, ts, C);

  // 3) 방: 바닥 포인트 라인
  for (const r of map.rooms) {
    if (!hits(r.x, r.y, r.w, r.h)) continue;
    if (r.outdoor) { drawOutdoorRoomEdge(g, r, ts, C); continue; }
    g.strokeStyle = withAlpha(r.tint, 0.55); g.lineWidth = 2;
    // 벽에서 0.75칸 안쪽 선 — 둥근 방은 곡선 벽 타원, 대각선으로 깎인 방은 그 대각선과 나란히(현 X+Y = cut+1에서 0.75칸)
    const ri = map.rooms.indexOf(r), k = r.shape === 'round' ? map.grid?.shapes?.roundK.get(r.index ?? ri) : null;
    if (k) {
      g.beginPath(); g.ellipse(k.cx * ts, k.cy * ts, Math.max(0.5, k.rx - 0.75) * ts, Math.max(0.5, k.ry - 0.75) * ts, 0, 0, Math.PI * 2);
    } else {
      map._diagRooms ??= diagRooms(map);
      const cc = map._diagRooms.has(ri) ? r.cut + 0.56 : Math.max(0, r.cut - 0.4);
      roomPath(g, r, (r.x + 0.75) * ts, (r.y + 0.75) * ts, (r.w - 1.5) * ts, (r.h - 1.5) * ts, cc * ts);
    }
    g.stroke();
  }
  if (map.rooms.some((r) => r.id === map.hubRoomId && hits(r.x, r.y, r.w, r.h))) drawHub(g, map, ts, C);

  // 4) 소품 (미션 스테이션은 상태가 바뀌므로 drawStation으로 매 프레임)
  for (const p of map.props) {
    if (!hits(p.x, p.y, p.w, p.h)) continue;
    const room = map.rooms.find((r) => r.id === p.roomId);
    drawProp(g, { ...p, tint: room?.tint }, ts, C);
  }
  // 5) 바닥에 새긴 방 이름 — 소품 위에 (침대·상자에 가려지지 않게)
  g.fillStyle = C.mapLabel;
  g.font = `700 ${Math.round(ts * 0.62)}px ${C.font}`;
  g.textBaseline = 'top';
  map._labels ??= placeRoomLabels(map, (t) => g.measureText(t).width / ts);
  for (const r of map.rooms) {
    if (!hits(r.x, r.y, r.w, r.h)) continue;
    const at = map._labels[r.id];
    g.fillText(r.name, at.x * ts, (at.y + 0.2) * ts);
  }
  return cv;
}

export function createMapRenderer(map) {
  const cache = new Map(); // key → { cv, res }
  let lastColors = null;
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
      if (C !== lastColors) { cache.clear(); lastColors = C; } // 맵 색(look)이 바뀌면 다시 그린다
      g.fillStyle = C.mapVoid || C.void;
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
