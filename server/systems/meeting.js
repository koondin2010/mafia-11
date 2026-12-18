// 회의 — 트리거(신고·긴급 버튼) 검증, 시작/종료 처리, 투표 접수, 결과(추방) 처리.
// 상태머신 전환 자체는 game.js(전환표)가 하고, 여기는 각 단계에서 할 일을 담는다.
//
//   PLAYING ──report/emergency──▶ MEETING_DISCUSS ──discussTime──▶ MEETING_VOTE ──voteTime(전원 투표 시 2초)──▶
//   MEETING_RESULT ──RESULT_SHOW_MS──▶ checkGameEnd ? GAME_OVER : PLAYING(시체 정리·허브 복귀·킬 쿨타임·긴급 쿨타임)
//
// 직업 ID로 분기하지 않는다: 투표 가중치는 직업 voteWeight, 이벤트는 훅(onMeetingStart/onVoteCast/onVoteResolved).
import { crisisBlocksEmergency } from './sabotage.js';
import { PHASE, WORLD, MEETING_CAUSE, REPORT_RANGE_TILES, TIMING, S2C } from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/physics.js';
import { callRoleHook } from '../roles/index.js';
import { canCallEmergency, emergencyRemainingMs } from '../emergency.js';
import { cancelAllMissionSessions, snapshotProgressForMeeting } from './missions.js';
import { exitAllVents } from './vents.js';
import { killPlayer } from './kill.js';
import { tallyVotes } from './vote.js';
import { spreadOnReport } from './infection.js';

/* ───────── 트리거 ───────── */

/** 시체 신고: PLAYING · 생존 · 벤트 밖 · 2.5타일 안 · 벽 너머 불가. 긴급 쿨타임과 무관 */
export function reportBody(game, playerId) {
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  if (p.eatenBy) return { ok: false, reason: 'eaten' };
  if (p.vent) return { ok: false, reason: 'vent' };
  if (p.transit) return { ok: false, reason: 'busy' }; // 에어록 통과·곤돌라 안
  const range = REPORT_RANGE_TILES * WORLD.TILE;
  let best = null, bd = Infinity, blocked = false;
  for (const b of game.bodies) {
    if (b.unreportable) continue; // 폭탄에 탄 시체 등 — 신고할 수 없다
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d > range || d >= bd) continue;
    if (!hasLineOfSight(game.grid, p.x, p.y, b.x, b.y)) { blocked = true; continue; }
    best = b; bd = d;
  }
  if (!best) return { ok: false, reason: blocked ? 'blocked' : 'range' };
  return game.callMeeting(MEETING_CAUSE.REPORT, playerId, { bodyId: best.id });
}

/** 긴급 버튼: PLAYING · 생존 · 버튼 반경 안 · 공용 쿨타임 */
export function callEmergency(game, playerId) {
  const now = game.now();
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  if (p.eatenBy) return { ok: false, reason: 'eaten' };
  if (p.vent) return { ok: false, reason: 'vent' };
  if (p.transit) return { ok: false, reason: 'busy' };
  const e = game.map.emergency;
  if (Math.hypot(e.x * WORLD.TILE - p.x, e.y * WORLD.TILE - p.y) > WORLD.INTERACT_EMERGENCY_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
  if (crisisBlocksEmergency(game)) return { ok: false, reason: 'sabotage' }; // 위기(정전·산소) 중엔 긴급 버튼 불가(신고는 가능)
  if (emergencyLeft(game, p) === 0) return { ok: false, reason: 'limit' }; // 사람마다 한 판 횟수(설정 emergencyPerPlayer, 0 = 무제한)
  if (!canCallEmergency(game, now)) return { ok: false, reason: 'cooldown', remainingMs: emergencyRemainingMs(game, now) };
  const r = game.callMeeting(MEETING_CAUSE.EMERGENCY, playerId);
  if (r?.ok) p.emergencyUsed = (p.emergencyUsed ?? 0) + 1;
  return r;
}

/** 이 사람이 이번 판에 더 누를 수 있는 긴급 회의 횟수. 무제한(설정 0)이면 null */
export function emergencyLeft(game, p) {
  const limit = game.settings.emergencyPerPlayer ?? 0;
  if (!limit) return null;
  return Math.max(0, limit - (p.emergencyUsed ?? 0));
}

/* ───────── 시작 (MEETING_DISCUSS 진입, 한 틱 안에서) ───────── */

export function beginMeeting(game, { cause, callerId = null, bodyId = null, plagueDeathIds = [] } = {}) {
  const body = bodyId ? game.bodies.find((b) => b.id === bodyId) : null;
  game.meeting = {
    cause,
    callerId,
    bodyId,
    bodyRoomId: body?.roomId ?? null,
    bodyPlayerId: body?.playerId ?? null,
    bodyKillerId: body?.killerId ?? null, // 서버만 안다(휘슬블로어)
    whistle: null, // { toId, killerId, victimId } — 투표 시작 때 정해진다
    startedAt: game.now(),
    votes: new Map(),
    skipDiscuss: new Set(), // 토론 건너뛰기를 누른 산 사람
    plagueDeathIds, // 이 회의가 열리면서 역병으로 쓰러진 사람(callMeeting이 처리)
    earlyEnd: false,
    outcome: null,
  };
  // 1) 이동·미션·벤트 정지 (입력은 PLAYING이 아니면 서버가 무시한다)
  for (const p of game.players.values()) {
    p.inputQueue.length = 0;
    p.lastSeq = p.lastQueuedSeq;
    p.moveBudget = 0;
    p.moving = false;
  }
  exitAllVents(game);
  // 2) 미니게임 강제 종료 + 진행도 고정(missionBarMode='meeting')
  cancelAllMissionSessions(game, 'meeting');
  snapshotProgressForMeeting(game);
  // 3) 감염된 시체를 다른 팀이 신고했으면 신고자 감염 (systems/infection.js)
  if (cause === MEETING_CAUSE.REPORT) spreadOnReport(game, callerId, bodyId);
  // 4) 훅
  game.callHookAll('onMeetingStart', { meeting: game.meeting });
  return game.meeting;
}

/**
 * 투표 시작: 직업 속성 whistleToMarked(휘슬블로어)인 사람이 누군가에게 죽었으면, 그가 마지막으로 휘슬을 건 사람
 * (p.whistleTo, 살아 있을 때)에게만 범인을 알린다 — 죽은 뒤 첫 회의에서 한 번. 클라 메시지는 예전과 같은 whistle.
 */
export function whistleOnVote(game) {
  const m = game.meeting;
  if (!m || m.whistle) return null;
  const sent = [];
  for (const victim of game.players.values()) {
    if (victim.alive || victim.whistleSent || !victim.killedBy || !victim.whistleTo) continue;
    if (!game.getRoleOf(victim)?.whistleToMarked) continue;
    const to = game.getPlayer(victim.whistleTo);
    victim.whistleSent = true;
    if (!to?.alive) continue;
    sent.push({ toId: to.id, killerId: victim.killedBy, victimId: victim.id });
    game.emit('private', { playerId: to.id, msg: { t: S2C.WHISTLE, killerId: victim.killedBy, victimId: victim.id } });
  }
  m.whistle = sent.length ? sent : null;
  return m.whistle;
}

/* ───────── 투표 ───────── */

export const voteTargetOk = (game, target) => target === 'skip' || !!game.getPlayer(target)?.alive;

/** @returns {{ ok: boolean, reason?: string }} */
export function castVote(game, voterId, target) {
  const m = game.meeting;
  if (game.phase !== PHASE.MEETING_VOTE || !m) return { ok: false, reason: 'phase' };
  const voter = game.getPlayer(voterId);
  if (!voter || !voter.connected) return { ok: false, reason: 'noPlayer' };
  if (!voter.alive) return { ok: false, reason: 'dead' };
  if (m.votes.has(voterId)) return { ok: false, reason: 'already' }; // 한 번 투표하면 변경 불가
  if (typeof target !== 'string' || !voteTargetOk(game, target)) return { ok: false, reason: 'badTarget' };
  m.votes.set(voterId, target);
  callRoleHook(voter.roleId, 'onVoteCast', game.ctxFor(voter, { target }));
  game.emit('voteStatus', { votedIds: [...m.votes.keys()] });
  checkAllVoted(game);
  return { ok: true };
}

/* ───────── 토론 건너뛰기 ───────── */

/** 필요한 수: 산 사람(연결 중) - 1명 (최소 1) */
export function discussSkipNeeded(game) {
  const n = [...game.players.values()].filter((p) => p.alive && p.connected).length;
  return Math.max(1, n - 1);
}

function discussSkipCount(game) {
  const m = game.meeting;
  let c = 0;
  for (const id of m.skipDiscuss) { const p = game.getPlayer(id); if (p?.alive && p.connected) c += 1; }
  return c;
}

/** 토론 건너뛰기 요청/취소. 산 사람 - 1명이 누르면 즉시 투표로 */
export function requestSkipDiscuss(game, playerId, on = true) {
  const m = game.meeting;
  if (game.phase !== PHASE.MEETING_DISCUSS || !m) return { ok: false, reason: 'phase' };
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  if (on) m.skipDiscuss.add(playerId); else m.skipDiscuss.delete(playerId);
  emitDiscussSkip(game);
  checkDiscussSkip(game);
  return { ok: true };
}

export function emitDiscussSkip(game) {
  const m = game.meeting;
  if (!m) return;
  const ids = [...m.skipDiscuss].filter((id) => game.getPlayer(id)?.alive);
  game.emit('discussSkip', { ids, needed: discussSkipNeeded(game) });
}

/** 조건을 만족하면 바로 MEETING_VOTE (퇴장으로 필요한 수가 줄었을 때도 부른다) */
export function checkDiscussSkip(game) {
  if (game.phase !== PHASE.MEETING_DISCUSS || !game.meeting) return false;
  if (discussSkipCount(game) < discussSkipNeeded(game)) return false;
  game.transition(PHASE.MEETING_VOTE);
  return true;
}

/** 산 사람(연결 중) 전원이 투표했으면 VOTE_EARLY_END_MS 뒤 결과로 (한 번만) */
export function checkAllVoted(game) {
  const m = game.meeting;
  if (game.phase !== PHASE.MEETING_VOTE || !m || m.earlyEnd) return false;
  const voters = [...game.players.values()].filter((p) => p.alive && p.connected);
  if (!voters.every((p) => m.votes.has(p.id))) return false;
  m.earlyEnd = true;
  const left = game.timer.endsAt ? game.timer.endsAt - game.now() : Infinity;
  const wait = Math.min(left, TIMING.VOTE_EARLY_END_MS / game.timeScale);
  game.timer.start(Math.max(0, wait), () => game.transition(PHASE.MEETING_RESULT));
  return true;
}

/* ───────── 결과 (MEETING_RESULT 진입) ───────── */

/** 집계 → 추방(유령 전환, 시체 없음) → onVoteResolved. 승패 판정은 결과를 보여 준 뒤(afterMeeting) */
export function resolveMeeting(game) {
  const m = game.meeting;
  const alive = [...game.players.values()].filter((p) => p.alive);
  const weights = Object.fromEntries(alive.map((p) => [p.id, game.getRoleOf(p)?.voteWeight ?? 1]));
  const outcome = tallyVotes({ votes: m?.votes ?? new Map(), weights, aliveIds: alive.map((p) => p.id) });
  let ejected = null;
  // 추방 면제 직업(정치인 — 속성 ejectImmune): 최다 득표여도 추방되지 않는다. 이름은 결과에 공개된다
  const top = outcome.ejectedId ? game.getPlayer(outcome.ejectedId) : null;
  if (top && game.getRoleOf(top)?.ejectImmune) {
    outcome.immuneId = top.id;
    outcome.ejectedId = null;
    outcome.reason = 'immune';
  }
  if (outcome.ejectedId) {
    ejected = game.getPlayer(outcome.ejectedId);
    if (ejected) {
      killPlayer(game, ejected, { createBody: false, cause: 'eject' });
      callRoleHook(ejected.roleId, 'onDeath', game.ctxFor(ejected, { killer: null, cause: 'eject' }));
    }
  }
  if (m) m.outcome = outcome;
  game.callHookAll('onVoteResolved', { outcome: Object.freeze({ ...outcome }) });
  return { outcome, ejected };
}

/** 살아 있는 마피아팀 수 (추방 결과 "마피아가 N명 남았습니다") */
export function aliveMafiaCount(game) {
  let n = 0;
  for (const p of game.players.values()) if (p.alive && game.getRoleOf(p)?.team === 'mafia') n += 1;
  return n;
}

/**
 * 모두에게 보낼 결과. 진행 중에는 아무것도 공개하지 않고, 여기서만 공개한다.
 *  - anonymousVotes: 누가 누구에게 투표했는지(voteMap) 제거, 득표 수만
 *  - revealRoleOnEject: 추방자가 마피아팀이었는지(직업 이름은 아님 — 중립은 "마피아가 아니었습니다") + 남은 마피아 수
 *  - 추방 면제(immune): 누가 어떤 직업이라 추방되지 않았는지는 항상 공개(그 직업의 효과)
 */
export function publicResult(game, { outcome, ejected }) {
  const s = game.settings;
  const out = {
    ejectedId: outcome.ejectedId,
    reason: outcome.reason,
    tally: { ...outcome.tally },
    skip: outcome.skip,
  };
  if (!s.anonymousVotes) out.voteMap = { ...outcome.voteMap };
  if (ejected) {
    if (s.revealRoleOnEject) {
      const role = game.getRoleOf(ejected);
      out.ejectedMafia = role?.team === 'mafia';
      if (role?.revealNameOnEject || role?.team === 'neutral') out.ejectedRoleName = role.name; // 중립은 직업 이름까지(10.24)
    }
    else out.roleHidden = true;
  }
  if (outcome.immuneId) {
    const p = game.getPlayer(outcome.immuneId);
    out.immune = { id: outcome.immuneId, roleName: game.getRoleOf(p)?.name ?? '' };
  }
  if ((s.revealRoleOnEject && ejected) || outcome.immuneId) out.mafiaLeft = aliveMafiaCount(game);
  return out;
}
