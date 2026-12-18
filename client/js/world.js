// 클라 월드 상태 — 맵 로드, 내 캐릭터 예측 + 서버 보정(seq/ack), 다른 플레이어 보간(약 100ms 버퍼).
// 위치는 서버가 진실이다. 여기는 지연을 숨기기 위한 연출용 사본.
import { syncBoulders } from './boulderUi.js';
import { WORLD } from '/shared/constants.js';
import { makeGrid, stepPlayer, normalizeInput } from '/shared/physics.js';

const INTERP_DELAY_MS = 120; // 스냅샷 2개 + 흔들림 여유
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
  const bits = (str) => { if (!str) return null; const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = str.charCodeAt(i) === 49 ? 1 : 0; return a; };
  const map = { ...data, roomGrid, grid: makeGrid(data), tileCodes: data.tiles, outdoorArr: bits(data.outdoor), inHullArr: bits(data.inHull), look: data.look ?? 'ship' };
  mapCache.set(id, map);
  return map;
}

export function roomAt(map, x, y) {
  const tx = Math.floor(x / map.tileSize), ty = Math.floor(y / map.tileSize);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return null;
  const i = map.roomGrid[ty * map.width + tx];
  return i >= 0 ? map.rooms[i] : null;
}

const STEP = 1 / WORLD.INPUT_HZ; // 입력 1개 = 이동 STEP초 (서버와 동일)
const MAX_ACC = 0.25; // 프레임이 크게 밀려도 한 번에 따라잡는 최대 시간

export function createWorld(map) {
  // 맵은 탭 안에서 캐시된다 — 지난 판에 닫혀 있던 문을 연다
  for (const d of map.doors ?? []) for (const [x, y] of d.tiles) { const i = y * map.grid.width + x; map.grid.solid[i] = 0; map.grid.opaque[i] = 0; }
  return {
    map,
    ready: false,
    self: { x: 0, y: 0 }, // 예측 위치(고정 스텝 시뮬레이션 결과, 서버 보정 반영)
    prev: { x: 0, y: 0 }, // 직전 스텝 위치 — 화면에는 prev→self 사이를 보간해서 그린다
    draw: { x: 0, y: 0 }, // 이번 프레임에 그릴 위치
    offset: { x: 0, y: 0 }, // 보정 시 튐을 숨기는 시각 오프셋(점점 0으로)
    acc: 0,
    facing: 1,
    moving: false,
    movedAt: -Infinity,
    walk: 0,
    history: [], // { seq, dx, dy } — 서버가 아직 처리 안 한(ack 이후) 입력. 각각 STEP초 분량
    seq: 0,
    others: new Map(), // id → { buf: [{t,x,y,facing,moving}], x, y, facing, moving, walk }
    lastTick: -1,
    clockOffset: null, // (로컬 시각 - 서버 시각) 추정값
    alive: true, // 서버 self.alive — false면 유령(벽 무시 이동)
    bodies: [], // 이번 스냅샷에 보이는 시체 [{id,color,x,y}]
    splats: [], // 킬 튀김 연출 [{id,x,y,at}] (서버가 fresh로 표시한 시체 → 한 번만)
    splatSeen: new Set(),
    cooldowns: {}, // abilityId → 남은 ms (스냅샷 수신 시각 기준)
    cooldownAt: 0, // cooldowns를 받은 로컬 시각
    vent: null, // 내가 들어가 있는 벤트 id (서버 self.vent)
    uses: {}, // 횟수 제한 능력의 남은 횟수 (서버 self.uses)
    emergencyMs: 0, // 긴급 버튼 공용 쿨타임 남은 ms (emergencyAt 기준)
    emergencyAt: 0,
    ventFx: [], // 시야 안 벤트 열림 연출 [{x,y,at(로컬)}]
    ventFxSeen: new Set(),
    shots: [], // 총격 연출 [{id, x1,y1,x2,y2 | 없음(소리만), d, at, fresh}]
    shotSeen: new Set(),
    booms: [], // 폭발 연출 [{id, x?,y? | 없음(소리만), d, at, fresh}]
    boomSeen: new Set(),
    bomb: null, // 내가 든 폭탄 {id, passMs, leftMs?} (bombAt 기준, 알아챈 뒤부터)
    bombAt: 0,
    infected: false, // 내가 역병 발병 상태(모두에게 초록 연출)
    progress: null, // 미션 진행도 {done,total} — 설정(missionBarMode)이 hidden이면 null
    unlocked: new Set(), // 해금된 잠긴 능력 (스파이 골드건)
    sabotage: null, // 진행 중인 위기 {kind, leftMs?} (sabotageAt 기준. 정전은 leftMs 없음)
    blackout: 1, // 정전 시야 배율 (1 = 그대로)
    sabotageAt: 0,
    sabotageReadyMs: null, // canSabotage 직업만: 위기 공용 쿨타임
    doorReadyMs: null, // canSabotage 직업만: { roomId: ms | -1(닫힘) }
    doorsClosed: new Set(), // 닫힌 문 id
    air: null, outdoor: false, suffocate: null, suffocateAt: null, // 사막 산소통
    transit: null, // 에어록 통과 중 {side, at(로컬)} · 케이블카 {kind:'cable', cableId, side, dur, at}
    sandPiles: new Map(), // 질식 자리 모래 더미(장식) id → {x, y, at(로컬)} — 한 번 보면 판 내내 기억
    hatchFx: [], hatchSeen: new Set(), // 해치 열림 연출 [{id(에어록), side, at}]
  };
}

/** 닫힌 문 → 충돌·시야 그리드에 반영 (서버와 같은 규칙: 문 타일은 원래 복도) */
export function syncDoors(world, closedIds) {
  const next = new Set(closedIds ?? []);
  const prev = world.doorsClosed;
  if (next.size === prev.size && [...next].every((id) => prev.has(id))) return false;
  const g = world.map.grid;
  for (const d of world.map.doors ?? []) {
    const closed = next.has(d.id);
    if (closed === prev.has(d.id)) continue;
    for (const [x, y] of d.tiles) { const i = y * g.width + x; g.solid[i] = closed ? 1 : 0; g.opaque[i] = closed ? 1 : 0; }
  }
  world.doorsClosed = next;
  return true;
}

const q3 = (v) => Math.round(v * 1000) / 1000;

/**
 * 매 프레임: 고정 스텝(1/INPUT_HZ초)마다 입력 1개를 보내고 같은 입력으로 내 캐릭터를 예측 이동.
 * 이동 중일 때만 보낸다(멈춰 있으면 0회). 최대 INPUT_HZ회/초.
 */
export function predict(world, raw, dt, now, { send, moveSpeed, active }) {
  const v = active ? normalizeInput(raw.dx, raw.dy) : { dx: 0, dy: 0 };
  const dx = q3(v.dx), dy = q3(v.dy);
  world.acc = Math.min(MAX_ACC, world.acc + dt);
  if (!world.ready) { world.acc = 0; world.moving = false; return; }
  while (world.acc >= STEP) {
    world.acc -= STEP;
    world.prev.x = world.self.x; world.prev.y = world.self.y;
    if (!active || (!dx && !dy)) continue;
    world.seq += 1;
    send({ seq: world.seq, dx, dy });
    world.history.push({ seq: world.seq, dx, dy });
    if (world.history.length > 120) world.history.shift();
    const bx = world.self.x, by = world.self.y;
    stepPlayer(world.map.grid, world.self, dx, dy, STEP, moveSpeed * (world.alive ? world.speedMul ?? 1 : 1), !world.alive);
    if (Math.hypot(world.self.x - bx, world.self.y - by) > 0.05) world.movedAt = now;
  }
  if (dx < -0.01) world.facing = -1; else if (dx > 0.01) world.facing = 1;
  world.moving = now - world.movedAt < 120;
  if (world.moving) world.walk += dt;
  const k = Math.exp(-dt * 12);
  world.offset.x *= k; world.offset.y *= k;
  const a = world.acc / STEP;
  world.draw.x = world.prev.x + (world.self.x - world.prev.x) * a + world.offset.x;
  world.draw.y = world.prev.y + (world.self.y - world.prev.y) * a + world.offset.y;
}

const st0 = (snap) => snap.st ?? snap.tick * (1000 / WORLD.TICK_HZ);

/** 서버 스냅샷 반영: 내 위치 보정(ack 이후 입력 재적용) + 다른 플레이어 보간 버퍼 */
export function applySnapshot(world, snap, now, moveSpeed) {
  if (snap.tick <= world.lastTick) return;
  world.lastTick = snap.tick;
  // 포자·빈 산소통으로 느려진 배율 — 서버가 정한 값을 그대로 예측에도 쓴다
  world.speedMul = snap.self?.speedMul ?? 1;
  world.air = snap.self?.air ?? null; // 사막 기지: 남은 산소통(ms, 바깥·통과 중에만)
  world.outdoor = !!snap.self?.outdoor;
  world.suffocate = snap.self?.suffocate ?? null; // 산소통이 다 떨어진 뒤 흐른 ms(질식 중)
  world.suffocateAt = world.suffocate == null ? null : now - world.suffocate;
  const tr = snap.self?.transit ?? null; // 에어록 통과 중 {side, ms}
  if (tr && !world.transit) world.history.length = 0; // 서버가 옮긴다 → 예측 버림
  world.transit = tr ? { ...tr, at: now - tr.ms } : null; // 협곡 케이블카면 {kind:'cable', cableId, side, dur}도
  syncBoulders(world, snap, now); // 사원: 굴러오는 돌(모두에게) · 다음 돌까지(마피아팀)
  for (const s of snap.sandPiles ?? []) if (!world.sandPiles.has(s.id)) world.sandPiles.set(s.id, { x: s.x, y: s.y, at: now - s.age });
  for (const f of snap.hatchFx ?? []) {
    const key = `${f.id}:${f.side}:${Math.round((st0(snap) - f.age) / 200)}`;
    if (world.hatchSeen.has(key)) continue;
    world.hatchSeen.add(key);
    world.hatchFx.push({ id: f.id, side: f.side, at: now - f.age, fresh: true });
  }

  // 서버 시각 ↔ 로컬 시각 차이 추정: 가장 빨리 도착한 패킷 기준(지연 최소값), 천천히 위로 따라감
  const st = snap.st ?? snap.tick * (1000 / WORLD.TICK_HZ);
  const sample = now - st;
  if (world.clockOffset === null || sample < world.clockOffset) world.clockOffset = sample;
  else world.clockOffset += (sample - world.clockOffset) * 0.02;

  if ((snap.self.alive === false) === world.alive) world.history.length = 0; // 사망·되살아남(체험 모드) 순간: 예측 버리고 서버 위치로
  world.alive = snap.self.alive !== false;
  world.bodies = snap.bodies ?? [];
  for (const b of world.bodies) {
    if (!b.fresh || b.burnt || world.splatSeen.has(b.id)) continue; // 탄 시체는 폭발 연출이 대신한다
    world.splatSeen.add(b.id);
    world.splats.push({ id: b.id, x: b.x, y: b.y, at: now });
  }
  world.cooldowns = snap.self.cooldowns ?? {};
  world.cooldownAt = now;
  world.progress = snap.progress ?? null;
  const prevVent = world.vent;
  world.vent = snap.self.vent ?? null;
  if (world.vent !== prevVent) world.history.length = 0; // 벤트 출입·이동: 서버가 위치를 옮긴다 → 예측 버림
  world.uses = snap.self.uses ?? {};
  world.ventLeft = snap.self.ventLeft ?? null; // 벤트 체류 남은 ms(기계공) — ventTimeLeft로 매끄럽게
  world.ventTotal = snap.self.ventTotal ?? 0;
  world.emergencyMs = snap.emergencyRemainingMs ?? 0;
  world.emergencyAt = now;
  world.emergencyLeft = snap.self?.emergencyLeft ?? null; // 남은 긴급 회의 횟수(null = 무제한)
  for (const f of snap.ventFx ?? []) {
    const key = `${f.x},${f.y},${Math.round((st - f.age) / 100)}`;
    if (world.ventFxSeen.has(key)) continue;
    world.ventFxSeen.add(key);
    world.ventFx.push({ x: f.x, y: f.y, at: now - f.age, fresh: true, kind: f.kind, id: f.id, color: f.color, facing: f.facing });
  }
  if (world.ventFxSeen.size > 200) world.ventFxSeen.clear();
  for (const f of snap.shots ?? []) {
    if (world.shotSeen.has(f.id)) continue;
    world.shotSeen.add(f.id);
    world.shots.push({ ...f, at: now - f.age, fresh: true });
  }
  if (world.shotSeen.size > 100) world.shotSeen = new Set([...world.shotSeen].slice(-50));
  for (const f of snap.booms ?? []) {
    if (world.boomSeen.has(f.id)) continue;
    world.boomSeen.add(f.id);
    world.booms.push({ ...f, at: now - f.age, fresh: true });
  }
  world.bomb = snap.self.bomb ?? null;
  world.whistleTo = snap.self.whistleTo ?? null; // 휘슬 건 사람(휘슬블로어 본인만)
  world.pointers = snap.self.pointers ?? null; // 능력 화살표(본인만)
  world.waiting = new Set(snap.self.waiting ?? []); // 화살표가 끝나야 쿨타임이 도는 능력
  world.bombAt = now;
  world.infected = !!snap.self.infected;
  world.unlocked = new Set(snap.self.unlocked ?? []);
  world.sabotage = snap.sabotage ?? null;
  world.blackout = snap.blackout ?? 1;
  world.eatenBy = snap.self.eatenBy ?? null; // 배 속: 삼킨 사람 id (나는 그리지 않고 그 사람 시야로 본다)
  world.belly = snap.self.belly ?? 0; // 내가 삼킨 사람 수
  world.visionTiles = snap.self.visionTiles ?? null; // 배 속이면 삼킨 사람의 시야 반경 // 정전으로 줄어든 내 시야 배율(목표값 — 화면은 game.js가 천천히 따라간다)
  world.sabotageAt = now;
  world.sabotageReadyMs = snap.sabotageReadyMs ?? null;
  world.doorReadyMs = snap.doorReadyMs ?? null;
  syncDoors(world, snap.doorsClosed);

  // ── 내 캐릭터: 서버 위치에서 ack 이후 입력을 다시 적용 (같은 STEP으로 계산하므로 보통 오차 0) ──
  const p = { x: snap.self.x, y: snap.self.y };
  world.history = world.history.filter((h) => h.seq > snap.ack);
  for (const h of world.history) stepPlayer(world.map.grid, p, h.dx, h.dy, STEP, moveSpeed * (world.alive ? world.speedMul : 1), !world.alive);
  if (!world.ready) {
    world.ready = true;
    world.offset.x = world.offset.y = 0;
    world.prev.x = p.x; world.prev.y = p.y;
    world.self.x = p.x; world.self.y = p.y;
    world.draw.x = p.x; world.draw.y = p.y;
    return applyOthers(world, snap);
  }
  const ex = world.self.x - p.x, ey = world.self.y - p.y;
  world.lastErr = Math.hypot(ex, ey); // 측정용
  if (Math.abs(ex) > 0.01 || Math.abs(ey) > 0.01) {
    if (Math.hypot(ex, ey) > SNAP_DIST) { world.offset.x = 0; world.offset.y = 0; }
    else { world.offset.x += ex; world.offset.y += ey; }
    world.prev.x -= ex; world.prev.y -= ey;
    world.self.x = p.x; world.self.y = p.y;
  }
  applyOthers(world, snap);
}

function applyOthers(world, snap) {
  const st = snap.st ?? snap.tick * (1000 / WORLD.TICK_HZ);
  const seen = new Set();
  for (const o of snap.others) {
    seen.add(o.id);
    let e = world.others.get(o.id);
    if (!e) { e = { buf: [], x: o.x, y: o.y, facing: o.facing, moving: o.moving, walk: 0 }; world.others.set(o.id, e); }
    e.ghost = !!o.ghost;
    e.busy = !!o.busy; // 미션 중(진짜/가짜 구분 없음)
    e.bomb = !!o.bomb; // 폭탄을 든 사람(심은 사람·유령 시점에만 온다)
    e.inVent = !!o.inVent; // 벤트 안 (유령 시점에만 온다)
    e.infected = !!o.infected; // 역병 발병 — 초록 연출
    e.mark = o.mark ?? null; // 표식(군기) — 붙인 사람·유령에게만 온다
    const last = e.buf[e.buf.length - 1];
    if (last && Math.hypot(last.x - o.x, last.y - o.y) > SNAP_DIST) e.buf.length = 0; // 순간이동 → 보간 없이
    e.buf.push({ t: st, x: o.x, y: o.y, facing: o.facing, moving: o.moving });
    if (e.buf.length > 30) e.buf.shift();
  }
  for (const id of world.others.keys()) if (!seen.has(id)) world.others.delete(id);
}

/** 다른 플레이어 표시 위치 = (서버 시각 기준) INTERP_DELAY_MS 전 시점의 보간값 */
export function sampleOthers(world, now, dt) {
  if (world.clockOffset === null) return;
  const rt = now - world.clockOffset - INTERP_DELAY_MS;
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
      s = b[b.length - 1].t <= rt ? b[b.length - 1] : b[0];
    }
    e.x = s.x; e.y = s.y; e.facing = s.facing; e.moving = s.moving;
    if (e.moving) e.walk += dt;
  }
}

/** 남은 쿨타임(ms) — 스냅샷 사이에도 매끄럽게 줄어든다 */
export function cooldownLeft(world, id, now) {
  const ms = world.cooldowns[id];
  return ms ? Math.max(0, ms - (now - world.cooldownAt)) : 0;
}

/** 벤트 체류 남은 비율 0~1 (제한 없는 직업·벤트 밖이면 null) */
export function ventTimeLeft(world, now) {
  if (!world.vent || world.ventLeft === null || world.ventLeft === undefined || !world.ventTotal) return null;
  return Math.max(0, Math.min(1, (world.ventLeft - (now - world.cooldownAt)) / world.ventTotal));
}

export function resetPrediction(world) {
  world.history.length = 0;
  world.offset.x = world.offset.y = 0;
  world.acc = 0;
  world.ready = false;
  world.others.clear();
  world.lastTick = -1;
  world.clockOffset = null;
  world.bodies = [];
  world.splats = [];
  world.splatSeen.clear();
  world.shots = [];
  world.booms = [];
  world.bomb = null;
  world.infected = false;
  world.progress = null;
}
