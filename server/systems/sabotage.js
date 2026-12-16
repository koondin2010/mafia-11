// 사보타주 — 직업 속성 canSabotage(기본 = 마피아팀)만 본다. 직업 ID로 분기하지 않는다.
//   위기(crisis): 전력 차단 / 산소 공급 중단 — 한 번에 하나. 누군가(산 사람) 그 방의 수리 지점에서
//     수리 미션(SABOTAGE.CRISES[kind].type/params)을 끝내야 끝난다. 위기 성격은 정의의 속성으로만 갈린다:
//     - timed(산소): 제한 시간(sabotageTime) 안에 못 고치면 마피아 승리. 긴급 버튼 불가(신고는 가능).
//       회의가 열리면 멈추고, 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다.
//     - blackout(전력): 제한 시간 없음 · 승패와 무관. 고칠 때까지 canSabotage가 아닌 산 사람의 시야가
//       SABOTAGE.BLACKOUT_VISION 배로 줄어든다(blackoutVisionMul). 회의를 지나도 그대로 이어지고, 긴급 버튼도 된다.
//     위기 두 개는 하나의 공용 쿨타임(sabotageCooldown)을 마피아팀 전체가 같이 쓴다 — 고친 뒤부터.
//   문(doors): 레이아웃 doorRooms 방의 출입구(문 하나 = 타일 묶음)를 DOOR_CLOSE_MS 동안 벽으로 만든다(이동·시야 차단).
//     문마다 따로: 다시 열린 뒤 DOOR_COOLDOWN_MS, 게임 시작·회의 끝엔 DOOR_INITIAL_MS.
//     닫히는 순간 문 타일에 걸친 사람은 가장 가까운 빈 칸으로 밀어낸다. 유령은 원래 벽을 통과한다.
//   스냅샷: 모두에게 { sabotage: {kind, leftMs?} | 없음, doorsClosed: [doorId] }, 시야가 줄어든 사람에게 { blackout: 배율 }, canSabotage 직업에게만 { sabotageReadyMs, doorReadyMs{doorId} }.
import { PHASE, SABOTAGE, WORLD } from '../../shared/constants.js';
import { isOutdoorTile } from '../map/buildMap.js';
import { requestBoulder } from './boulders.js';

export function initSabotage(game, now = game.now()) {
  const doorReady = now + SABOTAGE.DOOR_INITIAL_MS / game.timeScale;
  game.sabotage = {
    crisis: null,
    suspended: null, // 회의로 멈춘 위기 kind — 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다
    readyAt: now + ((game.settings.sabotageInitialCooldown ?? 30) * 1000) / game.timeScale, // 설정 '첫 사보타주 대기' // 위기(전력·산소) 공용 — 마피아팀 전체가 같이 쓴다
    doors: new Map((game.map.doors ?? []).map((d) => [d.id, { closedUntil: 0, readyAt: doorReady }])), // 문마다 따로
    lastActionAt: new Map(),
  };
}

/** 위기 객체 — 제한 시간은 timed 위기만 */
function newCrisis(game, kind, now) {
  const def = SABOTAGE.CRISES[kind];
  return { kind, startedAt: now, endsAt: def.timed ? now + (game.settings.sabotageTime * 1000) / game.timeScale : null };
}

const doorById = (game, id) => (game.map.doors ?? []).find((d) => d.id === id);

function setDoorTiles(game, door, closed) {
  const g = game.grid;
  for (const [x, y] of door.tiles) {
    const i = y * g.width + x;
    g.solid[i] = closed ? 1 : 0; // 문 타일은 원래 복도(통과·시야 가능)
    g.opaque[i] = closed ? 1 : 0;
  }
}

/** 닫힌 문 타일에 몸이 걸친 산 사람 → 가장 가까운 빈 칸 중심으로 */
function pushOutOfDoors(game, door) {
  const g = game.grid;
  const TS = WORLD.TILE;
  const r = WORLD.PLAYER_RADIUS;
  const cells = door.tiles;
  for (const p of game.players.values()) {
    if (!p.alive || p.vent) continue;
    const overlaps = cells.some(([x, y]) => {
      const cx = Math.max(x * TS, Math.min(p.x, (x + 1) * TS)), cy = Math.max(y * TS, Math.min(p.y, (y + 1) * TS));
      return Math.hypot(p.x - cx, p.y - cy) < r;
    });
    if (!overlaps) continue;
    const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
    let best = null, bd = Infinity;
    for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
      const nx = tx + ox, ny = ty + oy;
      if (nx < 1 || ny < 1 || nx >= g.width - 1 || ny >= g.height - 1) continue;
      // 중심 칸과 상하좌우가 모두 비어 있어야 몸이 끼지 않는다
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g.solid[(ny + b) * g.width + nx + a])) continue;
      const d = Math.hypot((nx + 0.5) * TS - p.x, (ny + 0.5) * TS - p.y);
      if (d < bd) { bd = d; best = [nx, ny]; }
    }
    if (best) { p.x = (best[0] + 0.5) * TS; p.y = (best[1] + 0.5) * TS; }
  }
}

function openDoor(game, doorId, now, cooldownMs = SABOTAGE.DOOR_COOLDOWN_MS) {
  const st = game.sabotage.doors.get(doorId);
  if (!st || !st.closedUntil) return;
  st.closedUntil = 0;
  st.readyAt = now + cooldownMs / game.timeScale; // 다시 열린 뒤부터 쿨타임
  setDoorTiles(game, doorById(game, doorId), false);
}

/**
 * 사보타주 요청 {kind:'power'|'oxygen'} 또는 {kind:'doors', doorId} 또는 {kind:'boulder', trackId}. reason: phase | noPlayer | role | rate | active | cooldown | badRoom
 * @returns {{ ok: boolean, reason?: string, remainingMs?: number }}
 */
export function requestSabotage(game, playerId, { kind, doorId, trackId } = {}) {
  const now = game.now();
  const s = game.sabotage;
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING || !s) return { ok: false, reason: 'phase' };
  if (!game.getRoleOf(p)?.canSabotage) return { ok: false, reason: 'role' };
  const last = s.lastActionAt.get(p.id) ?? -Infinity;
  if (now - last < SABOTAGE.ACTION_GAP_MS) return { ok: false, reason: 'rate' };
  s.lastActionAt.set(p.id, now);
  if (kind === 'boulder') return requestBoulder(game, trackId, now); // 돌 굴리기(사원) — 위기와 따로
  if (kind === 'doors') {
    const st = s.doors.get(doorId);
    if (!st) return { ok: false, reason: 'badRoom' };
    if (st.closedUntil) return { ok: false, reason: 'active' };
    if (now < st.readyAt) return { ok: false, reason: 'cooldown', remainingMs: Math.ceil(st.readyAt - now) };
    const door = doorById(game, doorId);
    st.closedUntil = now + SABOTAGE.DOOR_CLOSE_MS / game.timeScale;
    setDoorTiles(game, door, true);
    pushOutOfDoors(game, door);
    return { ok: true };
  }
  const def = SABOTAGE.CRISES[kind];
  if (!def || !(game.map.crises ?? []).includes(kind)) return { ok: false, reason: 'badRoom' }; // 이 맵의 위기만
  if (s.crisis || s.suspended) return { ok: false, reason: 'active' };
  if (now < s.readyAt) return { ok: false, reason: 'cooldown', remainingMs: Math.ceil(s.readyAt - now) };
  s.crisis = newCrisis(game, kind, now);
  return { ok: true };
}

/** 수리 완료(missions.js 수리 세션 성공) → 위기 끝 + 공용 쿨타임. 같은 위기를 고치던 다른 사람 세션은 닫는다 */
export function resolveCrisis(game, kind, now = game.now()) {
  const s = game.sabotage;
  if (!s?.crisis || s.crisis.kind !== kind) return false;
  s.crisis = null;
  s.readyAt = now + (game.settings.sabotageCooldown * 1000) / game.timeScale;
  return true;
}

/** 매 틱: 위기 시간 초과 → 마피아 승리, 문 다시 열기 */
export function tickSabotage(game, now = game.now()) {
  const s = game.sabotage;
  if (!s || game.phase !== PHASE.PLAYING) return;
  for (const [id, st] of s.doors) if (st.closedUntil && now >= st.closedUntil) openDoor(game, id, now);
  if (s.crisis?.endsAt && now >= s.crisis.endsAt) {
    s.crisis = null;
    game.endGame('mafia', 'sabotage');
  }
}

/** 회의 시작: 제한 시간 위기는 멈춰 두고(회의 뒤 제한 시간을 처음부터 다시), 정전은 그대로 둔다. 문은 전부 연다 */
export function cancelSabotageForMeeting(game, now = game.now()) {
  const s = game.sabotage;
  if (!s) return;
  if (s.crisis && SABOTAGE.CRISES[s.crisis.kind].timed) {
    s.suspended = s.crisis.kind;
    s.crisis = null;
  }
  for (const id of s.doors.keys()) openDoor(game, id, now, 0);
}

/** 회의가 끝나 PLAYING으로: 멈춘 위기는 제한 시간을 새로 걸고 이어진다. 없으면 공용 쿨타임 다시. 문은 모두 짧은 대기 */
export function afterMeetingSabotage(game, now = game.now()) {
  const s = game.sabotage;
  if (!s) return;
  if (s.suspended) {
    s.crisis = newCrisis(game, s.suspended, now);
    s.suspended = null;
  } else if (!s.crisis) s.readyAt = Math.max(s.readyAt, now + (game.settings.sabotageCooldown * 1000) / game.timeScale);
  for (const st of s.doors.values()) st.readyAt = Math.max(st.readyAt, now + SABOTAGE.DOOR_INITIAL_MS / game.timeScale);
}

export const crisisActive = (game) => !!game.sabotage?.crisis;
/** 긴급 버튼을 막는가 — 위기(정전·산소)가 진행 중이면 언제나(10.10). 문 닫기는 해당 없음 */
export const crisisBlocksEmergency = (game) => !!game.sabotage?.crisis;

/**
 * 시야 위기(정전·조명·기지 정전·모래폭풍) 중 이 사람의 시야 배율(1 = 그대로). 직업 속성 canSabotage(마피아팀)는 영향 없음 · 유령은 시야 제한 자체가 없다.
 * 정의의 zone이 'indoor'면 기지 안(바깥 아닌 칸)에서만, 'outdoor'면 바깥에서만.
 */
export function blackoutVisionMul(game, viewer) {
  const c = game.sabotage?.crisis;
  const def = c && SABOTAGE.CRISES[c.kind];
  if (!def?.blackout || !viewer.alive) return 1;
  if (game.getRoleOf(viewer)?.canSabotage) return 1;
  if (def.zone) {
    const out = isOutdoorTile(game.map, Math.floor(viewer.x / WORLD.TILE), Math.floor(viewer.y / WORLD.TILE));
    if ((def.zone === 'outdoor') !== out) return 1;
  }
  return def.visionMul ?? SABOTAGE.BLACKOUT_VISION;
}

/** 위기 slow(포자) 중 이동 속도 배율 — canSabotage는 영향 없음 */
export function crisisSlowMul(game, p) {
  const c = game.sabotage?.crisis;
  const def = c && SABOTAGE.CRISES[c.kind];
  if (!def?.slow || !p.alive || game.getRoleOf(p)?.canSabotage) return 1;
  return def.slow;
}

/** 이 사람의 시야 배율 = 시야 위기 × 빈 산소통(바깥) */
export function visionMulOf(game, p) {
  return blackoutVisionMul(game, p);
}

/** 스냅샷 조각 (수신자별) */
export function sabotageSnapshot(game, viewer, now = game.now()) {
  const s = game.sabotage;
  if (!s) return {};
  const out = {};
  if (s.crisis) out.sabotage = s.crisis.endsAt ? { kind: s.crisis.kind, leftMs: Math.max(0, Math.ceil(s.crisis.endsAt - now)) } : { kind: s.crisis.kind };
  const eye = viewer.eatenBy ? game.getPlayer(viewer.eatenBy) ?? viewer : viewer; // 배 속이면 삼킨 사람의 눈
  const dim = visionMulOf(game, eye);
  if (dim < 1) out.blackout = dim; // 내 시야가 줄어든 상태(배율) — 시야 위기 × 빈 산소통
  const closed = [];
  for (const [id, st] of s.doors) if (st.closedUntil) closed.push(id);
  if (closed.length) out.doorsClosed = closed;
  if (game.getRoleOf(viewer)?.canSabotage) {
    out.sabotageReadyMs = Math.max(0, Math.ceil(s.readyAt - now));
    const doorReady = {};
    for (const [id, st] of s.doors) doorReady[id] = st.closedUntil ? -1 : Math.max(0, Math.ceil(st.readyAt - now)); // -1 = 지금 닫혀 있음
    out.doorReadyMs = doorReady;
  }
  return out;
}
