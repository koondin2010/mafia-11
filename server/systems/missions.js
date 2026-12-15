// 미션 시스템 — 배정 · 세션(서버가 퍼즐과 정답을 쥔다) · 진행도 · 승패 연결.
// 직업 ID로 분기하지 않는다: 직업 속성 hasMissions(진짜 미션) / fakeMissions(가짜 목록)만 본다.
//
// 서버 상태
//   player.missions        [{ missionId, stepIndex, doneSteps, fake }]  stepIndex = 지금 해야 할 단계(= 끝난 단계 수)
//   player.missionSession  { missionId, stepIndex, stationId, type, params, secret, startedAt, x, y } | null
//   game.missionStats      { done, total }  진짜 단계만 센다 (유령이 된 시민 포함, 퇴장자의 미완료분은 total에서 뺀다)
//
// 정보 노출 규칙
//   - 목록 payload는 본인에게만, 진짜/가짜 구분 필드 없음(같은 모양).
//   - 퍼즐은 publicPuzzle만 보낸다. secret은 서버에만.
//   - 다른 사람에게는 스냅샷의 busy(세션 중) 하나만 — 진짜/가짜 동일.
import { MISSION, PHASE, S2C, WORLD, SABOTAGE, AIR } from '../../shared/constants.js';
import { getMission, getLocation, stationIdOf, missionsOf, themeOf, isOutdoorMission } from '../../shared/theme.js';
import { hasLineOfSight } from '../../shared/physics.js';
import { randomInt } from 'node:crypto';
import { callRoleHook } from '../roles/index.js';
import { getMissionType } from '../missions/index.js';
import { checkGameEnd } from './gameEnd.js';
import { resolveCrisis } from './sabotage.js';
import { beginTransit } from './air.js';
import { startCable } from './cable.js';

const MAX_SAME_ROOM = 2; // 한 사람 배정 안에서 첫 단계 방이 같은 미션은 최대 2개

const randOf = (game) => game.rand ?? ((n) => randomInt(n));

/** 직업 → 'real' | 'fake' | null */
export function missionKindOf(role) {
  if (!role) return null;
  if (role.hasMissions) return 'real';
  const fake = role.fakeMissions ?? !role.hasMissions;
  return fake ? 'fake' : null;
}

/**
 * 서로 다른 미션 count개 (첫 단계 방 쏠림 제한). 풀보다 많이 요구하면 풀 크기로 보정.
 * minOutdoor: 바깥(outdoor 장소) 미션을 먼저 이만큼 넣는다(사막 기지 — 테마 minOutdoor)
 */
export function pickMissions(count, rand, pool = missionsOf('ship'), { minOutdoor = 0 } = {}) {
  const n = Math.min(count, pool.length);
  const order = pool.map((m) => m.id);
  for (let i = order.length - 1; i > 0; i--) { const j = rand(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  // 연계(단계 2개 이상) 미션은 정확히 floor(n/2)개 — 풀이 모자라면 있는 만큼, 나머지는 단일
  const isChain = (id) => getMission(id).steps.length > 1;
  const chainIds = order.filter(isChain), singleIds = order.filter((id) => !isChain(id));
  let wantChain = Math.min(Math.floor(n / 2), chainIds.length);
  if (n - wantChain > singleIds.length) wantChain = Math.min(chainIds.length, n - singleIds.length);
  const quota = { chain: wantChain, single: n - wantChain };
  const needOut = Math.min(minOutdoor, Math.max(1, Math.floor(n / 2)));
  const picked = [];
  const perRoom = new Map();
  const kindOf = (id) => (isChain(id) ? 'chain' : 'single');
  const left = (id) => quota[kindOf(id)] - picked.filter((x) => kindOf(x) === kindOf(id)).length;
  const add = (id) => { picked.push(id); const room = getMission(id).steps[0].roomId; perRoom.set(room, (perRoom.get(room) ?? 0) + 1); };
  // ① 바깥 필수(사막): 서로 다른 곳으로
  for (const id of order) {
    if (picked.filter(isOutdoorMission).length >= needOut) break;
    if (!isOutdoorMission(id) || left(id) <= 0) continue;
    if ((perRoom.get(getMission(id).steps[0].roomId) ?? 0) >= 1) continue;
    add(id);
  }
  // ② 종류별 몫 채우기(같은 방 제한) → ③ 제한 없이
  for (const strict of [true, false]) {
    for (const id of order) {
      if (picked.length >= n) break;
      if (picked.includes(id) || left(id) <= 0) continue;
      if (strict && (perRoom.get(getMission(id).steps[0].roomId) ?? 0) >= MAX_SAME_ROOM) continue;
      add(id);
    }
  }
  for (const id of order) { if (picked.length >= n) break; if (!picked.includes(id)) add(id); }
  return picked;
}

/** PLAYING 첫 진입 시 1회: 배정 + 진행도 초기화 + 각자에게 missionAssigned */
export function assignMissions(game) {
  const rand = randOf(game);
  const count = game.settings.missionsPerPlayer;
  const theme = themeOf(game.map.id);
  const pool = missionsOf(game.map.id);
  let total = 0;
  for (const p of game.players.values()) {
    const kind = missionKindOf(game.getRoleOf(p));
    p.missions = [];
    p.missionSession = null;
    p.missionStarts = [];
    if (!kind || p.bot) continue; // 체험 모드 봇은 미션 없음
    const extra = game.getRoleOf(p)?.extraMissions ?? 0; // 직업 속성: 미션을 더 받는다(스파이)
    for (const missionId of pickMissions(count + extra, rand, pool, { minOutdoor: theme.minOutdoor ?? 0 })) {
      p.missions.push({ missionId, stepIndex: 0, doneSteps: 0, fake: kind === 'fake' });
      if (kind === 'real') total += getMission(missionId).steps.length;
    }
  }
  game.missionStats = { done: 0, total };
  game.meetingProgress = { done: 0, total };
  for (const p of game.players.values()) sendTo(game, p, { t: S2C.MISSION_ASSIGNED, list: publicList(p) });
}

/** 클라로 가는 내 목록 — 진짜/가짜 모두 같은 필드 구성 */
export function publicList(player) {
  return (player.missions ?? []).map((e) => {
    const m = getMission(e.missionId);
    const done = e.stepIndex >= m.steps.length;
    const step = done ? null : m.steps[e.stepIndex];
    return {
      missionId: m.id,
      name: m.name,
      desc: m.desc,
      stepIndex: Math.min(e.stepIndex, m.steps.length - 1),
      stepCount: m.steps.length,
      doneSteps: e.doneSteps,
      done,
      stationId: step ? stationIdOf(m.id, e.stepIndex) : null,
      roomId: (step ?? m.steps[m.steps.length - 1]).roomId,
      roomName: getLocation((step ?? m.steps[m.steps.length - 1]).roomId)?.name ?? '',
    };
  });
}

function sendTo(game, player, msg) {
  game.emit('private', { playerId: player.id, msg });
}

function stationOf(game, stationId) {
  return game.map.objects.find((o) => o.stationId === stationId) ?? null;
}

/* ───────── 세션 ───────── */

/**
 * 사보타주 수리 세션 (missionId 'sabotage:<kind>') — 진행 중인 위기의 수리 지점에서, 산 사람만(팀 무관).
 * 일반 미션과 같은 세션·같은 퍼즐 메시지를 쓰고, 성공하면 resolveCrisis.
 */
function startFix(game, p, kind, now) {
  const def = SABOTAGE.CRISES[kind];
  if (!def || game.sabotage?.crisis?.kind !== kind) return { ok: false, reason: 'done' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  const st = game.map.objects.find((o) => o.type === 'fix' && o.kind === kind);
  if (!st) return { ok: false, reason: 'notAssigned' };
  const sx = st.x * WORLD.TILE, sy = st.y * WORLD.TILE;
  if (Math.hypot(p.x - sx, p.y - sy) > MISSION.STATION_RANGE_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
  if (!hasLineOfSight(game.grid, p.x, p.y, sx, sy)) return { ok: false, reason: 'blocked' };
  const type = getMissionType(def.type);
  const { publicPuzzle, secret } = type.generate(def.params, randOf(game));
  const missionId = `sabotage:${kind}`;
  p.missionSession = { missionId, stepIndex: 0, stationId: st.id, type: def.type, params: def.params, secret, startedAt: now, x: sx, y: sy, fix: kind };
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq;
  p.moveBudget = 0;
  p.moving = false;
  sendTo(game, p, { t: S2C.MISSION_PUZZLE, missionId, stepIndex: 0, type: def.type, puzzle: publicPuzzle, title: def.fixName, desc: def.fixDesc, roomId: def.roomId });
  return { ok: true };
}

/**
 * 에어록 작업 세션 (missionId 'airlock:<id>:out|in', 사막) — 산 사람만(팀 무관, 미션 배정과 무관).
 * out = 산소 장비실에서 산소통 끼우기(AIR.EXIT) · in = 바깥 해치 앞에서 해치 열기(AIR.ENTER). 성공하면 해치 통과(air.js).
 */
function startAirlock(game, p, missionId, now) {
  const obj = game.map.objects.find((o) => o.type === 'airlock' && o.id === missionId);
  if (!obj) return { ok: false, reason: 'notAssigned' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  const sx = obj.x * WORLD.TILE, sy = obj.y * WORLD.TILE;
  if (Math.hypot(p.x - sx, p.y - sy) > MISSION.STATION_RANGE_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
  if (!hasLineOfSight(game.grid, p.x, p.y, sx, sy)) return { ok: false, reason: 'blocked' };
  const def = obj.side === 'out' ? AIR.EXIT : AIR.ENTER;
  const type = getMissionType(def.type);
  const { publicPuzzle, secret } = type.generate(def.params, randOf(game));
  p.missionSession = { missionId, stepIndex: 0, stationId: obj.id, type: def.type, params: def.params, secret, startedAt: now, x: sx, y: sy, airlock: obj };
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq;
  p.moveBudget = 0;
  p.moving = false;
  sendTo(game, p, { t: S2C.MISSION_PUZZLE, missionId, stepIndex: 0, type: def.type, puzzle: publicPuzzle, title: def.name, desc: def.desc, roomId: obj.roomId });
  return { ok: true };
}

/**
 * missionStart 검증 → 퍼즐 생성. 실패 시 { ok:false, reason }.
 * reason: phase | noPlayer | rate | busy | notAssigned | done | range | blocked
 */
export function startMission(game, playerId, { missionId } = {}) {
  const now = game.now();
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  // 레이트리밋: 초당 START_PER_SEC회
  p.missionStarts = (p.missionStarts ?? []).filter((t) => now - t < 1000);
  if (p.missionStarts.length >= MISSION.START_PER_SEC) return { ok: false, reason: 'rate' };
  p.missionStarts.push(now);
  if (p.missionSession) return { ok: false, reason: 'busy' };
  if (p.vent) return { ok: false, reason: 'vent' };
  if (p.eatenBy) return { ok: false, reason: 'eaten' };
  if (p.transit) return { ok: false, reason: 'busy' };
  if (typeof missionId === 'string' && missionId.startsWith('sabotage:')) return startFix(game, p, missionId.slice(9), now);
  if (typeof missionId === 'string' && missionId.startsWith('airlock:')) return startAirlock(game, p, missionId, now);
  if (typeof missionId === 'string' && missionId.startsWith('cable:')) return startCable(game, p, missionId, now);
  const entry = p.missions?.find((e) => e.missionId === missionId);
  if (!entry) return { ok: false, reason: 'notAssigned' };
  const mission = getMission(missionId);
  if (entry.stepIndex >= mission.steps.length) return { ok: false, reason: 'done' };
  const step = mission.steps[entry.stepIndex];
  const stationId = stationIdOf(missionId, entry.stepIndex);
  const st = stationOf(game, stationId);
  if (!st) return { ok: false, reason: 'notAssigned' };
  const sx = st.x * WORLD.TILE, sy = st.y * WORLD.TILE;
  if (Math.hypot(p.x - sx, p.y - sy) > MISSION.STATION_RANGE_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
  // 살아있으면 벽 너머 불가. 유령은 벽을 통과하므로 시선 검사 없음
  if (p.alive && !hasLineOfSight(game.grid, p.x, p.y, sx, sy)) return { ok: false, reason: 'blocked' };

  const type = getMissionType(step.type);
  const { publicPuzzle, secret } = type.generate(step.params, randOf(game));
  p.missionSession = { missionId, stepIndex: entry.stepIndex, stationId, type: step.type, params: step.params, secret, startedAt: now, x: sx, y: sy };
  // 세션 중엔 이동 정지: 대기 중인 입력은 버리고 ack (클라는 서버 위치로 맞춘다)
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq;
  p.moveBudget = 0;
  p.moving = false;
  sendTo(game, p, { t: S2C.MISSION_PUZZLE, missionId, stepIndex: entry.stepIndex, type: step.type, puzzle: publicPuzzle });
  return { ok: true };
}

/**
 * missionSubmit. 성공 시 단계 완료 처리.
 * reason: noSession | phase | range | wrong | tooFast
 * closed: true면 세션이 끝났다(클라가 모달을 닫는다)
 */
export function submitMission(game, playerId, { answer } = {}) {
  const now = game.now();
  const p = game.getPlayer(playerId);
  const s = p?.missionSession;
  if (!s) return { ok: false, reason: 'noSession', closed: true };
  if (game.phase !== PHASE.PLAYING) { endSession(p); return { ok: false, reason: 'phase', closed: true }; }
  if (Math.hypot(p.x - s.x, p.y - s.y) > (MISSION.STATION_RANGE_TILES + MISSION.SUBMIT_SLACK_TILES) * WORLD.TILE) {
    endSession(p);
    return { ok: false, reason: 'range', closed: true };
  }
  const type = getMissionType(s.type);
  if (type.plausible && !type.plausible(answer, now - s.startedAt)) return { ok: false, reason: 'wrong' };
  if (!type.check(s.secret, answer)) return { ok: false, reason: 'wrong' }; // 같은 세션에서 재시도(퍼즐 유지)
  if (now - s.startedAt < type.minMs(s.params)) return { ok: false, reason: 'tooFast' };

  if (s.airlock) {
    endSession(p);
    if (!p.alive) return { ok: false, reason: 'noSession', closed: true };
    const airlock = game.map.airlocks.find((a) => a.id === s.airlock.airlockId);
    beginTransit(game, p, airlock, s.airlock.side, now);
    const result = { ok: true, closed: true, missionId: s.missionId, stepIndex: 0, missionDone: true, airlock: s.airlock.side };
    sendTo(game, p, { t: S2C.MISSION_RESULT, ...result });
    return result;
  }
  if (s.fix) {
    endSession(p);
    if (!resolveCrisis(game, s.fix, now)) return { ok: false, reason: 'noSession', closed: true };
    const result = { ok: true, closed: true, missionId: s.missionId, stepIndex: 0, missionDone: true, fix: s.fix };
    sendTo(game, p, { t: S2C.MISSION_RESULT, ...result });
    // 같은 위기를 고치던 다른 사람의 창은 닫는다
    for (const o of game.players.values()) if (o.missionSession?.fix === s.fix) cancelMissionSession(game, o, 'fixed');
    return result;
  }
  const entry = p.missions.find((e) => e.missionId === s.missionId);
  endSession(p);
  if (!entry || entry.stepIndex !== s.stepIndex) return { ok: false, reason: 'noSession', closed: true };
  entry.stepIndex += 1;
  entry.doneSteps += 1;
  const missionDone = entry.stepIndex >= getMission(entry.missionId).steps.length;
  const result = { ok: true, closed: true, missionId: entry.missionId, stepIndex: s.stepIndex, missionDone };
  sendTo(game, p, { t: S2C.MISSION_RESULT, ...result });
  sendTo(game, p, { t: S2C.MISSION_LIST_UPDATE, list: publicList(p) });
  if (!entry.fake) {
    // 진짜 단계 완료만 진행도·훅·승패에 반영 (가짜는 목록만 체크)
    game.missionStats.done += 1;
    if (missionDone) p.stats.missionsDone += 1; // 결과 화면 통계 (진짜 미션만, 미션 단위)
    callRoleHook(p.roleId, 'onMissionComplete', game.ctxFor(p, { missionId: entry.missionId, stepIndex: s.stepIndex, missionDone }));
    checkGameEnd(game);
  } else {
    // 가짜 단계 완료: 진행도엔 영향 없음. 직업 훅만(스파이 — 전부 끝내면 능력 해금)
    const allDone = p.missions.every((e) => e.stepIndex >= getMission(e.missionId).steps.length);
    callRoleHook(p.roleId, 'onFakeMissionComplete', game.ctxFor(p, { missionId: entry.missionId, missionDone, allDone }));
  }
  return result;
}

function endSession(p) {
  if (p) p.missionSession = null;
}

/** 세션 취소 (missionCancel · 연결 끊김 · 사망 · 타임아웃 · 회의). 열려 있었으면 본인에게 closed 알림 */
export function cancelMissionSession(game, player, reason = 'cancelled', { notify = true } = {}) {
  if (!player?.missionSession) return false;
  player.missionSession = null;
  if (notify) sendTo(game, player, { t: S2C.MISSION_RESULT, ok: false, reason, closed: true });
  return true;
}

/** 5단계 회의 시작에서 호출: 모든 세션 강제 종료 */
export function cancelAllMissionSessions(game, reason = 'meeting') {
  for (const p of game.players.values()) cancelMissionSession(game, p, reason);
}

/** 매 틱: 타임아웃된 세션 정리 */
export function tickMissionSessions(game, now = game.now()) {
  for (const p of game.players.values()) {
    if (p.missionSession && now - p.missionSession.startedAt >= MISSION.SESSION_TIMEOUT_MS) cancelMissionSession(game, p, 'timeout');
  }
}

/** 퇴장: 진짜 미션의 미완료 단계만 total에서 뺀다(완료분은 유지). 호출 뒤 checkGameEnd는 부르는 쪽에서 */
export function removePlayerMissions(game, player) {
  if (!game.missionStats || !player?.missions) return;
  for (const e of player.missions) {
    if (e.fake) continue;
    const remaining = getMission(e.missionId).steps.length - e.stepIndex;
    game.missionStats.total -= Math.max(0, remaining);
  }
  player.missions = [];
  player.missionSession = null;
}

/** 5단계 회의 시작에서 호출(missionBarMode = 'meeting'): 회의 시점 진행도를 고정 */
export function snapshotProgressForMeeting(game) {
  game.meetingProgress = { ...(game.missionStats ?? { done: 0, total: 0 }) };
}

/** 스냅샷에 넣을 진행도 (설정에 따라). undefined면 넣지 않는다 */
export function progressForSnapshot(game) {
  const mode = game.settings.missionBarMode ?? 'always';
  if (mode === 'hidden') return undefined;
  if (mode === 'meeting') return { ...(game.meetingProgress ?? { done: 0, total: game.missionStats?.total ?? 0 }) };
  return { ...(game.missionStats ?? { done: 0, total: 0 }) };
}
