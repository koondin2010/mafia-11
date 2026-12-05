// 사보타주 — 직업 속성 canSabotage(기본 = 마피아팀)만 본다. 직업 ID로 분기하지 않는다.
//   위기(crisis): 전력 차단 / 산소 공급 중단 — 한 번에 하나. 제한 시간(sabotageTime) 안에 누군가(산 사람) 그 방의
//     수리 지점에서 수리 미션(SABOTAGE.CRISES[kind].type/params — 일반 미션보다 길다)을 끝내야 한다. 못 고치면 마피아 승리.
//     위기 중엔 긴급 버튼 불가(시체 신고는 가능). 회의가 열리면 위기는 멈추고, 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다.
//     위기 두 개는 하나의 공용 쿨타임(sabotageCooldown)을 마피아팀 전체가 같이 쓴다 — 고친 뒤부터.
//   문(doors): 레이아웃 doorRooms 방의 출입구(문 하나 = 타일 묶음)를 DOOR_CLOSE_MS 동안 벽으로 만든다(이동·시야 차단).
//     문마다 따로: 다시 열린 뒤 DOOR_COOLDOWN_MS, 게임 시작·회의 끝엔 DOOR_INITIAL_MS.
//     닫히는 순간 문 타일에 걸친 사람은 가장 가까운 빈 칸으로 밀어낸다. 유령은 원래 벽을 통과한다.
//   스냅샷: 모두에게 { sabotage: {kind, leftMs} | 없음, doorsClosed: [doorId] }, canSabotage 직업에게만 { sabotageReadyMs, doorReadyMs{doorId} }.
import { PHASE, SABOTAGE, WORLD } from '../../shared/constants.js';

export function initSabotage(game, now = game.now()) {
  const doorReady = now + SABOTAGE.DOOR_INITIAL_MS / game.timeScale;
  game.sabotage = {
    crisis: null,
    suspended: null, // 회의로 멈춘 위기 kind — 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다
    readyAt: now + SABOTAGE.INITIAL_MS / game.timeScale, // 위기(전력·산소) 공용 — 마피아팀 전체가 같이 쓴다
    doors: new Map((game.map.doors ?? []).map((d) => [d.id, { closedUntil: 0, readyAt: doorReady }])), // 문마다 따로
    lastActionAt: new Map(),
  };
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
 * 사보타주 요청 {kind:'power'|'oxygen'} 또는 {kind:'doors', doorId}. reason: phase | noPlayer | role | rate | active | cooldown | badRoom
 * @returns {{ ok: boolean, reason?: string, remainingMs?: number }}
 */
export function requestSabotage(game, playerId, { kind, doorId } = {}) {
  const now = game.now();
  const s = game.sabotage;
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING || !s) return { ok: false, reason: 'phase' };
  if (!game.getRoleOf(p)?.canSabotage) return { ok: false, reason: 'role' };
  const last = s.lastActionAt.get(p.id) ?? -Infinity;
  if (now - last < SABOTAGE.ACTION_GAP_MS) return { ok: false, reason: 'rate' };
  s.lastActionAt.set(p.id, now);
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
  if (!def) return { ok: false, reason: 'badRoom' };
  if (s.crisis || s.suspended) return { ok: false, reason: 'active' };
  if (now < s.readyAt) return { ok: false, reason: 'cooldown', remainingMs: Math.ceil(s.readyAt - now) };
  s.crisis = { kind, startedAt: now, endsAt: now + (game.settings.sabotageTime * 1000) / game.timeScale };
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
  if (s.crisis && now >= s.crisis.endsAt) {
    s.crisis = null;
    game.endGame('mafia', 'sabotage');
  }
}

/** 회의 시작: 위기는 멈춰 두고(회의 뒤 제한 시간을 처음부터 다시) 문은 전부 연다 */
export function cancelSabotageForMeeting(game, now = game.now()) {
  const s = game.sabotage;
  if (!s) return;
  if (s.crisis) s.suspended = s.crisis.kind;
  s.crisis = null;
  for (const id of s.doors.keys()) openDoor(game, id, now, 0);
}

/** 회의가 끝나 PLAYING으로: 멈춘 위기는 제한 시간을 새로 걸고 이어진다. 없으면 공용 쿨타임 다시. 문은 모두 짧은 대기 */
export function afterMeetingSabotage(game, now = game.now()) {
  const s = game.sabotage;
  if (!s) return;
  if (s.suspended) {
    s.crisis = { kind: s.suspended, startedAt: now, endsAt: now + (game.settings.sabotageTime * 1000) / game.timeScale };
    s.suspended = null;
  } else s.readyAt = Math.max(s.readyAt, now + (game.settings.sabotageCooldown * 1000) / game.timeScale);
  for (const st of s.doors.values()) st.readyAt = Math.max(st.readyAt, now + SABOTAGE.DOOR_INITIAL_MS / game.timeScale);
}

export const crisisActive = (game) => !!game.sabotage?.crisis;

/** 스냅샷 조각 (수신자별) */
export function sabotageSnapshot(game, viewer, now = game.now()) {
  const s = game.sabotage;
  if (!s) return {};
  const out = {};
  if (s.crisis) out.sabotage = { kind: s.crisis.kind, leftMs: Math.max(0, Math.ceil(s.crisis.endsAt - now)) };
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
