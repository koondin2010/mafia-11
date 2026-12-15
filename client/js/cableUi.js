// 케이블카(협곡 기지) 그림 — 표시 전용. 이동·판정은 서버(server/systems/cable.js)가 한다.
//  - drawCables: 승강장 철판(양 끝) + 협곡 위를 건너는 케이블 두 줄(살짝 처짐) + 양 끝 문틀 기둥. 플레이어보다 먼저.
//  - drawGondolaBack / drawGondolaFront: 곤돌라에 탄 사람(스냅샷 others[].cable, 내 transit.kind === 'cable')을
//    뒤판 → 사람 → 앞판 순서로 감싸 그린다. 매달린 줄은 케이블까지.
// 색은 토큰만, 흔들림은 아주 작게(reduced-motion이면 없음).
import { withAlpha } from './render/palette.js';

const LIFT = 1.7; // 케이블 높이(타일, 3/4 시점에서 위로 올려 그림)

function sag(a, b, t, ts) { // 두 점 사이 케이블 높이(가운데가 처짐)
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return Math.sin(Math.PI * t) * Math.min(0.7, len * 0.05) * ts;
}

export function cableY(map, cableId, x, ts) {
  const c = map.cables?.find((k) => k.id === cableId);
  if (!c) return null;
  const ax = c.a[0] * ts, bx = c.b[0] * ts;
  const t = Math.max(0, Math.min(1, (x - ax) / (bx - ax || 1)));
  return (c.a[1] + (c.b[1] - c.a[1]) * t) * ts - LIFT * ts + sag(c.a, c.b, t, ts);
}

export function drawCables(g, map, ts, C, view) {
  for (const c of map.cables ?? []) {
    const ax = c.a[0] * ts, ay = c.a[1] * ts, bx = c.b[0] * ts, by = c.b[1] * ts;
    if (view && (Math.max(ax, bx) < view.x0 || Math.min(ax, bx) > view.x1 || Math.max(ay, by) < view.y0 || Math.min(ay, by) > view.y1)) continue;
    // 승강장 철판(양 끝): 경고 띠 테두리 + 건너는 쪽 화살표
    for (const [px, py, dir] of [[ax, ay, Math.sign(bx - ax)], [bx, by, Math.sign(ax - bx)]]) {
      g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(px - ts * 0.75 + 2, py - ts * 0.55 + 3, ts * 1.5, ts * 1.1);
      g.fillStyle = C.mapPropDark; g.fillRect(px - ts * 0.75, py - ts * 0.55, ts * 1.5, ts * 1.1);
      g.strokeStyle = C.mapHazard; g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeRect(px - ts * 0.75 + 1, py - ts * 0.55 + 1, ts * 1.5 - 2, ts * 1.1 - 2); g.setLineDash([]);
      g.fillStyle = withAlpha(C.mapHazard, 0.8);
      g.beginPath(); g.moveTo(px + dir * ts * 0.42, py); g.lineTo(px - dir * ts * 0.05, py - ts * 0.26); g.lineTo(px - dir * ts * 0.05, py + ts * 0.26); g.closePath(); g.fill();
      // 문틀 기둥 둘(뒤쪽) + 위 가로대(케이블 높이)
      const top = py - LIFT * ts - 4;
      g.fillStyle = C.mgMetalDark;
      g.fillRect(px - ts * 0.72, top, 4, py - ts * 0.5 - top); g.fillRect(px + ts * 0.72 - 4, top, 4, py - ts * 0.5 - top);
      g.fillStyle = C.mgMetal; g.fillRect(px - ts * 0.78, top - 3, ts * 1.56, 5);
      g.fillStyle = C.mapInk; g.beginPath(); g.arc(px, top, 3.2, 0, Math.PI * 2); g.fill(); // 도르래
    }
    // 케이블 두 줄(그림자 → 줄 → 윗면 반사선)
    for (const off of [-3, 3]) {
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, x = ax + (bx - ax) * t, y = ay + (by - ay) * t - LIFT * ts + sag(c.a, c.b, t, ts) + off;
        g[i ? 'lineTo' : 'moveTo'](x, y);
      }
      g.strokeStyle = C.mapCable; g.lineWidth = 2.4; g.stroke();
      g.strokeStyle = withAlpha(C.mapCableHi, 0.45); g.lineWidth = 0.8; g.stroke();
    }
  }
}

const sway = (time, still) => (still ? 0 : Math.sin(time * 2.4) * 0.05);

/** 곤돌라 뒤판·바닥·매달린 줄 — 탄 사람보다 먼저 */
export function drawGondolaBack(g, map, cableId, x, y, ts, C, time, still) {
  const cy = cableY(map, cableId, x, ts) ?? y - LIFT * ts;
  const w = ts * 1.3, roof = y - ts * 1.25;
  g.save(); g.translate(x, cy); g.rotate(sway(time, still)); g.translate(-x, -cy);
  g.strokeStyle = C.mgMetalDark; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, cy); g.lineTo(x, roof); g.stroke();
  g.fillStyle = C.mgMetal; g.beginPath(); g.arc(x, cy, 4, 0, Math.PI * 2); g.fill(); // 케이블 위 바퀴 집
  g.fillStyle = C.mapGondolaDark; g.fillRect(x - w / 2, roof, w, y + ts * 0.3 - roof); // 뒤판
  g.fillStyle = withAlpha(C.mapGlass, 0.85); g.fillRect(x - w / 2 + 4, roof + 5, w - 8, ts * 0.55); // 뒤 창
  g.fillStyle = C.mapGondola; g.fillRect(x - w / 2 - 2, roof - 4, w + 4, 6); // 지붕
  g.restore();
}

/** 곤돌라 앞판(허리 아래를 가림) — 탄 사람 다음 */
export function drawGondolaFront(g, map, cableId, x, y, ts, C, time, still) {
  const cy = cableY(map, cableId, x, ts) ?? y - LIFT * ts;
  const w = ts * 1.3;
  g.save(); g.translate(x, cy); g.rotate(sway(time, still)); g.translate(-x, -cy);
  const top = y - ts * 0.18, bot = y + ts * 0.34;
  g.fillStyle = withAlpha(C.void, 0.25); g.fillRect(x - w / 2 + 3, bot, w - 6, 3);
  g.fillStyle = C.mapGondola; g.fillRect(x - w / 2, top, w, bot - top);
  g.fillStyle = C.mapGondolaDark; g.fillRect(x - w / 2, bot - 4, w, 4);
  g.fillStyle = withAlpha(C.mapPaper, 0.25); g.fillRect(x - w / 2 + 2, top + 1, w - 4, 1.5);
  g.fillStyle = C.mapInk; for (const k of [-0.32, 0.32]) g.fillRect(x + k * w - 2, top + 5, 4, 4); // 볼트
  g.fillStyle = C.mapGondolaDark; g.fillRect(x - w / 2, y - ts * 1.25, 3, top - (y - ts * 1.25)); g.fillRect(x + w / 2 - 3, y - ts * 1.25, 3, top - (y - ts * 1.25)); // 앞 기둥
  g.restore();
}
