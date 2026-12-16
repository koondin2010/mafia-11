// 굴러오는 돌(고대 사원) — 표시·소리 전용. 판정은 서버(server/systems/boulders.js), 위치 식은 shared/boulder.js를 같이 쓴다.
//  - 쉬는 돌: 각 돌 길 시작의 돌문 안에 박혀 있다(부서진 뒤엔 2초에 걸쳐 다시 나타남)
//  - warn: 돌문이 열리며 돌이 흔들리고 먼지가 떨어진다 · 땅 울림 소리
//  - roll: 새긴 줄이 돌아가며(진행 거리 / 반지름) 굴러오고, 뒤로 먼지가 남는다 · 가까울수록 크게 쿵쿵 + 화면 흔들림
//  - crumble: 끝에서 조각으로 흩어진다 · 부서지는 소리
// 돌은 모두에게 오는 정보(snap.rolling)라 소리를 거리로만 줄인다. 그림은 시야 안개가 덮는다.
import { BOULDER, boulderAt } from '/shared/boulder.js';
import { WORLD } from '/shared/constants.js';
import { withAlpha } from './render/palette.js';
import { sfx } from './sound.js';

const TAU = Math.PI * 2;
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };

/** 스냅샷 → world.rolling(Map id → {track, base, at}) · world.boulderReadyMs */
export function syncBoulders(world, snap, now) {
  world.boulderReadyMs = snap.boulderReadyMs ?? null;
  world.rolling ??= new Map();
  world.boulderEnded ??= new Map(); // track → 로컬 시각(쉬는 돌이 다시 나타나는 연출)
  const seen = new Set();
  for (const r of snap.rolling ?? []) {
    seen.add(r.id);
    const cur = world.rolling.get(r.id);
    if (!cur) world.rolling.set(r.id, { id: r.id, track: r.track, base: r.ms, at: now, sounded: {} });
    else if (Math.abs(cur.base + (now - cur.at) - r.ms) > 250) { cur.base = r.ms; cur.at = now; } // 크게 어긋날 때만 맞춤(부드럽게)
  }
  for (const [id, r] of world.rolling) if (!seen.has(id)) { world.rolling.delete(id); world.boulderEnded.set(r.track, now); }
}

const msOf = (r, now) => r.base + (now - r.at);

/** 매 프레임: 소리 + 흔들림 세기(0이면 없음) — 내 위치(px)로 거리 감쇠 */
export function boulderAudio(world, now, me) {
  if (!world.rolling?.size || !world.map?.boulders) return 0;
  let shake = 0;
  for (const r of world.rolling.values()) {
    const track = world.map.boulders.find((b) => b.id === r.track);
    if (!track) continue;
    const st = boulderAt(track, msOf(r, now));
    const ts = WORLD.TILE;
    const d = me ? Math.hypot(st.x * ts - me.x, st.y * ts - me.y) / ts : 99; // 타일
    const vol = Math.max(0.12, Math.min(1, 1.15 - d / 28)); // 맵 어디서나 들리지만 멀면 작게
    if (st.state === 'warn' && !r.sounded.gate) { r.sounded.gate = true; sfx('boulderGate', { volume: vol }); }
    if (st.state === 'roll') {
      if (!r.sounded.next || now >= r.sounded.next) { r.sounded.next = now + 360; sfx('boulderRoll', { volume: vol }); }
      if (d < 9) shake = Math.max(shake, (9 - d) * 0.7);
    }
    if (st.state === 'crumble' && !r.sounded.crash) { r.sounded.crash = true; sfx('boulderCrash', { volume: vol }); if (d < 9) shake = Math.max(shake, 5); }
  }
  return shake;
}

/** 돌 하나(3/4 시점 공) — 굴러간 거리 s(타일)로 새긴 줄이 돈다 */
function drawStone(g, x, y, R, roll, dir, C, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = withAlpha(C.void, 0.3); g.beginPath(); g.ellipse(x + 3, y + R * 0.15, R * 1.02, R * 0.36, 0, 0, TAU); g.fill(); // 그림자
  const cy = y - R * 0.78;
  const gr = g.createRadialGradient(x - R * 0.35, cy - R * 0.4, R * 0.15, x, cy, R);
  gr.addColorStop(0, C.mapBoulderHi); gr.addColorStop(0.55, C.mapBoulder); gr.addColorStop(1, C.mapBoulderLo);
  g.fillStyle = gr; g.beginPath(); g.arc(x, cy, R, 0, TAU); g.fill();
  // 새긴 띠·문양: 구르는 방향 축으로 도는 줄(가로로 굴러가면 세로줄이 흐르고, 세로면 가로줄이 흐른다)
  g.beginPath(); g.arc(x, cy, R, 0, TAU); g.clip();
  g.strokeStyle = withAlpha(C.mapBoulderLo, 0.85); g.lineWidth = 2.2;
  for (let i = 0; i < 4; i++) {
    const ph = (roll + i * (Math.PI / 2)) % TAU;
    const off = Math.cos(ph) * R; // -R..R
    if (Math.sin(ph) < 0) continue; // 앞면만
    g.beginPath();
    if (dir === 'h') g.ellipse(x + off, cy, Math.max(0.5, Math.abs(Math.sin(ph)) * R * 0.32), R, 0, 0, TAU);
    else g.ellipse(x, cy + off * 0.9, R, Math.max(0.5, Math.abs(Math.sin(ph)) * R * 0.3), 0, 0, TAU);
    g.stroke();
  }
  // 금 박힌 눈 하나(문양 돌) — 앞면에 있을 때만
  const ep = roll % TAU, es = Math.sin(ep);
  if (es > 0.2) {
    const ex = dir === 'h' ? x + Math.cos(ep) * R * 0.6 : x, ey = dir === 'h' ? cy : cy + Math.cos(ep) * R * 0.55;
    g.fillStyle = withAlpha(C.mapGold, 0.9); g.beginPath(); g.arc(ex, ey, R * 0.16 * es, 0, TAU); g.fill();
  }
  g.fillStyle = withAlpha(C.mapPaper, 0.16); g.beginPath(); g.ellipse(x - R * 0.35, cy - R * 0.45, R * 0.35, R * 0.2, -0.5, 0, TAU); g.fill();
  g.restore();
}

/**
 * @param world  {map, rolling, boulderEnded}
 * @param cull   (x, y) → 화면 근처인지(px)
 */
export function drawBoulders(g, world, now, C, { still = false, cull = null } = {}) {
  const map = world.map;
  if (!map?.boulders?.length) return;
  const ts = WORLD.TILE, R = BOULDER.RADIUS_TILES * ts;
  const active = new Map();
  for (const r of world.rolling?.values() ?? []) active.set(r.track, r);
  for (const track of map.boulders) {
    const s0 = track.path[0], s1 = track.path[1];
    const dir = s0.y === s1.y ? 'h' : 'v';
    const back = { x: -Math.sign(s1.x - s0.x), y: -Math.sign(s1.y - s0.y) };
    const r = active.get(track.id);
    if (!r) { // 쉬는 돌: 돌문 안쪽(시작보다 반 칸 뒤)
      const px = (s0.x + back.x * 0.4) * ts, py = (s0.y + back.y * 0.4) * ts;
      if (cull && !cull(px, py)) continue;
      const ended = world.boulderEnded?.get(track.id);
      const a = ended == null ? 1 : Math.min(1, (now - ended) / 2000);
      drawStone(g, px, py + R * 0.78 - 6, R, 0, dir, C, a);
      continue;
    }
    const st = boulderAt(track, msOf(r, now));
    const px = st.x * ts, py = st.y * ts;
    if (cull && !cull(px, py)) continue;
    const seed = hash(track.id.length, r.id.length);
    if (st.state === 'warn') {
      const amp = still ? 0 : 1.5 + st.k * 2.5;
      const jx = Math.sin(now / 37) * amp, jy = Math.cos(now / 53) * amp * 0.5;
      const sx = (s0.x + back.x * 0.4 * (1 - st.k)) * ts, sy = (s0.y + back.y * 0.4 * (1 - st.k)) * ts;
      // 위에서 떨어지는 돌가루
      for (let i = 0; i < 10; i++) {
        const h = hash(seed + i, 5);
        const ph = still ? 0.5 : ((now / 600 + (h % 100) / 100) % 1);
        g.fillStyle = withAlpha(i % 2 ? C.mapBoulderHi : C.mapBoulder, 0.75 * (1 - ph));
        g.fillRect(sx + ((h >> 4) % 50) - 25, sy - R * 2 + ph * R * 2, 2, 2.5);
      }
      drawStone(g, sx + jx, sy + R * 0.78 - 6 + jy, R, 0, dir, C);
    } else if (st.state === 'roll') {
      // 뒤로 남는 먼지(진행 반대쪽으로 흩어지며 옅어짐)
      const puffs = still ? 0 : 7;
      for (let i = 1; i <= puffs; i++) {
        const k = i / puffs;
        const bx = px - st.dx * k * R * 2.4, by = py - st.dy * k * R * 2.4;
        const h = hash(seed + i, Math.floor(now / 140));
        g.fillStyle = withAlpha(C.mapBoulderHi, 0.32 * (1 - k));
        g.beginPath(); g.ellipse(bx + ((h % 9) - 4), by - 4 + ((h >> 5) % 5), R * (0.35 + k * 0.5), R * (0.18 + k * 0.22), 0, 0, TAU); g.fill();
      }
      const sign = dir === 'h' ? Math.sign(st.dx) : Math.sign(st.dy);
      drawStone(g, px, py, R, still ? 0 : (st.s / BOULDER.RADIUS_TILES) * sign, dir, C);
    } else if (st.state === 'crumble') {
      // 조각이 앞쪽으로 흩어지며 가라앉음 + 먼지 구름
      const e = 1 - (1 - st.k) * (1 - st.k);
      g.fillStyle = withAlpha(C.mapBoulderHi, 0.35 * (1 - st.k));
      g.beginPath(); g.ellipse(px, py - 6, R * (1 + e * 1.4), R * (0.5 + e * 0.6), 0, 0, TAU); g.fill();
      for (let i = 0; i < 12; i++) {
        const h = hash(seed + i, 9);
        const a = (h % 628) / 100, sp = 0.6 + ((h >> 9) % 60) / 60;
        const fx = px + Math.cos(a) * R * 1.6 * e * sp + st.dx * R * e;
        const fy = py - R * 0.6 + Math.sin(a) * R * 0.7 * e * sp + e * R * 0.5;
        const size = R * (0.22 + ((h >> 4) % 10) / 40) * (1 - st.k * 0.3);
        g.fillStyle = i % 3 ? C.mapBoulder : C.mapBoulderLo;
        g.globalAlpha = 1 - st.k * 0.6;
        g.beginPath(); g.moveTo(fx - size, fy); g.lineTo(fx - size * 0.2, fy - size * 0.9); g.lineTo(fx + size, fy - size * 0.3); g.lineTo(fx + size * 0.4, fy + size * 0.6); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
}

/** 미니맵·전체 지도: 지금 굴러오는 돌 위치(타일) */
export function boulderPositions(world, now) {
  const out = [];
  for (const r of world.rolling?.values() ?? []) {
    const track = world.map?.boulders?.find((b) => b.id === r.track);
    if (!track) continue;
    const st = boulderAt(track, msOf(r, now));
    if (st.state !== 'gone') out.push({ x: st.x, y: st.y });
  }
  return out;
}
