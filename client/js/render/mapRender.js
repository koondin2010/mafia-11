// 맵 렌더 — 16×16 타일 청크를 필요할 때만 오프스크린 캔버스에 그려 캐시(LRU)하고, 보이는 청크만 합성한다.
// 맵 전체를 한 장으로 그리지 않는다(모바일 메모리 보호). 장식은 전부 단색 도형, 그림자·글로우 없음.
import { WORLD, TILE_CODE } from '/shared/constants.js';
import { colors, withAlpha } from './palette.js';
import { visibleWorldRect } from './camera.js';
import { WALL_ITEMS, drawWallItem, placeFloorItems, drawFloorItem, drawTableClutter } from './mapDecor.js';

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

/**
 * 막히는(solid) 소품의 바닥판: 충돌 영역(타일 전체)을 그대로 보여 준다.
 * ★ 화면에 보이는 모양 = 실제로 막히는 영역. 둥근 소품도 이 판 위에 올라가므로 "안 보이는 벽"이 없다.
 */
function drawSolidBase(g, p, ts, C) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  g.fillStyle = C.mapPropDark; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.strokeStyle = C.mapPropEdge; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
}

function drawProp(g, p, ts, C) {
  const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
  const inset = 3;
  if (p.solid && p.kind !== 'emergencyTable') drawSolidBase(g, p, ts, C);
  g.lineWidth = 2;
  switch (p.kind) {
    case 'console': {
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.fillStyle = C.mapGlass; g.fillRect(x + 8, y + 8, Math.max(6, w - 16), Math.max(6, Math.min(h - 16, 14)));
      { // 화면 속 글줄 + 아래 버튼 줄(색 버튼 몇 개)
        const sh = Math.max(6, Math.min(h - 16, 14)), sw = Math.max(6, w - 16);
        g.fillStyle = C.mapScreen; g.globalAlpha = 0.5;
        for (let i = 0; i < Math.min(3, Math.floor(sh / 4)); i++) g.fillRect(x + 10, y + 10 + i * 4, Math.max(4, sw * (0.3 + ((hash(p.x + i, p.y) % 40) / 100))), 1.5);
        g.globalAlpha = 1;
        const bcol = [C.ok, C.accent, C.mapCross, C.mapScreen];
        const by = y + 8 + sh + 3;
        if (by + 4 < y + h - inset) for (let bx = x + 9, k = 0; bx < x + w - 12; bx += 7, k++) { g.fillStyle = (hash(p.x * 7 + k, p.y) % 3 === 0) ? bcol[k % 4] : C.mapPropDark; g.fillRect(bx, by, 4, 3); }
      }
      break;
    }
    case 'crate': {
      const [fill, edge] = p.color === 'blue' ? [C.mapCrateBlue, C.mapCrateBlueEdge] : p.color === 'green' ? [C.mapCrateGreen, C.mapCrateGreenEdge] : [C.mapCrate, C.mapCrateEdge];
      g.fillStyle = fill; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.strokeStyle = edge; g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      g.beginPath(); g.moveTo(x + inset, y + inset); g.lineTo(x + w - inset, y + h - inset); g.moveTo(x + w - inset, y + inset); g.lineTo(x + inset, y + h - inset); g.stroke();
      // 모서리 철판 + 운송 라벨
      g.fillStyle = C.mapPropDark;
      for (const [cx2, cy2] of [[x + inset, y + inset], [x + w - inset - 6, y + inset], [x + inset, y + h - inset - 6], [x + w - inset - 6, y + h - inset - 6]]) g.fillRect(cx2, cy2, 6, 6);
      if (w >= ts * 1.5 || h >= ts * 1.5) { g.fillStyle = C.mapPaper; g.fillRect(x + w / 2 - 7, y + h / 2 - 5, 14, 10); g.fillStyle = C.mapInk; g.fillRect(x + w / 2 - 5, y + h / 2 - 2, 10, 1.5); g.fillRect(x + w / 2 - 5, y + h / 2 + 1, 6, 1.5); }
      break;
    }
    case 'bed': {
      g.fillStyle = C.mapProp; g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
      // 베개 + 방 색 담요(접힌 선)
      g.fillStyle = C.mapPaper; g.fillRect(x + 7, y + 7, w - 14, Math.min(16, h * 0.18));
      g.fillStyle = withAlpha(p.tint ?? '#6E7680', 0.7); g.fillRect(x + 5, y + h * 0.42, w - 10, h * 0.55 - 6);
      g.fillStyle = C.mapDecoLight; g.fillRect(x + 5, y + h * 0.42, w - 10, 3);
      g.strokeStyle = C.mapDecoDark; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 8, y + h * 0.7); g.lineTo(x + w - 8, y + h * 0.66); g.stroke();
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
      drawTableClutter(g, p, ts, C, hash(p.x * 31 + 5, p.y * 17 + 3));
      break;
    }
    case 'locker': {
      g.fillStyle = C.mapProp; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      g.beginPath();
      if (w >= h) for (let i = 1; i < p.w; i++) { g.moveTo(x + i * ts, y + 2); g.lineTo(x + i * ts, y + h - 2); }
      else for (let i = 1; i < p.h; i++) { g.moveTo(x + 2, y + i * ts); g.lineTo(x + w - 2, y + i * ts); }
      g.stroke();
      // 칸마다 손잡이 + 환기 틈 + 이름표
      for (let i = 0; i < Math.max(p.w, p.h); i++) {
        const lx = w >= h ? x + i * ts : x, ly = w >= h ? y : y + i * ts;
        g.fillStyle = C.mapPropDark; for (let k = 0; k < 3; k++) g.fillRect(lx + 8, ly + 6 + k * 3, ts - 16, 1.5);
        g.fillStyle = C.mapPropEdge; g.fillRect(lx + ts - 9, ly + ts / 2 - 1, 4, 6);
        g.fillStyle = hash(p.x + i, p.y) % 3 === 0 ? withAlpha(p.tint ?? '#6E7680', 0.9) : C.mapPaper; g.fillRect(lx + 8, ly + ts - 10, 8, 4);
      }
      break;
    }
    case 'screen': {
      g.fillStyle = C.mapPropDark; g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle = C.mapGlass; g.fillRect(x + 6, y + 6, w - 12, h - 12);
      g.strokeStyle = C.mapPropEdge; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      // 화면 속 그래프·글줄
      g.strokeStyle = C.mapScreen; g.globalAlpha = 0.55; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 6; i++) { const gx = x + 9 + ((w - 18) * i) / 6, gy = y + h / 2 + Math.sin(i * 1.3 + p.x) * Math.min(6, h / 6); g[i ? 'lineTo' : 'moveTo'](gx, gy); }
      g.stroke(); g.globalAlpha = 1; g.lineWidth = 2;
      break;
    }
    case 'bench': {
      g.fillStyle = C.mapProp; g.fillRect(x + 6, y + 6, w - 12, h - 12);
      g.fillStyle = withAlpha(p.tint ?? '#6E7680', 0.55); g.fillRect(x + 8, y + 8, w - 16, h - 16); // 방석
      g.fillStyle = C.mapDecoDark;
      if (h >= w) for (let i = 1; i < p.h; i++) g.fillRect(x + 8, y + i * ts - 1, w - 16, 2); else for (let i = 1; i < p.w; i++) g.fillRect(x + i * ts - 1, y + 8, 2, h - 16);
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
  // 테이블 받침판(실제 충돌 영역 4×4) → 원형 테이블 + 긴급 버튼
  const table = map.props.find((p) => p.kind === 'emergencyTable');
  if (table) drawSolidBase(g, table, ts, C);
  g.fillStyle = C.mapProp; g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 1.9 * ts, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = C.mapPropDark; g.beginPath(); g.arc(cx, cy, 0.95 * ts, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.accent; g.beginPath(); g.arc(cx, cy, 0.6 * ts, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.accentInk; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 0.42 * ts, 0, Math.PI * 2); g.stroke();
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
  g.fillStyle = C.mapPropDark; g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.fillRect(bx, by, bw, bh); g.strokeRect(bx, by, bw, bh);
  g.globalAlpha = dim ? 0.6 : 1;
  const ix = bx + 4, iy = by + 4, iw = bw - 8, ih = bh - 8; // 안쪽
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
      g.fillStyle = C.mapGlass; g.fillRect(ix, iy, iw, ih);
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
      if (WALL_ITEMS.has(kind)) drawWallItem(g, kind, px, py, ts, tint, C, seed); // 생활 소품(mapDecor.js)
  }
  g.restore();
}

/** 청크 안 방 꾸밈: 바닥 색조·재질·벽 쪽 테두리, 위쪽 벽면 장식 */
function drawRoomDecor(g, map, tx0, ty0, tx1, ty1, ts, code, C) {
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
        drawFloorTile(g, r.deco.floor, x, y, px, py, ts, r.tint, C);
        // 벽과 맞닿은 바닥 가장자리: 방 색 띠(걸레받이) / 경고 줄무늬
        const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([ox, oy]) => isWallish(code(x + ox, y + oy)));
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
        const below = roomAt(x, y + 1);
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
  // 1-2) 방 꾸밈 (바닥 재질·색조·벽면 장식) — 레이아웃 deco
  drawRoomDecor(g, map, tx0, ty0, tx1, ty1, ts, code, C);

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

  // 2-2) 바닥 생활 소품 (레이아웃 deco.items — 상호작용 물건과 겹치면 placeFloorItems가 뺀다)
  map._floorItems ??= placeFloorItems(map);
  for (const it of map._floorItems) if (hits(it.x, it.y, it.w, it.h)) drawFloorItem(g, it, ts, C);

  // 3) 방: 바닥 포인트 라인
  for (const r of map.rooms) {
    if (!hits(r.x, r.y, r.w, r.h)) continue;
    g.strokeStyle = withAlpha(r.tint, 0.55); g.lineWidth = 2;
    chamferPath(g, (r.x + 0.75) * ts, (r.y + 0.75) * ts, (r.w - 1.5) * ts, (r.h - 1.5) * ts, Math.max(0, r.cut - 0.4) * ts);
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
  for (const r of map.rooms) if (hits(r.x, r.y, r.w, r.h)) g.fillText(r.name, (r.x + Math.max(1.4, r.cut + 0.6)) * ts, (r.y + 1.25) * ts);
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
