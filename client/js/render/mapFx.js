// 맵별 움직이는 요소(표시 전용, 매 프레임) — 청크 캐시 위, 시체·플레이어 아래에 그린다. 시야 안개가 나중에 덮으므로 정보 누설 없음.
//  - 우주선: 원자로 노심 맥동 + 퍼지는 고리, 엔진 배기 일렁임, 콘솔 표시등(1Hz 이하)
//  - 외계 온실: 분수·연못 물결, 공조 팬 회전, 방마다 떠다니는 반딧불 포자
//  - 사막 기지: 발전기 배기 연기, 레이더 탐지 고리 + 표시등, 태양광 반짝임, 바깥 모래 바람 줄 · 회오리
// 색은 전부 토큰(colors()). 깜빡임은 초당 1회 이하. opts.lite(저사양) = 입자 수를 줄임, opts.still(reduced-motion) = 정지 장식만.
import { withAlpha } from './palette.js';

const TAU = Math.PI * 2;
const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};
const rnd = (i, k) => (hash(i * 31 + 7, k * 17 + 3) % 10000) / 10000;

const cache = new WeakMap(); // map → 미리 뽑은 소품·바깥 칸
function prep(map) {
  let c = cache.get(map);
  if (c) return c;
  const by = (k) => map.props.filter((p) => p.kind === k);
  const outdoor = [];
  if (map.outdoorArr) for (let y = 2; y < map.height - 2; y += 3) for (let x = 2; x < map.width - 2; x += 3) if (map.outdoorArr[y * map.width + x]) outdoor.push([x, y]);
  c = {
    fans: by('fan'), ponds: by('pond'), reactors: by('reactor'), engines: by('engine'), consoles: [...by('console'), ...by('screen')],
    generators: by('generator'), radars: by('radar'), solar: by('solarpanel'), pumpjacks: by('pumpjack'),
    rooms: map.rooms.filter((r) => !r.outdoor),
    outdoor,
    braziers: by('brazier'), servers: [...by('server'), ...by('holotable')], orreries: by('orrery'),
    coils: by('coil'), refineries: by('refinery'), rigs: by('drillrig'), masts: by('mast'), crystals: by('crystals'), specimens: by('specimen'), vats: by('vat'),
    chasm: map.look === 'canyon' ? chasmSamples(map) : [],
  };
  cache.set(map, c);
  return c;
}

/**
 * @param g 카메라 변환이 걸린 컨텍스트(월드 px)
 * @param view {x0,y0,x1,y1} 월드 px 범위(여유 포함)
 * @param time 초
 */
export function drawMapFx(g, map, view, ts, time, C, opts = {}) {
  const c = prep(map);
  const vis = (x, y, w, h) => x + w > view.x0 && x < view.x1 && y + h > view.y0 && y < view.y1;
  const t = opts.still ? 0 : time;
  if (map.look === 'greenhouse') greenhouse(g, map, c, vis, ts, t, C, opts);
  else if (map.look === 'desert') desert(g, map, c, vis, ts, t, C, opts, view);
  else if (map.look === 'canyon') canyon(g, map, c, vis, ts, t, C, opts);
  else if (map.look === 'temple') temple(g, map, c, vis, ts, t, C, opts);
  else ship(g, map, c, vis, ts, t, C, opts);
}

/* ───────── 고대 사원 ─────────
 * 화로 불꽃이 부드럽게 일렁임(크기만 — 깜빡임 없음) + 위로 오르는 불티, 이끼 방엔 반딧불, 돌 방엔 떠도는 먼지,
 * 발굴 장비(서버·지도 탁자) 표시등 0.7Hz, 천구의 고리가 천천히 돈다 */
function temple(g, map, c, vis, ts, t, C, opts) {
  for (const p of c.braziers) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x - ts, y - ts * 2, w + ts * 2, h + ts * 2)) continue;
    const cx = x + w / 2, by = y + h * 0.36;
    const f = 0.85 + 0.15 * Math.sin(t * 5.1 + p.x) * Math.sin(t * 3.3 + p.y); // 부드러운 일렁임
    g.fillStyle = withAlpha(C.mapFlame, 0.18); g.beginPath(); g.ellipse(cx, by - h * 0.1, w * 0.6 * f, h * 0.45 * f, 0, 0, TAU); g.fill();
    g.fillStyle = withAlpha(C.mapFlame, 0.85);
    g.beginPath(); g.moveTo(cx - w * 0.2, by); g.quadraticCurveTo(cx - w * 0.22 + Math.sin(t * 4) * 2, by - h * 0.3 * f, cx + Math.sin(t * 3.1) * 3, by - h * 0.5 * f); g.quadraticCurveTo(cx + w * 0.22, by - h * 0.3 * f, cx + w * 0.2, by); g.closePath(); g.fill();
    g.fillStyle = C.mapFlameCore; g.beginPath(); g.ellipse(cx, by - h * 0.08, w * 0.08, h * 0.12 * f, 0, 0, TAU); g.fill();
    if (!opts.still) for (let i = 0; i < (opts.lite ? 2 : 4); i++) { // 불티
      const k = (t * 0.6 + rnd(p.x + i, p.y)) % 1;
      g.fillStyle = withAlpha(C.mapFlameCore, 0.8 * (1 - k));
      g.fillRect(cx + Math.sin(t * 2 + i * 2) * w * 0.25, by - h * 0.5 - k * ts * 1.6, 1.6, 1.6);
    }
  }
  for (const p of c.servers) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const on = Math.floor(t * 0.7 + rnd(p.x, p.y) * 3) % 2 === 0;
    if (on) { g.fillStyle = withAlpha(C.mapTechLine, 0.9); g.fillRect(x + w - 9, y + 5, 3, 3); }
  }
  for (const p of c.orreries) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const r = Math.min(w, h) * 0.4, a = t * 0.25;
    g.fillStyle = C.mapGold; g.beginPath(); g.arc(x + w / 2 + Math.cos(a) * r, y + h * 0.45 + Math.sin(a) * r * 0.38, 2.6, 0, TAU); g.fill();
  }
  // 방마다 떠도는 것: 이끼 방 = 반딧불(노랑 초록), 그 밖 = 햇빛 먼지
  for (const r of c.rooms) {
    const x = r.x * ts, y = r.y * ts, w = r.w * ts, h = r.h * ts;
    if (!vis(x, y, w, h)) continue;
    const moss = r.deco?.floor === 'mossy';
    const n = Math.round((w * h) / (ts * ts * (moss ? 14 : 22))) * (opts.lite ? 0.5 : 1);
    for (let i = 0; i < n; i++) {
      const fx = x + ts + (rnd(i, r.x) * (w - ts * 2) + Math.sin(t * 0.4 + i) * ts * 0.8);
      const fy = y + ts + (rnd(i, r.y + 3) * (h - ts * 2) + Math.cos(t * 0.33 + i * 1.3) * ts * 0.6);
      if (moss) {
        const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.1)); // 천천히 밝아졌다 어두워짐
        g.fillStyle = withAlpha(C.mapFlameCore, a * 0.25); g.beginPath(); g.arc(fx, fy, 4, 0, TAU); g.fill();
        g.fillStyle = withAlpha(C.mapFlameCore, a); g.beginPath(); g.arc(fx, fy, 1.5, 0, TAU); g.fill();
      } else {
        g.fillStyle = withAlpha(C.mapPaper, 0.22); g.fillRect(fx, fy, 1.5, 1.5);
      }
    }
  }
}

function chasmSamples(map) { // 협곡 깊은 칸(위로 2칸 이상 협곡) 3칸 간격 — 안개가 흐를 자리
  const out = [];
  const ch = (x, y) => y >= 0 && map.tileCodes[y * map.width + x] === '5';
  for (let y = 1; y < map.height; y += 3) for (let x = 0; x < map.width; x += 3) if (ch(x, y) && ch(x, y - 1)) out.push([x, y]);
  return out;
}

/* ───────── 협곡 기지 ─────────
 * 협곡 안개가 천천히 흐름, 코일 위 플라즈마 일렁임, 정제 창 거품, 시추 비트 회전, 신호탑 꼭대기 표시등(0.5Hz), 수정 무리에 4초마다 지나가는 빛 한 줄 */
function canyon(g, map, c, vis, ts, t, C, opts) {
  const step = opts.lite ? 2 : 1;
  for (let i = 0; i < c.chasm.length; i += step) {
    const [x, y] = c.chasm[i];
    const px = x * ts, py = y * ts;
    if (!vis(px - ts * 2, py - ts, ts * 5, ts * 3)) continue;
    const k = rnd(x, y);
    const drift = ((t * (6 + k * 6) + k * 300) % (ts * 4)) - ts * 2; // 오른쪽으로 흐르다 제자리로(안개라 끊김이 안 보임)
    const fade = 1 - Math.abs(drift) / (ts * 2);
    g.fillStyle = withAlpha(C.mapMist, 0.1 + 0.9 * Math.max(0, fade) * 0.12); g.beginPath(); g.ellipse(px + ts * 1.5 + drift, py + ts * (0.5 + k), ts * (1.2 + k), ts * 0.18, 0, 0, TAU); g.fill();
  }
  for (const p of c.coils) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const cx = x + w / 2, cy = y + h * 0.2, rx = w * 0.3;
    const pulse = 0.5 + 0.5 * Math.sin(t * TAU * 0.8);
    g.fillStyle = withAlpha(C.mgPlasma, 0.35 + pulse * 0.4); g.beginPath(); g.ellipse(cx, cy, rx * (0.45 + pulse * 0.15), rx * 0.18, 0, 0, TAU); g.fill();
    if (!opts.still) { // 위로 튀는 작은 플라즈마 줄(번짐 없는 선)
      const a = t * 1.7 + p.x;
      g.strokeStyle = withAlpha(C.mgPlasma, 0.55); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rx * 0.5, cy - 6 - Math.abs(Math.sin(a * 1.3)) * 6); g.lineTo(cx + Math.cos(a + 1) * rx * 0.7, cy - 10); g.stroke();
    }
  }
  const bubbles = (bx, by, bw, bh, seed) => {
    if (opts.still) return;
    for (let i = 0; i < (opts.lite ? 2 : 4); i++) {
      const k = rnd(seed, i), ph = (t * (0.4 + k * 0.4) + k) % 1;
      g.fillStyle = withAlpha(C.mgCrystalHi, 0.6 * (1 - ph)); g.beginPath(); g.arc(bx + bw * (0.15 + k * 0.7), by + bh * (1 - ph), 1.4, 0, TAU); g.fill();
    }
  };
  for (const p of c.refineries) { const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts; if (vis(x, y, w, h)) bubbles(x + 10, y + h * 0.75, w - 20, h * 0.18, p.x); }
  for (const p of [...c.specimens, ...c.vats]) { const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts; if (vis(x, y, w, h)) bubbles(x + w * 0.3, y + h * 0.15, w * 0.4, h * 0.35, p.x * 3 + p.y); }
  for (const p of c.rigs) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const cx = x + w / 2, cy = y + (h - ts * 0.38) / 2 + 2, r = Math.min(w, h) * 0.12;
    const a = t * 2.2;
    g.strokeStyle = C.mgBit; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r); g.stroke();
  }
  for (const p of c.masts) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts;
    if (!vis(x, y, w, ts)) continue;
    const on = opts.still || Math.floor(t * 1) % 2 === 0; // 0.5Hz 점멸(1초 켜짐 · 1초 꺼짐)
    g.fillStyle = on ? C.mapCross : withAlpha(C.mapCross, 0.35); g.fillRect(x + w / 2 - 2, y + 4, 4, 4);
  }
  if (!opts.still) for (const p of c.crystals) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const k = ((t + rnd(p.x, p.y) * 4) % 4) / 4; // 4초마다 한 번 비스듬한 빛줄기가 지나감
    if (k > 0.3) continue;
    const sx = x + w * (k / 0.3);
    g.save(); g.beginPath(); g.rect(x, y, w, h - 6); g.clip();
    g.fillStyle = withAlpha(C.mgCrystalHi, 0.35); g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 5, y); g.lineTo(sx - 6, y + h); g.lineTo(sx - 11, y + h); g.closePath(); g.fill();
    g.restore();
  }
}

/* ───────── 우주선 ───────── */
function ship(g, map, c, vis, ts, t, C, opts) {
  for (const p of c.reactors) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const d = Math.min(ts * 0.6, (h - 4) * 0.7), tw = w - 4, th = h - 4 - d;
    const cx = x + 2 + tw / 2, cy = y + 2 + th / 2, r = Math.min(tw, th) * 0.42;
    const pulse = 0.5 + 0.5 * Math.sin(t * TAU * 0.6); // 0.6Hz 맥동
    g.fillStyle = withAlpha(C.mapLamp, 0.18 + pulse * 0.3); g.beginPath(); g.ellipse(cx, cy, r * 0.42, r * 0.34, 0, 0, TAU); g.fill();
    if (!opts.still) {
      const k = (t * 0.5) % 1; // 2초마다 바깥으로 퍼지는 고리
      g.strokeStyle = withAlpha(C.mapLamp, 0.45 * (1 - k)); g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(cx, cy, r * (0.45 + k * 0.6), r * (0.36 + k * 0.48), 0, 0, TAU); g.stroke();
    }
  }
  for (const p of c.engines) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const d = Math.min(ts * 0.55, (h - 4) * 0.7), fy = y + 2 + (h - 4) - d;
    // 정면 철망 뒤 불빛이 천천히 일렁임
    for (let i = 0; i < 4; i++) {
      const a = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7));
      g.fillStyle = withAlpha(C.mapHazard, a);
      g.fillRect(x + 8 + i * ((w - 16) / 4), fy + 5, (w - 16) / 4 - 2, d - 11);
    }
  }
  for (const p of c.consoles) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const n = Math.max(2, Math.round(p.w * 1.5));
    for (let i = 0; i < n; i++) {
      const on = Math.floor(t * 0.8 + rnd(p.x + i, p.y) * 5) % 3 !== 0; // 0.8Hz 이하로 바뀜
      if (!on) continue;
      g.fillStyle = withAlpha(i % 3 === 0 ? C.ok : i % 3 === 1 ? C.mapScreen : C.mapLamp, 0.85);
      g.fillRect(x + 6 + i * ((w - 12) / n), y + h - 7, 3, 2);
    }
  }
}

/* ───────── 외계 온실 ───────── */
function greenhouse(g, map, c, vis, ts, t, C, opts) {
  // 분수 물결(긴급 테이블 둘레 물 위)
  const ex = map.emergency.x * ts, ey = map.emergency.y * ts;
  if (vis(ex - 3 * ts, ey - 3 * ts, 6 * ts, 6 * ts)) {
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.35) + i / 3) % 1;
      const r = (1.9 + k * 0.5) * ts;
      g.strokeStyle = withAlpha(C.mgWater, 0.55 * (1 - k)); g.lineWidth = 1.5;
      g.beginPath(); g.arc(ex, ey, r, 0, TAU); g.stroke();
    }
    // 물 위 반짝임 몇 점
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + t * 0.2, rr = (2.0 + 0.25 * Math.sin(i * 2.1)) * ts;
      g.fillStyle = withAlpha(C.mapGlassShine, 0.25 + 0.25 * Math.sin(t * 1.3 + i));
      g.fillRect(ex + Math.cos(a) * rr - 2, ey + Math.sin(a) * rr - 0.5, 4, 1.2);
    }
  }
  // 연못 물결
  for (const p of c.ponds) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const cx = x + w / 2, cy = y + h / 2;
    for (let i = 0; i < 2; i++) {
      const k = ((t * 0.28) + i / 2) % 1;
      const ox = (rnd(p.x, i + Math.floor(t * 0.28 + i / 2)) - 0.5) * w * 0.4, oy = (rnd(p.y, i + 9 + Math.floor(t * 0.28 + i / 2)) - 0.5) * h * 0.3;
      g.strokeStyle = withAlpha(C.mgWater, 0.6 * (1 - k)); g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(cx + ox, cy + oy, 3 + k * w * 0.14, 2 + k * h * 0.1, 0, 0, TAU); g.stroke();
    }
  }
  // 공조 팬: 철망 안에서 날개가 돈다
  for (const p of c.fans) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const tw = w - 4, d = Math.min(ts * 0.5, (h - 4) * 0.7), th = h - 4 - d;
    const cx = x + 2 + tw / 2, cy = y + 2 + th / 2, r = Math.min(tw, th) * 0.44;
    g.fillStyle = C.mapInk; g.beginPath(); g.arc(cx, cy, r * 0.97, 0, TAU); g.fill();
    g.fillStyle = C.mgMetal;
    const rot = t * 3.2; // 약 0.5바퀴/초(날개 5장 → 보이는 반복 2.5/s)
    for (let i = 0; i < 5; i++) { g.save(); g.translate(cx, cy); g.rotate(rot + (i / 5) * TAU); g.beginPath(); g.ellipse(r * 0.45, 0, r * 0.45, r * 0.16, 0.35, 0, TAU); g.fill(); g.restore(); }
    g.strokeStyle = C.mapPropEdge; g.lineWidth = 1;
    for (const k of [1, 0.7, 0.4]) { g.beginPath(); g.arc(cx, cy, r * k, 0, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();
    g.fillStyle = C.mapPropEdge; g.beginPath(); g.arc(cx, cy, 3.5, 0, TAU); g.fill();
  }
  // 반딧불 포자: 방마다 몇 개, 천천히 떠다니며 숨 쉬듯 밝아졌다 어두워짐
  const per = opts.lite ? 2 : 4;
  for (const r of c.rooms) {
    const x = r.x * ts, y = r.y * ts, w = r.w * ts, h = r.h * ts;
    if (!vis(x, y, w, h)) continue;
    const dark = r.deco?.dark;
    for (let i = 0; i < per + (dark ? 3 : 0); i++) {
      const s1 = rnd(r.index, i), s2 = rnd(r.index, i + 40), s3 = rnd(r.index, i + 80);
      const px = x + w * (0.2 + 0.6 * s1) + Math.sin(t * (0.25 + s3 * 0.2) + s2 * 6) * w * 0.12;
      const py = y + h * (0.2 + 0.6 * s2) + Math.cos(t * (0.21 + s1 * 0.2) + s3 * 6) * h * 0.1 - Math.sin(t * 0.7 + i) * 3;
      const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * (0.9 + s3 * 0.6) + s1 * 9));
      const col = dark ? C.sceneGhBulb : (i % 2 ? C.sceneGhSpore : C.mgPetal3);
      g.fillStyle = withAlpha(col, a * 0.35); g.beginPath(); g.arc(px, py, 3.2, 0, TAU); g.fill();
      g.fillStyle = withAlpha(col, a); g.beginPath(); g.arc(px, py, 1.4, 0, TAU); g.fill();
    }
  }
}

/* ───────── 사막 기지 ───────── */
const yy0 = (wy, hgt, ts) => wy - hgt * ts * 2.2;
function desert(g, map, c, vis, ts, t, C, opts, view) {
  // 발전기 배기 연기
  for (const p of c.generators) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y - ts * 2, w, h + ts * 2)) continue;
    const ex = x + 2 + (w - 4) - 14, ey = y + 2 + 8 - 6;
    const n = opts.lite ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.45) + i / n) % 1;
      if (opts.still && i) break;
      g.fillStyle = withAlpha(C.mapInk, 0.42 * (1 - k));
      g.beginPath(); g.arc(ex + Math.sin(k * 4 + i) * 3 + k * 6, ey - k * ts * 1.6, 2.5 + k * 6, 0, TAU); g.fill();
    }
  }
  // 레이더: 접시에서 퍼지는 탐지 고리 + 급전 뿔 표시등(1초에 한 번)
  for (const p of c.radars) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x - ts * 2, y - ts * 2, w + ts * 4, h + ts * 4)) continue;
    const cx = x + w / 2, cy = y + h * 0.44;
    if (!opts.still) for (let i = 0; i < 2; i++) {
      const k = ((t / 2.4) + i / 2) % 1;
      g.strokeStyle = withAlpha(C.mgScopeLine, 0.5 * (1 - k)); g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx - 6, cy - 10, 6 + k * w * 0.9, -2.4, -0.2); g.stroke();
    }
    const on = (t % 1) < 0.5;
    g.fillStyle = on ? C.mapCross : withAlpha(C.mapCross, 0.35); g.beginPath(); g.arc(cx - 6, cy - 10, 3, 0, TAU); g.fill();
  }
  // 태양광 패널: 6초마다 빛 반사 띠가 패널을 가로지름
  for (const p of c.solar) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const ph = h * 0.62, k = ((t + rnd(p.x, p.y) * 6) % 6) / 1.4;
    if (k > 1) continue;
    g.save(); g.beginPath(); g.rect(x + 5, y + 5, w - 10, ph - 4); g.clip();
    const sx = x - w * 0.2 + k * w * 1.4;
    g.fillStyle = withAlpha(C.mapPaper, 0.22);
    g.beginPath(); g.moveTo(sx, y + 5); g.lineTo(sx + 10, y + 5); g.lineTo(sx + 2, y + ph); g.lineTo(sx - 8, y + ph); g.closePath(); g.fill();
    g.restore();
  }
  // 펌프잭: 아래 막대가 천천히 오르내림
  for (const p of c.pumpjacks) {
    const x = p.x * ts, y = p.y * ts, w = p.w * ts, h = p.h * ts;
    if (!vis(x, y, w, h)) continue;
    const bob = Math.sin(t * 1.6) * 3;
    g.fillStyle = C.mapHazard; g.fillRect(x + w - 11, y + h * 0.36 + 6 + bob, 4, 4);
    g.strokeStyle = C.mapInk; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w - 9, y + h * 0.36 + 10 + bob); g.lineTo(x + w - 9, y + h - 8); g.stroke();
  }
  if (!map.outdoorArr || opts.still) return;
  const isOut = (px, py) => { const tx = Math.floor(px / ts), ty = Math.floor(py / ts); return tx >= 0 && ty >= 0 && tx < map.width && ty < map.height && map.outdoorArr[ty * map.width + tx] === 1; };
  // 모래 바람 줄: 화면 안에서 오른쪽 아래로 흘러감(바깥 칸 위에서만)
  const vw = view.x1 - view.x0, vh = view.y1 - view.y0;
  const n = opts.lite ? 14 : 30;
  g.lineWidth = 1.6;
  for (let i = 0; i < n; i++) {
    const sp = 60 + rnd(i, 1) * 60;
    const px = view.x0 + ((rnd(i, 2) * vw + t * sp) % vw), py = view.y0 + ((rnd(i, 3) * vh + t * sp * 0.18) % vh);
    if (!isOut(px, py)) continue;
    const len = 10 + rnd(i, 4) * 18;
    g.strokeStyle = withAlpha(C.mgSandLight, 0.45 + rnd(i, 5) * 0.25);
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + len, py + len * 0.18); g.stroke();
  }
  // 모래 회오리: 바깥 칸 사이를 천천히 옮겨 다님(14초에 한 구간)
  if (!c.outdoor.length) return;
  for (let i = 0; i < 3; i++) {
    const seg = Math.floor(t / 14 + i * 0.37), f = (t / 14 + i * 0.37) % 1;
    const a = c.outdoor[hash(seg, i) % c.outdoor.length], b = c.outdoor[hash(seg + 1, i) % c.outdoor.length];
    const ease = f * f * (3 - 2 * f);
    // 멀면 가까운 쪽 근처만(순간이동처럼 보이지 않게 두 점 사이 직선 대신, 두 점 중 하나 주변을 맴돈다)
    const base = Math.hypot(a[0] - b[0], a[1] - b[1]) > 18 ? a : null;
    const wx = (base ? base[0] + Math.sin(t * 0.3 + i) * 4 : a[0] + (b[0] - a[0]) * ease) * ts;
    const wy = (base ? base[1] + Math.cos(t * 0.27 + i) * 3 : a[1] + (b[1] - a[1]) * ease) * ts;
    if (!vis(wx - ts * 2, wy - ts * 3, ts * 4, ts * 4) || !isOut(wx, wy)) continue;
    const fade = Math.min(1, f * 6, (1 - f) * 6);
    g.fillStyle = withAlpha(C.void, 0.12 * fade); g.beginPath(); g.ellipse(wx, wy + 4, ts * 0.7, ts * 0.22, 0, 0, TAU); g.fill();
    // 깔때기 모양 고리 줄(뒤쪽 반은 옅게) + 휘도는 모래 알갱이
    g.lineWidth = 1.5;
    for (let j = 0; j < 6; j++) {
      const hgt = j / 6, rad = (0.22 + hgt * 0.8) * ts, yy = wy - hgt * ts * 2.2, sp = t * 5 + j;
      g.strokeStyle = withAlpha(C.mgSandDark, (0.55 - hgt * 0.25) * fade);
      g.beginPath(); g.ellipse(wx + Math.sin(sp * 0.5) * 3, yy, rad, rad * 0.28, 0, (sp % TAU), (sp % TAU) + 3.6); g.stroke();
    }
    for (let j = 0; j < 22; j++) {
      const hgt = j / 22, ang = t * 6 + j * 1.3;
      const rad = (0.2 + hgt * 0.8) * ts;
      g.fillStyle = withAlpha(j % 3 ? C.mgSandDark : C.mapRockSeam, (0.8 - hgt * 0.4) * fade);
      g.beginPath(); g.arc(wx + Math.cos(ang) * rad, yy0(wy, hgt, ts) + Math.sin(ang) * rad * 0.3, 1.8 + hgt * 1.4, 0, TAU); g.fill();
    }
  }
}
