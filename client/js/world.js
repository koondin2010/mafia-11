// 클라 월드 상태 — 맵 로드, 내 캐릭터 예측 + 서버 보정(seq/ack), 다른 플레이어 보간(약 100ms 버퍼).
// 위치는 서버가 진실이다. 여기는 지연을 숨기기 위한 연출용 사본.
import { WORLD } from '/shared/constants.js';
import { makeGrid, stepPlayer, normalizeInput } from '/shared/physics.js';

const INTERP_DELAY_MS = 100;
const SNAP_DIST = WORLD.TILE * 2; // 이보다 크게 어긋나면 즉시 스냅
const mapCache = new Map();

/** GET /api/map/:id → 디코딩된 맵 (한 번만 받는다) */
export async function loadMap(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  const res = await fetch(`/api/map/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('맵을 불러오지 못했어요');
  const data = await res.json();
  const n = data.width * data.height;
  const roomGrid = new Int16Array(n);
  for (let i = 0; i < n; i++) { const c = data.roomGrid.charCodeAt(i); roomGrid[i] = c === 46 ? -1 : c - 97; }
  const map = { ...data, roomGrid, grid: makeGrid(data), tileCodes: data.tiles };
  mapCache.set(id, map);
  return map;
}

export function roomAt(map, x, y) {
  const tx = Math.floor(x / map.tileSize), ty = Math.floor(y / map.tileSize);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return null;
  const i = map.roomGrid[ty * map.width + tx];
  return i >= 0 ? map.rooms[i] : null;
}

export function createWorld(map) {
  return {
    map,
    ready: false,
    self: { x: 0, y: 0 }, // 예측 위치(서버 보정 반영)
    offset: { x: 0, y: 0 }, // 보정 시 튐을 숨기는 시각 오프셋(점점 0으로)
    facing: 1,
    moving: false,
    walk: 0,
    history: [], // { seq, dx, dy, dt } — ack 이후 재적용
    seq: 0,
    lastSent: { dx: 0, dy: 0 },
    lastSentAt: 0,
    others: new Map(), // id → { buf: [{t,x,y,facing,moving}], x, y, facing, moving, walk }
    lastTick: -1,
  };
}

const q3 = (v) => Math.round(v * 1000) / 1000;

/**
 * 매 프레임: 입력 전송(변화 시 즉시, 이동 중이면 40ms마다) + 내 캐릭터 예측
 * @returns {boolean} 입력을 보냈는지
 */
export function predict(world, raw, dt, now, { send, moveSpeed, active }) {
  const v = active ? normalizeInput(raw.dx, raw.dy) : { dx: 0, dy: 0 };
  const dx = q3(v.dx), dy = q3(v.dy);
  const changed = dx !== world.lastSent.dx || dy !== world.lastSent.dy;
  let sent = false;
  if (active && (changed || ((dx || dy) && now - world.lastSentAt >= 40))) {
    world.seq += 1;
    send({ seq: world.seq, dx, dy });
    world.lastSent = { dx, dy };
    world.lastSentAt = now;
    sent = true;
  }
  if (!active || !world.ready) { world.moving = false; return sent; }
  const bx = world.self.x, by = world.self.y;
  if (dx || dy) {
    world.history.push({ seq: world.seq, dx, dy, dt });
    if (world.history.length > 240) world.history.shift();
    stepPlayer(world.map.grid, world.self, dx, dy, dt, moveSpeed);
  }
  world.moving = Math.hypot(world.self.x - bx, world.self.y - by) > 0.05;
  if (dx < -0.01) world.facing = -1; else if (dx > 0.01) world.facing = 1;
  if (world.moving) world.walk += dt;
  const k = Math.exp(-dt * 10);
  world.offset.x *= k; world.offset.y *= k;
  return sent;
}

/** 서버 스냅샷 반영: 내 위치 보정(재적용) + 다른 플레이어 보간 버퍼 */
export function applySnapshot(world, snap, now, moveSpeed) {
  if (snap.tick <= world.lastTick) return;
  world.lastTick = snap.tick;

  // ── 내 캐릭터: 서버 위치에서 ack 이후 입력을 다시 적용 ──
  const p = { x: snap.self.x, y: snap.self.y };
  world.history = world.history.filter((h) => h.seq > snap.ack);
  for (const h of world.history) stepPlayer(world.map.grid, p, h.dx, h.dy, h.dt, moveSpeed);
  if (!world.ready) {
    world.ready = true;
    world.offset.x = world.offset.y = 0;
  } else {
    const ex = world.self.x + world.offset.x - p.x, ey = world.self.y + world.offset.y - p.y;
    if (Math.hypot(ex, ey) > SNAP_DIST) { world.offset.x = 0; world.offset.y = 0; }
    else { world.offset.x = ex; world.offset.y = ey; }
  }
  world.self.x = p.x; world.self.y = p.y;

  // ── 다른 플레이어: 시야 안에 있는 사람만 온다 ──
  const seen = new Set();
  for (const o of snap.others) {
    seen.add(o.id);
    let e = world.others.get(o.id);
    if (!e) { e = { buf: [], x: o.x, y: o.y, facing: o.facing, moving: o.moving, walk: 0 }; world.others.set(o.id, e); }
    const last = e.buf[e.buf.length - 1];
    if (last && Math.hypot(last.x - o.x, last.y - o.y) > SNAP_DIST) e.buf.length = 0; // 순간이동 → 보간 없이
    e.buf.push({ t: now, x: o.x, y: o.y, facing: o.facing, moving: o.moving });
    if (e.buf.length > 20) e.buf.shift();
  }
  for (const id of world.others.keys()) if (!seen.has(id)) world.others.delete(id);
}

/** 다른 플레이어 표시 위치 = 100ms 전 시점의 보간값 */
export function sampleOthers(world, now, dt) {
  const rt = now - INTERP_DELAY_MS;
  for (const e of world.others.values()) {
    const b = e.buf;
    if (!b.length) continue;
    while (b.length >= 2 && b[1].t <= rt) b.shift();
    let s;
    if (b.length >= 2 && b[0].t <= rt) {
      const a = b[0], c = b[1];
      const k = Math.min(1, (rt - a.t) / Math.max(1, c.t - a.t));
      s = { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, facing: c.facing, moving: a.moving || c.moving };
    } else {
      s = b[0];
    }
    e.x = s.x; e.y = s.y; e.facing = s.facing; e.moving = s.moving;
    if (e.moving) e.walk += dt;
  }
}

export function resetPrediction(world) {
  world.history.length = 0;
  world.offset.x = world.offset.y = 0;
  world.ready = false;
  world.others.clear();
  world.lastTick = -1;
}
