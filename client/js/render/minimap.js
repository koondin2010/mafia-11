// 미니맵(우상단) / 전체 지도(오버레이) — 저대비 도식. 표시: 맵 윤곽 + 방 이름 + 긴급 버튼 + "내 위치"만.
// ★ 살아있는 사람 화면에는 다른 플레이어를 절대 그리지 않는다. 유령만 dots(전원 위치)를 받는다.
// 미션 마커: 내 현재 단계 스테이션만(drawMissionMarkers).
import { colors } from './palette.js';
import { colorHex } from './character.js';
import { roomPath } from './mapRender.js';

function layout(map, w, h, pad) {
  const s = Math.min((w - pad * 2) / map.width, (h - pad * 2) / map.height);
  return { s, ox: (w - map.width * s) / 2, oy: (h - map.height * s) / 2 };
}

/** 정적인 도식 한 장 (크기별 캐시) */
function renderSchematic(map, w, h, { names, pad, fontPx }) {
  const C = colors();
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const { s, ox, oy } = layout(map, w, h, pad);
  g.translate(ox, oy);
  // 선체 실루엣
  if (map.hull) {
    g.beginPath();
    map.hull.forEach(([hx, hy], i) => g[i ? 'lineTo' : 'moveTo'](hx * s, hy * s));
    g.closePath();
    g.fillStyle = C.bg1; g.fill();
    g.strokeStyle = C.line; g.lineWidth = Math.max(1, s * 0.3); g.stroke();
  }
  // 복도: 선(가는 띠)
  g.fillStyle = C.bg2;
  for (const c of map.corridors) g.fillRect(c.x * s, c.y * s, c.w * s, c.h * s);
  // 방: 사각형 + 이름
  for (const r of map.rooms) {
    roomPath(g, r, r.x * s, r.y * s, r.w * s, r.h * s, r.cut * s);
    g.fillStyle = C.bg2; g.fill();
    g.strokeStyle = C.lineStrong; g.lineWidth = Math.max(1, s * 0.25); g.stroke();
  }
  // 협곡 케이블카: 승강장 사이 점선
  if (map.cables?.length) {
    g.strokeStyle = C.text3; g.lineWidth = Math.max(1, s * 0.35); g.setLineDash([Math.max(2, s), Math.max(2, s)]);
    for (const c of map.cables) { g.beginPath(); g.moveTo(c.a.x * s, c.a.y * s); g.lineTo(c.b.x * s, c.b.y * s); g.stroke(); }
    g.setLineDash([]);
  }
  // 사원: 굴러오는 돌 길(점선)
  if (map.boulders?.length) {
    g.strokeStyle = C.mapBoulder; g.globalAlpha = 0.6; g.lineWidth = Math.max(1, s * 0.4); g.setLineDash([Math.max(2, s * 1.2), Math.max(2, s)]);
    for (const b of map.boulders) { g.beginPath(); b.path.forEach((p, i) => (i ? g.lineTo(p.x * s, p.y * s) : g.moveTo(p.x * s, p.y * s))); g.stroke(); }
    g.setLineDash([]); g.globalAlpha = 1;
  }
  // 긴급 버튼
  g.fillStyle = C.accent;
  g.beginPath(); g.arc(map.emergency.x * s, map.emergency.y * s, Math.max(2, s * 1.1), 0, Math.PI * 2); g.fill();
  if (names) {
    g.fillStyle = C.text2;
    g.font = `600 ${fontPx}px ${C.font}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const r of map.rooms) {
      const ly = r.id === map.hubRoomId ? (r.y + r.h * 0.2) : (r.y + r.h / 2);
      g.fillText(r.name, (r.x + r.w / 2) * s, ly * s);
    }
    g.fillStyle = C.accent;
    g.font = `600 ${Math.max(9, fontPx - 2)}px ${C.font}`;
    g.fillText('긴급 회의', map.emergency.x * s, (map.emergency.y + 3.2) * s);
  }
  return cv;
}

/** 내 현재 단계 스테이션 마커 (본인 목록 기준만 — 다른 사람 정보 없음) */
export function drawMissionMarkers(g, { s, ox, oy }, markers, dpr, big) {
  if (!markers?.length) return;
  const C = colors();
  const r = (big ? 5 : 2.6) * dpr;
  g.lineWidth = (big ? 2 : 1.2) * dpr;
  for (const m of markers) {
    const x = ox + m.x * s, y = oy + m.y * s;
    g.fillStyle = C.bg0; g.strokeStyle = C.accent;
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = C.accent; g.beginPath(); g.arc(x, y, r * 0.35, 0, Math.PI * 2); g.fill();
    if (m.label && big) { // 전체 지도에서만: 사막 에어록 출구·입구
      g.font = `700 ${12 * dpr}px ${C.font || 'sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillText(m.label, x, y - r - 3 * dpr);
    }
  }
}

function createView(canvas, map, opts) {
  const g = canvas.getContext('2d');
  let cache = null, key = '';
  return {
    /** @param {{x,y,color,ghost}[]|null} dots 유령 시점에서만 전달 */
    /** @param extras {{ doors?: number[][][], alarms?: {x,y}[] }} 닫힌 문 타일 · 사보타주 수리 지점(위기 중) */
    draw(selfX, selfY, now, dpr, dots = null, markers = null, extras = null) {
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const k = `${w}x${h}`;
      if (k !== key) {
        key = k;
        cache = renderSchematic(map, w, h, { names: opts.names, pad: opts.pad * dpr, fontPx: Math.round(opts.fontPx(w) * dpr) });
      }
      const C = colors();
      g.clearRect(0, 0, w, h);
      g.drawImage(cache, 0, 0);
      const { s, ox, oy } = layout(map, w, h, opts.pad * dpr);
      drawMissionMarkers(g, { s, ox, oy }, markers, dpr, opts.pulse);
      if (extras?.doors?.length) {
        g.fillStyle = C.mapDoorEdge;
        for (const tiles of extras.doors) for (const [tx, ty] of tiles) g.fillRect(ox + tx * s, oy + ty * s, Math.max(1, s), Math.max(1, s));
      }
      if (extras?.alarms?.length) {
        const on = Math.floor(now / 500) % 2 === 0; // 1Hz
        g.strokeStyle = C.alarm; g.fillStyle = on ? C.alarm : C.bg0; g.lineWidth = 1.5 * dpr;
        for (const a of extras.alarms) {
          const r = (opts.pulse ? 6 : 3.2) * dpr, x = ox + a.x * s, y = oy + a.y * s;
          g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); g.fill(); g.stroke();
        }
      }
      if (extras?.boulders?.length) { // 사원: 굴러오는 돌(모두에게 오는 정보)
        g.fillStyle = C.mapBoulderHi; g.strokeStyle = C.alarm; g.lineWidth = 1.5 * dpr;
        for (const b of extras.boulders) { g.beginPath(); g.arc(ox + b.x * s, oy + b.y * s, (opts.pulse ? 6 : 3.5) * dpr, 0, Math.PI * 2); g.fill(); g.stroke(); }
      }
      const ts = map.tileSize;
      if (dots) {
        g.strokeStyle = C.bg0; g.lineWidth = 1 * dpr;
        for (const d of dots) {
          g.globalAlpha = d.ghost ? 0.5 : 1;
          g.fillStyle = colorHex(d.color);
          g.beginPath(); g.arc(ox + (d.x / ts) * s, oy + (d.y / ts) * s, (opts.pulse ? 4 : 2.5) * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        g.globalAlpha = 1;
      }
      const mx = ox + (selfX / ts) * s, my = oy + (selfY / ts) * s;
      if (opts.pulse) {
        const t = (now % 1400) / 1400; // 내 위치 점 펄스 (허용된 반복 모션)
        g.strokeStyle = C.accent; g.globalAlpha = 1 - t; g.lineWidth = 2 * dpr;
        g.beginPath(); g.arc(mx, my, (4 + t * 14) * dpr, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = C.text1; g.strokeStyle = C.bg0; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(mx, my, (opts.pulse ? 5 : 3) * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
    },
    invalidate() { key = ''; },
    /** 타일 좌표 → 캔버스 안 CSS px (지도 위에 버튼을 올릴 때) */
    toCss(tx, ty) {
      const { s, ox, oy } = layout(map, canvas.clientWidth, canvas.clientHeight, opts.pad);
      return { x: ox + tx * s, y: oy + ty * s };
    },
  };
}

export function createMinimap(canvas, map) {
  return createView(canvas, map, { names: false, pad: 4, pulse: false, fontPx: () => 8 });
}

export function createFullMap(canvas, map) {
  return createView(canvas, map, { names: true, pad: 16, pulse: true, fontPx: (w) => Math.max(10, Math.min(15, w / 90)) });
}
