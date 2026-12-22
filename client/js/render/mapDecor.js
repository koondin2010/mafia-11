// 맵 생활 소품 — 표시 전용(충돌·시야·검증과 무관). 청크 캐시에 함께 그려 프레임 비용이 없다.
//  - drawWallItem: 위쪽 벽면에 거는 물건(시계·포스터·소화기·게시판·스위치·달력·커피머신·성도·공구판·인터폰·구급함·옷걸이·클립보드)
//  - drawFloorItem: 바닥에 놓인 낮은 물건(러그·케이블·배수구·서류·컵·공구함·쟁반·의자·링거대·휴지통·고깔·양동이·헬멧·산소통·카트·팔레트 …)
//  - placeFloorItems: 레이아웃 rooms[].deco.items([kind, x, y, w?, h?], 방 기준 타일) → 절대 좌표.
//    미션 지점·벤트·고체 소품·기둥과 겹치거나 바닥 밖이면 건너뛴다(그래서 레이아웃을 고쳐도 상호작용 물건을 가리지 않는다).
// 색은 전부 토큰(palette.js colors()) + 방 tint. 그림자·글로우 없음(바닥에 닿는 옅은 접지선만).
import { TILE_CODE } from '/shared/constants.js';
import { withAlpha } from './palette.js';
import { LOOK_ITEM_SIZE, LOOK_FLAT, drawLookItem } from './mapLooks.js';

const TAU = Math.PI * 2;
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

/** 바닥에 닿는 옅은 접지선(물건이 떠 보이지 않게) */
function contact(g, x, y, w, C) {
  g.fillStyle = C.mapDecoDark; g.fillRect(x, y, w, 2);
}

/* ───────── 위쪽 벽면 물건 (타일 px,py · 아래 변이 바닥) ───────── */

export const WALL_ITEMS = new Set(['clock', 'poster', 'extinguisher', 'board', 'switch', 'calendar', 'coffee', 'chart', 'tools', 'intercom', 'firstaid', 'suits', 'clipboard', 'vending']);

export function drawWallItem(g, kind, px, py, ts, tint, C, seed) {
  g.save();
  g.lineWidth = 1.5;
  const cx = px + ts / 2;
  switch (kind) {
    case 'clock': { // 둥근 벽시계(바늘 위치는 칸마다 고정)
      circle(g, cx, py + ts / 2, ts * 0.32); g.fillStyle = C.mapPropDark; g.fill();
      circle(g, cx, py + ts / 2, ts * 0.27); g.fillStyle = C.mapPaper; g.fill();
      g.strokeStyle = C.mapPropDark; g.lineWidth = 1;
      for (let i = 0; i < 12; i += 3) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(cx + Math.cos(a) * ts * 0.22, py + ts / 2 + Math.sin(a) * ts * 0.22); g.lineTo(cx + Math.cos(a) * ts * 0.26, py + ts / 2 + Math.sin(a) * ts * 0.26); g.stroke(); }
      const hA = ((seed % 12) / 12) * TAU - Math.PI / 2, mA = (((seed >> 4) % 60) / 60) * TAU - Math.PI / 2;
      g.lineWidth = 2; g.beginPath(); g.moveTo(cx, py + ts / 2); g.lineTo(cx + Math.cos(hA) * ts * 0.13, py + ts / 2 + Math.sin(hA) * ts * 0.13); g.stroke();
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, py + ts / 2); g.lineTo(cx + Math.cos(mA) * ts * 0.21, py + ts / 2 + Math.sin(mA) * ts * 0.21); g.stroke();
      g.fillStyle = C.mapCross; circle(g, cx, py + ts / 2, 1.6); g.fill();
      break;
    }
    case 'poster': { // 포스터: 방 색 띠 + 행성 + 글줄 (오리지널 그림)
      const x = px + 5, y = py + 4, w = ts - 10, h = ts - 8;
      g.fillStyle = C.mapPaper; g.fillRect(x, y, w, h);
      g.fillStyle = C.mapInk; g.fillRect(x + 1.5, y + 1.5, w - 3, h * 0.58);
      g.fillStyle = withAlpha(tint, 0.95); circle(g, x + w * 0.62, y + h * 0.3, w * 0.22); g.fill();
      g.strokeStyle = C.mapPaper; g.lineWidth = 1; g.beginPath(); g.ellipse(x + w * 0.62, y + h * 0.3, w * 0.34, w * 0.09, -0.3, 0, TAU); g.stroke();
      g.fillStyle = C.mapStar; g.fillRect(x + 4, y + 4, 1.5, 1.5); g.fillRect(x + 7, y + h * 0.45, 1.5, 1.5);
      g.fillStyle = C.mapInk; g.fillRect(x + 3, y + h * 0.68, w - 6, 2); g.fillRect(x + 3, y + h * 0.82, (w - 6) * 0.6, 1.5);
      break;
    }
    case 'extinguisher': { // 소화기: 벽 브래킷 + 빨간 몸통 + 호스
      g.fillStyle = C.mapPropEdge; g.fillRect(cx - 7, py + 9, 14, 2);
      rrect(g, cx - 4.5, py + 7, 9, ts - 10, 3); g.fillStyle = C.mapBarrel; g.fill();
      g.fillStyle = C.mapPropDark; g.fillRect(cx - 3, py + 4, 6, 4);
      g.fillStyle = C.mapPaper; g.fillRect(cx - 3, py + ts * 0.5, 6, 5);
      g.strokeStyle = C.mapPropDark; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + 3, py + 6); g.quadraticCurveTo(cx + 10, py + 10, cx + 7, py + ts - 6); g.stroke();
      break;
    }
    case 'board': { // 게시판: 코르크 + 메모지 + 핀
      g.fillStyle = C.mapPot; g.fillRect(px + 2, py + 5, ts - 4, ts - 10);
      g.strokeStyle = C.mapPropDark; g.strokeRect(px + 2, py + 5, ts - 4, ts - 10);
      const notes = [[5, 8, 9, 8], [16, 7, 10, 7], [8, 17, 8, 7], [19, 16, 8, 9]];
      notes.forEach(([nx, ny, nw, nh], i) => {
        g.fillStyle = (seed + i) % 4 === 0 ? withAlpha(tint, 0.9) : C.mapPaper;
        g.fillRect(px + nx, py + ny, nw, nh);
        g.fillStyle = i % 2 ? C.mapCross : C.mapHazard; g.fillRect(px + nx + nw / 2 - 1, py + ny - 1, 2, 2);
      });
      break;
    }
    case 'switch': { // 조명 스위치 + 콘센트
      g.fillStyle = C.mapPaper; g.globalAlpha = 0.85;
      g.fillRect(px + 7, py + ts - 17, 7, 11); g.fillRect(px + 18, py + ts - 15, 8, 8); g.globalAlpha = 1;
      g.fillStyle = C.mapPropDark; g.fillRect(px + 9.5, py + ts - 15, 2, 4);
      g.fillRect(px + 20, py + ts - 13, 1.5, 3); g.fillRect(px + 23, py + ts - 13, 1.5, 3);
      break;
    }
    case 'calendar': { // 달력: 방 색 머리 + 칸
      g.fillStyle = C.mapPaper; g.fillRect(px + 7, py + 5, ts - 14, ts - 10);
      g.fillStyle = withAlpha(tint, 0.95); g.fillRect(px + 7, py + 5, ts - 14, 5);
      g.fillStyle = C.mapInk;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.fillRect(px + 9 + c * 4, py + 13 + r * 4, 2, 2);
      g.strokeStyle = C.mapCross; g.lineWidth = 1; g.strokeRect(px + 8.5 + ((seed >> 2) % 4) * 4, py + 12.5 + ((seed >> 5) % 3) * 4, 3, 3);
      break;
    }
    case 'coffee': { // 커피 머신: 몸체 + 버튼 + 컵
      g.fillStyle = C.mapPropDark; g.fillRect(px + 5, py + 3, ts - 10, ts - 6);
      g.fillStyle = withAlpha(tint, 0.85); g.fillRect(px + 5, py + 3, ts - 10, 4);
      g.fillStyle = C.mapGlass; g.fillRect(px + 8, py + 10, ts - 16, 6);
      g.fillStyle = C.ok; g.fillRect(px + ts - 11, py + 11, 2, 2);
      g.fillStyle = C.mapInk; g.fillRect(px + 9, py + ts - 11, ts - 18, 6);
      g.fillStyle = C.mapPaper; g.fillRect(px + ts / 2 - 3, py + ts - 10, 6, 6);
      g.fillStyle = C.mapPot; g.fillRect(px + ts / 2 - 2, py + ts - 9, 4, 1.5);
      break;
    }
    case 'chart': { // 성도: 어두운 판에 별과 항로 선
      g.fillStyle = C.void; g.fillRect(px + 2, py + 4, ts - 4, ts - 8);
      g.strokeStyle = C.mapWallEdge; g.strokeRect(px + 2, py + 4, ts - 4, ts - 8);
      const pts = [0, 1, 2, 3, 4].map((i) => [px + 5 + ((seed >> (i * 3)) % (ts - 10)), py + 7 + ((seed >> (i * 2 + 1)) % (ts - 14))]);
      g.strokeStyle = withAlpha(tint, 0.7); g.lineWidth = 1; g.beginPath();
      pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke();
      g.fillStyle = C.mapScreen; pts.forEach(([x, y]) => g.fillRect(x - 1, y - 1, 2, 2));
      break;
    }
    case 'tools': { // 공구판: 타공판 + 렌치·망치·드라이버 실루엣
      g.fillStyle = C.mapPropDark; g.fillRect(px + 2, py + 4, ts - 4, ts - 8);
      g.fillStyle = C.mapDecoLight; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) g.fillRect(px + 5 + i * 5, py + 7 + j * 5, 1, 1);
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(px + 8, py + 9); g.lineTo(px + 8, py + ts - 8); g.stroke(); // 렌치 자루
      g.beginPath(); g.arc(px + 8, py + 9, 2.6, Math.PI * 0.2, Math.PI * 1.8); g.stroke();
      g.fillStyle = withAlpha(tint, 0.95); g.fillRect(px + 14, py + 8, 8, 4); g.fillStyle = C.mapPot; g.fillRect(px + 17, py + 12, 2, ts - 20); // 망치
      g.fillStyle = C.mapHazard; g.fillRect(px + 25, py + 8, 2.5, 7); g.fillStyle = C.mapPropEdge; g.fillRect(px + 25.6, py + 15, 1.3, 7); // 드라이버
      break;
    }
    case 'intercom': { // 인터폰: 스피커 그릴 + 버튼
      g.fillStyle = C.mapPropDark; g.fillRect(px + 9, py + 6, ts - 18, ts - 11);
      g.fillStyle = C.mapGuide; for (let i = 0; i < 3; i++) g.fillRect(px + 11, py + 9 + i * 3, ts - 22, 1.5);
      g.fillStyle = withAlpha(tint, 0.95); circle(g, cx, py + ts - 10, 2.4); g.fill();
      break;
    }
    case 'firstaid': { // 구급함
      g.fillStyle = C.mapPaper; g.fillRect(px + 6, py + 7, ts - 12, ts - 13);
      g.fillStyle = C.mapCross; g.fillRect(cx - 1.5, py + 10, 3, ts - 19); g.fillRect(cx - 5, py + ts / 2 - 1.5 + 0.5, 10, 3);
      g.fillStyle = C.mapPropEdge; g.fillRect(px + 6, py + 7, ts - 12, 2);
      break;
    }
    case 'suits': { // 옷걸이에 걸린 우주복 두 벌 (헬멧 + 몸통 실루엣)
      g.fillStyle = C.mapPropEdge; g.fillRect(px + 2, py + 5, ts - 4, 2);
      for (const ox of [9, 23]) {
        g.fillStyle = C.mapPaper; g.globalAlpha = 0.9; rrect(g, px + ox - 5, py + 13, 10, ts - 16, 3); g.fill(); g.globalAlpha = 1;
        circle(g, px + ox, py + 11, 4.2); g.fillStyle = C.mapPaper; g.fill();
        g.fillStyle = C.mapGlass; g.fillRect(px + ox - 2.6, py + 9.5, 5.2, 3);
        g.fillStyle = withAlpha(tint, 0.95); g.fillRect(px + ox - 5, py + ts - 9, 10, 2);
      }
      break;
    }
    case 'clipboard': { // 클립보드
      g.fillStyle = C.mapPot; g.fillRect(px + 9, py + 6, ts - 18, ts - 10);
      g.fillStyle = C.mapPaper; g.fillRect(px + 10.5, py + 9, ts - 21, ts - 14);
      g.fillStyle = C.mapPropEdge; g.fillRect(cx - 3, py + 5, 6, 3);
      g.fillStyle = C.mapInk; for (let i = 0; i < 4; i++) g.fillRect(px + 12, py + 12 + i * 3.5, 6 + ((seed >> i) % 4), 1.2);
      break;
    }
    case 'vending': { // 자판기 윗부분: 칸마다 다른 색 깡통
      g.fillStyle = C.mapPropDark; g.fillRect(px + 2, py + 2, ts - 4, ts - 3);
      g.fillStyle = C.mapGlass; g.fillRect(px + 4, py + 4, ts - 12, ts - 8);
      const cans = [C.mapBarrel, C.mapCrateBlue, C.mapPlant, C.mapHazard];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { g.fillStyle = cans[(r + c + seed) % 4]; g.fillRect(px + 6 + c * 5.5, py + 6 + r * 7, 3.5, 5); }
      g.fillStyle = withAlpha(tint, 0.95); g.fillRect(px + ts - 7, py + 6, 3, 8);
      break;
    }
    default:
  }
  g.restore();
}

/* ───────── 바닥 물건 ───────── */

/** 기본 크기(타일). 레이아웃에서 w,h를 주면 그것을 쓴다 */
const FLOOR_SIZE = {
  rug: [3, 2], cables: [3, 1], drain: [1, 1], papers: [1, 1], mug: [1, 1], toolbox: [1, 1], tray: [1, 1], chair: [1, 1],
  stool: [1, 1], ivstand: [1, 1], bin: [1, 1], cone: [1, 1], bucket: [1, 1], helmet: [1, 1], bottles: [1, 1], cart: [2, 1],
  pallet: [2, 2], spill: [1, 1], mat: [2, 1], books: [1, 1], boots: [1, 1], hose: [2, 2], seat: [1, 1], tape: [3, 1], scale: [1, 1],
};

Object.assign(FLOOR_SIZE, LOOK_ITEM_SIZE); // 온실·사막 고유 바닥 소품
const FLAT = new Set(['rug', 'tape', 'mat', 'spill', 'cables', ...LOOK_FLAT]);

/** deco.items → [{kind,x,y,w,h,seed}] (절대 타일). 상호작용 물건·고체와 겹치면 뺀다 */
export function placeFloorItems(map) {
  const out = [];
  const busy = new Set();
  const solid = new Set();
  for (const p of map.props ?? []) if (p.solid) for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) solid.add(`${p.x + i},${p.y + j}`);
  const mark = (x, y, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) busy.add(`${x + i},${y + j}`); };
  for (const s of map.stations ?? []) mark(Math.floor(s.x), Math.floor(s.y));
  for (const o of map.objects ?? []) if (o.x != null) mark(Math.floor(o.x), Math.floor(o.y));
  for (const v of map.vents ?? []) mark(Math.floor(v.x), Math.floor(v.y));
  for (const p of map.props ?? []) if (p.solid || p.kind === 'window' || p.kind === 'door') mark(p.x, p.y, p.w, p.h);
  const codeAt = (x, y) => (x >= 0 && y >= 0 && x < map.width && y < map.height ? map.tileCodes[y * map.width + x] : TILE_CODE.VOID);
  const cuts = map.grid?.shapes?.cuts; // 대각선·곡선 벽 칸에는 바닥 소품을 놓지 않는다(벽에 반쯤 묻힘)
  const cutAt = (x, y) => !!cuts?.has(y * map.width + x);
  for (const r of map.rooms) {
    for (const it of r.deco?.items ?? []) {
      const [kind, rx, ry, w0, h0] = it;
      const [dw, dh] = FLOOR_SIZE[kind] ?? [1, 1];
      const w = w0 ?? dw, h = h0 ?? dh, x = r.x + rx, y = r.y + ry;
      const flat = FLAT.has(kind); // 납작한 것(러그·테이프 …)은 소품 밑에 깔려도 된다 — 바닥이기만 하면 됨
      let ok = true;
      for (let j = 0; j < h && ok; j++) for (let i = 0; i < w && ok; i++) {
        const c = codeAt(x + i, y + j);
        if (cutAt(x + i, y + j) || (flat ? (c !== TILE_CODE.ROOM && c !== TILE_CODE.PROP) : (c !== TILE_CODE.ROOM || busy.has(`${x + i},${y + j}`)))) ok = false;
      }
      if (!ok) continue;
      // 의자는 옆에 붙은 테이블·콘솔 반대쪽에 등받이
      let back;
      if (kind === 'chair' || kind === 'seat') back = solid.has(`${x + 1},${y}`) ? 2 : solid.has(`${x - 1},${y}`) ? 3 : solid.has(`${x},${y + 1}`) ? 0 : solid.has(`${x},${y - 1}`) ? 1 : undefined;
      out.push({ kind, x, y, w, h, back, flat, roomId: r.id, tint: r.tint, seed: (x * 73856093) ^ (y * 19349663) });
    }
  }
  return out;
}

export function drawFloorItem(g, it, ts, C) {
  const x = it.x * ts, y = it.y * ts, w = it.w * ts, h = it.h * ts, tint = it.tint, seed = Math.abs(it.seed);
  const cx = x + w / 2, cy = y + h / 2;
  g.save();
  g.lineWidth = 1.5;
  if (drawLookItem(g, it, ts, C)) { g.restore(); return; }
  switch (it.kind) {
    case 'rug': { // 러그: 방 색 + 테두리 무늬 + 술
      g.fillStyle = withAlpha(tint, 0.16); g.fillRect(x + 4, y + 4, w - 8, h - 8);
      g.strokeStyle = withAlpha(tint, 0.5); g.lineWidth = 2; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
      g.lineWidth = 1; g.strokeRect(x + 12, y + 12, w - 24, h - 24);
      g.fillStyle = withAlpha(tint, 0.45);
      for (let i = x + 8; i < x + w - 6; i += 5) { g.fillRect(i, y + 1, 1.5, 3); g.fillRect(i, y + h - 4, 1.5, 3); }
      g.beginPath(); g.moveTo(cx, cy - 6); g.lineTo(cx + 9, cy); g.lineTo(cx, cy + 6); g.lineTo(cx - 9, cy); g.closePath(); g.fill();
      break;
    }
    case 'cables': { // 바닥을 가로지르는 케이블 묶음
      const cols = [withAlpha(tint, 0.85), C.mapInk, C.mapGuide];
      cols.forEach((col, i) => {
        g.strokeStyle = col; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(x, cy - 4 + i * 4);
        g.bezierCurveTo(x + w * 0.3, cy - 10 + i * 5 + (seed % 5), x + w * 0.7, cy + 8 - i * 3, x + w, cy - 3 + i * 4); g.stroke();
      });
      g.fillStyle = C.mapPropDark; g.fillRect(x + w * 0.45, cy - 7, 6, 14);
      break;
    }
    case 'drain': { // 배수구
      circle(g, cx, cy, ts * 0.3); g.fillStyle = C.mapPropDark; g.fill();
      g.strokeStyle = C.mapGuide; g.stroke();
      g.fillStyle = C.mapGuide; for (let i = -2; i <= 2; i++) g.fillRect(cx - ts * 0.2, cy + i * 3.5 - 0.75, ts * 0.4, 1.5);
      break;
    }
    case 'papers': { // 흩어진 서류
      [[-6, -4, 0.3], [3, 1, -0.4], [-2, 5, 0.1]].forEach(([ox, oy, a], i) => {
        g.save(); g.translate(cx + ox, cy + oy); g.rotate(a);
        g.fillStyle = C.mapPaper; g.globalAlpha = 0.92; g.fillRect(-6, -7.5, 12, 15); g.globalAlpha = 1;
        g.fillStyle = C.mapInk; for (let k = 0; k < 3; k++) g.fillRect(-4, -4.5 + k * 3.5, 6 + ((seed >> (i + k)) % 3), 1.1);
        g.restore();
      });
      break;
    }
    case 'mug': { // 쓰러진 컵 + 쏟아진 커피
      g.fillStyle = C.mapPot; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(cx + 5, cy + 3, 8, 5, 0.3, 0, TAU); g.fill(); g.globalAlpha = 1;
      g.save(); g.translate(cx - 3, cy - 2); g.rotate(0.6);
      g.fillStyle = C.mapPaper; g.fillRect(-4, -6, 8, 11); g.strokeStyle = C.mapPaper; g.lineWidth = 1.6;
      g.beginPath(); g.arc(5, -0.5, 3, -Math.PI / 2, Math.PI / 2); g.stroke();
      g.fillStyle = withAlpha(tint, 0.95); g.fillRect(-4, -2, 8, 2.5);
      g.restore();
      break;
    }
    case 'toolbox': { // 빨간 공구함
      contact(g, x + 5, y + h - 7, w - 10, C);
      g.fillStyle = C.mapBarrel; g.fillRect(x + 6, cy - 5, w - 12, 12);
      g.fillStyle = C.mapPropDark; g.fillRect(x + 6, cy - 1, w - 12, 1.5);
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 5, cy - 5); g.lineTo(cx - 5, cy - 9); g.lineTo(cx + 5, cy - 9); g.lineTo(cx + 5, cy - 5); g.stroke();
      g.fillStyle = C.mapHazard; g.fillRect(cx - 1.5, cy + 1, 3, 3);
      break;
    }
    case 'tray': { // 식판: 칸 + 음식
      g.fillStyle = C.mapPropEdge; g.fillRect(x + 4, y + 7, w - 8, h - 14);
      g.fillStyle = C.mapPropDark; g.fillRect(x + 6, y + 9, w - 12, h - 18);
      g.fillStyle = C.mapPlantLight; circle(g, x + 11, cy, 3.4); g.fill();
      g.fillStyle = C.mapCrate; g.fillRect(x + 17, cy - 4, 7, 4);
      g.fillStyle = C.mapPaper; g.fillRect(x + 17, cy + 1, 7, 3);
      break;
    }
    case 'chair': case 'seat': { // 의자(위에서 본 모습): 방석 + 등받이
      const back = it.back ?? (seed >> 3) % 4; // 등받이 방향
      contact(g, x + 6, y + h - 6, w - 12, C);
      g.fillStyle = C.mapProp; rrect(g, x + 7, y + 7, w - 14, h - 14, 3); g.fill();
      g.fillStyle = withAlpha(tint, it.kind === 'seat' ? 0.75 : 0.4); rrect(g, x + 9, y + 9, w - 18, h - 18, 2); g.fill();
      g.strokeStyle = C.mapPropEdge; g.stroke();
      g.fillStyle = C.mapPropFront; g.fillRect(x + 8, y + h - 8, w - 16, 3); // 3/4: 방석 앞면
      g.fillStyle = C.mapPropEdge;
      if (back === 0) g.fillRect(x + 6, y + 4, w - 12, 4); else if (back === 1) g.fillRect(x + 6, y + h - 8, w - 12, 4);
      else if (back === 2) g.fillRect(x + 4, y + 6, 4, h - 12); else g.fillRect(x + w - 8, y + 6, 4, h - 12);
      break;
    }
    case 'stool': {
      circle(g, cx, cy, ts * 0.26); g.fillStyle = withAlpha(tint, 0.7); g.fill(); g.strokeStyle = C.mapPropEdge; g.stroke();
      circle(g, cx, cy, ts * 0.1); g.fillStyle = C.mapDecoDark; g.fill();
      break;
    }
    case 'ivstand': { // 링거대: 바퀴 다리 + 수액 주머니 + 줄
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.beginPath(); g.moveTo(cx, cy + 4); g.lineTo(cx + Math.cos(a) * 10, cy + 4 + Math.sin(a) * 6); g.stroke(); }
      g.fillStyle = C.mapPropEdge; g.fillRect(cx - 1, cy - 12, 2, 16);
      g.fillStyle = C.mapLiquid; g.globalAlpha = 0.8; rrect(g, cx - 5, cy - 14, 10, 9, 2); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = C.mapPaper; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 3, cy - 5); g.quadraticCurveTo(cx + 9, cy + 2, cx + 13, cy + 10); g.stroke();
      break;
    }
    case 'bin': { // 휴지통
      // 3/4: 세운 통 — 몸통 + 위 타원(입구)
      contact(g, x + 8, y + h - 6, w - 16, C);
      const rx = ts * 0.26, top = cy - 6, bot = cy + 8;
      g.fillStyle = C.mapPropDark; g.fillRect(cx - rx, top, rx * 2, bot - top);
      g.beginPath(); g.ellipse(cx, bot, rx, rx * 0.4, 0, 0, Math.PI); g.fill();
      g.fillStyle = withAlpha(C.mapPaper, 0.1); g.fillRect(cx - rx + 2, top, 3, bot - top);
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, top, rx, rx * 0.4, 0, 0, TAU); g.stroke();
      g.fillStyle = C.mapInk; g.beginPath(); g.ellipse(cx, top, rx - 1.5, rx * 0.4 - 1.5, 0, 0, TAU); g.fill();
      g.fillStyle = C.mapPaper; g.fillRect(cx - 3, top - 2, 5, 3);
      break;
    }
    case 'cone': { // 안전 고깔(위에서 본 모습: 사각 받침 + 동심원 줄무늬)
      // 3/4: 옆에서 본 고깔 — 사각 받침 + 주황 원뿔 + 흰 띠
      contact(g, cx - 10, cy + 9, 20, C);
      g.fillStyle = C.mapPropDark; g.fillRect(cx - 11, cy + 4, 22, 6);
      g.fillStyle = C.mapCrate; g.beginPath(); g.moveTo(cx - 8, cy + 5); g.lineTo(cx - 1.5, cy - 12); g.lineTo(cx + 1.5, cy - 12); g.lineTo(cx + 8, cy + 5); g.closePath(); g.fill();
      g.fillStyle = C.mapPaper; g.beginPath(); g.moveTo(cx - 5.4, cy - 2); g.lineTo(cx - 3.6, cy - 6.5); g.lineTo(cx + 3.6, cy - 6.5); g.lineTo(cx + 5.4, cy - 2); g.closePath(); g.fill();
      g.fillStyle = withAlpha(C.void, 0.2); g.beginPath(); g.moveTo(cx + 1.5, cy - 12); g.lineTo(cx + 8, cy + 5); g.lineTo(cx + 3, cy + 5); g.closePath(); g.fill();
      break;
    }
    case 'bucket': { // 양동이 + 대걸레
      circle(g, cx - 3, cy + 2, 8); g.fillStyle = C.mapCrateBlue; g.fill(); g.strokeStyle = C.mapCrateBlueEdge; g.stroke();
      circle(g, cx - 3, cy + 2, 5.5); g.fillStyle = C.mapLiquid; g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = C.mapPot; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 2, cy + 1); g.lineTo(cx + 12, cy - 12); g.stroke();
      break;
    }
    case 'helmet': { // 우주 헬멧
      contact(g, x + 7, y + h - 6, w - 14, C);
      circle(g, cx, cy, 10); g.fillStyle = C.mapPaper; g.fill();
      g.fillStyle = C.mapGlass; rrect(g, cx - 6.5, cy - 4, 13, 8, 3); g.fill();
      g.fillStyle = C.mapStar; g.fillRect(cx - 4, cy - 3, 3, 1.5);
      g.fillStyle = withAlpha(tint, 0.95); g.fillRect(cx - 9, cy + 6, 18, 2);
      break;
    }
    case 'bottles': { // 산소통 두 개(초록 몸통 + 밸브)
      // 3/4: 세워 둔 산소통 두 개(둥근 어깨 + 밸브)
      contact(g, x + 6, y + h - 6, w - 12, C);
      for (const ox of [-6, 6]) {
        const bx = cx + ox - 5, top = cy - 9 + (ox > 0 ? 2 : 0);
        g.fillStyle = C.mapCrateGreen; rrect(g, bx, top, 10, cy + 10 - top, 4); g.fill();
        g.strokeStyle = C.mapCrateGreenEdge; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = withAlpha(C.mapPaper, 0.18); g.fillRect(bx + 2, top + 3, 2, cy + 6 - top);
        g.fillStyle = C.mapPropEdge; g.fillRect(cx + ox - 1.5, top - 3, 3, 3);
      }
      break;
    }
    case 'cart': { // 바퀴 달린 카트 + 실린 상자
      g.fillStyle = C.mapPropDark; g.fillRect(x + 5, y + 6, w - 10, h - 12);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 5, y + 6, w - 10, h - 12);
      g.fillStyle = C.mapInk; for (const wx of [x + 8, x + w - 11]) { g.fillRect(wx, y + 3, 4, 3); g.fillRect(wx, y + h - 6, 4, 3); }
      g.fillStyle = C.mapCrate; g.fillRect(x + 10, y + 9, 14, h - 18);
      g.fillStyle = C.mapCrateBlue; g.fillRect(x + 27, y + 10, 16, h - 20);
      g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w - 5, y + 8); g.lineTo(x + w - 1, y + 8); g.lineTo(x + w - 1, y + h - 8); g.lineTo(x + w - 5, y + h - 8); g.stroke();
      break;
    }
    case 'pallet': { // 나무 팔레트(빈 것)
      g.fillStyle = C.mapPot;
      for (let i = 0; i < 5; i++) g.fillRect(x + 4 + i * ((w - 8) / 5), y + 4, (w - 8) / 5 - 3, h - 8);
      g.fillStyle = C.mapDecoDark; g.fillRect(x + 4, y + 10, w - 8, 3); g.fillRect(x + 4, y + h - 13, w - 8, 3);
      break;
    }
    case 'spill': { // 바닥에 고인 액체
      g.fillStyle = withAlpha(tint, 0.25); g.beginPath(); g.ellipse(cx, cy, 12, 7, 0.4, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(cx + 9, cy + 5, 4, 3, 0, 0, TAU); g.fill();
      g.fillStyle = C.mapDecoLight; g.fillRect(cx - 5, cy - 3, 5, 1.5);
      break;
    }
    case 'mat': { // 출입구 발판(홈 줄)
      g.fillStyle = C.mapInk; g.globalAlpha = 0.6; g.fillRect(x + 3, y + 6, w - 6, h - 12); g.globalAlpha = 1;
      g.fillStyle = C.mapDecoLight; for (let i = x + 7; i < x + w - 6; i += 4) g.fillRect(i, y + 9, 1.5, h - 18);
      g.fillStyle = withAlpha(tint, 0.7); g.fillRect(x + 3, y + 6, w - 6, 2);
      break;
    }
    case 'books': { // 쌓인 책·데이터 패드
      const cols = [withAlpha(tint, 0.95), C.mapCrateBlue, C.mapPaper, C.mapBarrel];
      for (let i = 0; i < 3; i++) { g.save(); g.translate(cx, cy + 4 - i * 4); g.rotate(((seed >> i) % 5 - 2) * 0.08); g.fillStyle = cols[(seed + i) % 4]; g.fillRect(-9, -3, 18, 6); g.restore(); }
      break;
    }
    case 'boots': { // 벗어 둔 장화 한 켤레
      for (const ox of [-5, 5]) { g.fillStyle = C.mapInk; rrect(g, cx + ox - 3.5, cy - 8, 7, 16, 3); g.fill(); g.fillStyle = withAlpha(tint, 0.9); g.fillRect(cx + ox - 3.5, cy - 8, 7, 3); }
      break;
    }
    case 'hose': { // 둘둘 만 호스
      g.strokeStyle = C.mapCrateGreen; g.lineWidth = 3;
      for (const r of [5, 9, 13]) { circle(g, cx, cy, r); g.stroke(); }
      g.beginPath(); g.moveTo(cx + 13, cy); g.quadraticCurveTo(cx + 22, cy + 12, x + w - 2, y + h - 4); g.stroke();
      g.fillStyle = C.mapPropEdge; g.fillRect(x + w - 6, y + h - 7, 5, 5);
      break;
    }
    case 'tape': { // 바닥 경고 테이프 줄
      g.save(); g.beginPath(); g.rect(x, cy - 4, w, 8); g.clip();
      g.fillStyle = C.mapPropDark; g.fillRect(x, cy - 4, w, 8);
      g.fillStyle = C.mapHazard; g.globalAlpha = 0.75;
      for (let i = x - 8; i < x + w + 8; i += 10) { g.beginPath(); g.moveTo(i, cy - 4); g.lineTo(i + 5, cy - 4); g.lineTo(i + 1, cy + 4); g.lineTo(i - 4, cy + 4); g.closePath(); g.fill(); }
      g.restore();
      break;
    }
    case 'scale': { // 체중계(의무실)
      g.fillStyle = C.mapPaper; rrect(g, x + 7, y + 6, w - 14, h - 12, 3); g.fill();
      g.fillStyle = C.mapInk; g.fillRect(cx - 5, y + 9, 10, 4);
      g.fillStyle = C.ok; g.fillRect(cx - 3, y + 10, 4, 2);
      break;
    }
    default:
  }
  g.restore();
}

/* ───────── 소품 위 잡동사니 (테이블·침대·콘솔을 덜 밋밋하게) ───────── */

/** 테이블 윗면 — 방 tint·해시로 컵·식판·서류·패드 중 몇 개 */
export function drawTableClutter(g, p, ts, C, seed, top = null) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts;
  const ty = top ? top.ty : y, th = top ? top.th : p.h * ts; // 3/4 시점: 상판(윗면) 안에만 올린다
  const spots = [];
  for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) spots.push([x + i * ts + ts / 2, ty + ((j + 0.5) * th) / p.h]);
  spots.forEach(([sx, sy], i) => {
    const k = (seed >> (i * 2)) % 5;
    if (k === 0) { // 컵
      circle(g, sx - 4, sy - 3, 3.6); g.fillStyle = C.mapPaper; g.fill();
      circle(g, sx - 4, sy - 3, 2.2); g.fillStyle = C.mapPot; g.fill();
    } else if (k === 1) { // 식판
      g.fillStyle = C.mapPropDark; g.fillRect(sx - 8, sy - 5, 16, 10);
      g.fillStyle = C.mapPlantLight; circle(g, sx - 3.5, sy, 2.5); g.fill();
      g.fillStyle = C.mapCrate; g.fillRect(sx + 1, sy - 3, 5, 3);
    } else if (k === 2) { // 서류
      g.save(); g.translate(sx, sy); g.rotate(0.25 - ((seed >> i) % 3) * 0.2);
      g.fillStyle = C.mapPaper; g.fillRect(-5, -6.5, 10, 13); g.fillStyle = C.mapInk; g.fillRect(-3, -3, 6, 1); g.fillRect(-3, 0, 5, 1);
      g.restore();
    } else if (k === 3) { // 데이터 패드
      g.fillStyle = C.mapInk; rrect(g, sx - 6, sy - 4.5, 12, 9, 2); g.fill();
      g.fillStyle = withAlpha(p.tint ?? '#6E7680', 0.8); g.fillRect(sx - 4.5, sy - 3, 9, 6);
    }
  });
  g.fillStyle = C.mapDecoLight; g.fillRect(x + 6, ty + 4, w - 12, 1.5); // 윗면 반사 한 줄
}

/**
 * 바닥에 새기는 방 이름 자리 — 소품·미션 지점·벤트·바닥 소품과 겹치지 않는 첫 칸(위 줄부터, 왼쪽부터).
 * widthTiles(name) = 글자 폭(타일). 반환 { [roomId]: {x, y} } (글자 왼쪽 위, 타일)
 */
export function placeRoomLabels(map, widthTiles) {
  const busy = new Set();
  const mark = (x, y, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) busy.add(`${x + i},${y + j}`); };
  for (const p of map.props ?? []) mark(p.x, p.y, p.w, p.h);
  for (const s of map.stations ?? []) mark(Math.floor(s.x), Math.floor(s.y));
  for (const o of map.objects ?? []) if (o.x != null) mark(Math.floor(o.x), Math.floor(o.y));
  for (const v of map.vents ?? []) mark(Math.floor(v.x), Math.floor(v.y));
  for (const it of map._floorItems ?? []) if (!it.flat) mark(it.x, it.y, it.w, it.h);
  for (const i of map.grid?.shapes?.cuts.keys() ?? []) busy.add(`${i % map.width},${Math.floor(i / map.width)}`); // 대각선·곡선 벽 칸
  const codeAt = (x, y) => (x >= 0 && y >= 0 && x < map.width && y < map.height ? map.tileCodes[y * map.width + x] : TILE_CODE.VOID);
  const out = {};
  for (const r of map.rooms) {
    const wt = widthTiles(r.name);
    const x0 = r.x + Math.max(1.4, (r.cut ?? 0) + 0.6);
    const fallback = { x: x0, y: r.y + 1 };
    let found = null;
    for (let y = r.y + 1; y <= r.y + r.h - 2 && !found; y++) {
      for (let x = x0; x + wt <= r.x + r.w - 1 && !found; x += 1) {
        let ok = true;
        for (let tx = Math.floor(x); tx < Math.ceil(x + wt) && ok; tx++) if (codeAt(tx, y) !== TILE_CODE.ROOM || busy.has(`${tx},${y}`)) ok = false;
        if (ok) found = { x, y };
      }
    }
    out[r.id] = found ?? fallback;
  }
  return out;
}
