// 벤트 — 직업 속성 canVent가 true인 사람(마피아·기계공)만. 직업 ID로 분기하지 않는다.
//   enter: 가까운 벤트(INTERACT_VENT_TILES, 벽 없음)로 들어간다 → 다른 사람에게 보이지 않음, 이동·킬·미션 불가
//   move : 지금 벤트와 연결된 벤트로 순간 이동 (안에 있는 채로)
//   exit : 지금 벤트에서 나온다
// 들어가고 나올 때 벤트 위치에 짧은 연출(ventFx)이 생긴다 — 시야 안에 있는 사람만 스냅샷으로 본다.
import { PHASE, WORLD, VENT } from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/physics.js';

// 직업 속성 ventCooldown(초)·ventMaxSec(초) — 기계공처럼 벤트에 쿨타임·체류 제한이 있는 직업.
// 쿨타임은 능력 id 'vent'에 건다(그 직업이 같은 id의 능력 버튼을 가지면 게이지가 자동으로 보인다).
export const VENT_COOLDOWN_ID = 'vent';

/** 벤트에서 나올 때(스스로·강제·회의): 직업에 ventCooldown이 있으면 쿨타임 시작 */
function startVentCooldown(game, p, now) {
  const role = game.getRoleOf(p);
  if (role?.ventCooldown > 0) p.cooldowns[VENT_COOLDOWN_ID] = now + role.ventCooldown * 1000 / game.timeScale;
  p.ventEnteredAt = null;
}

function ventById(game, id) {
  return game.map.vents?.find((v) => v.id === id) ?? null;
}

function placeIn(p, v) {
  p.x = v.x * WORLD.TILE;
  p.y = v.y * WORLD.TILE;
  p.roomId = v.roomId;
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq; // 버린 입력까지 처리된 것으로 ack → 클라가 서버 위치로 맞춘다
  p.moveBudget = 0;
  p.moving = false;
}

/** 출입 연출: 벤트 뚜껑 열림/닫힘 + 그 사람이 웅크리며 들어가고 나오는 모습. 색·방향은 그 자리를 보는 사람에게만 */
function fx(game, v, now, kind, p) {
  game.ventFx.push({ x: v.x * WORLD.TILE, y: v.y * WORLD.TILE, at: now, kind, id: p.id, color: p.color, facing: p.facing });
}

/** @returns {{ ok: boolean, reason?: string }} */
export function ventAction(game, playerId, { action, ventId } = {}) {
  const now = game.now();
  const p = game.getPlayer(playerId);
  if (!p || !p.connected) return { ok: false, reason: 'noPlayer' };
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  if (p.eatenBy) return { ok: false, reason: 'eaten' };
  if (!game.getRoleOf(p)?.canVent) return { ok: false, reason: 'cannotVent' };
  if (now - (p.ventAt ?? -Infinity) < VENT.ACTION_GAP_MS) return { ok: false, reason: 'tooFast' };

  if (action === 'enter') {
    if (p.vent) return { ok: false, reason: 'already' };
    if (p.missionSession || p.transit) return { ok: false, reason: 'busy' };
    if (game.getRoleOf(p).ventCooldown > 0 && (p.cooldowns?.[VENT_COOLDOWN_ID] ?? 0) > now) return { ok: false, reason: 'cooldown' };
    let best = null, bd = Infinity;
    for (const v of game.map.vents ?? []) {
      if (ventId && v.id !== ventId) continue;
      const d = Math.hypot(v.x * WORLD.TILE - p.x, v.y * WORLD.TILE - p.y);
      if (d < bd) { bd = d; best = v; }
    }
    if (!best || bd > WORLD.INTERACT_VENT_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
    if (!hasLineOfSight(game.grid, p.x, p.y, best.x * WORLD.TILE, best.y * WORLD.TILE)) return { ok: false, reason: 'blocked' };
    p.vent = best.id;
    p.ventAt = now;
    p.ventEnteredAt = now; // 체류 제한(ventMaxSec)은 들어간 순간부터 — 벤트 사이 이동으로는 초기화되지 않는다
    placeIn(p, best);
    fx(game, best, now, 'enter', p);
    return { ok: true };
  }
  if (action === 'move') {
    const cur = ventById(game, p.vent);
    if (!cur) return { ok: false, reason: 'notInVent' };
    const next = ventById(game, ventId);
    if (!next || !cur.links.includes(next.id)) return { ok: false, reason: 'notLinked' };
    p.vent = next.id;
    p.ventAt = now;
    placeIn(p, next);
    return { ok: true };
  }
  if (action === 'exit') {
    const cur = ventById(game, p.vent);
    if (!cur) return { ok: false, reason: 'notInVent' };
    p.vent = null;
    p.ventAt = now;
    placeIn(p, cur);
    fx(game, cur, now, 'exit', p);
    startVentCooldown(game, p, now);
    return { ok: true };
  }
  return { ok: false, reason: 'badAction' };
}

/** 회의 시작·사망 등: 벤트 안에 있던 사람을 모두 꺼낸다(연출 없음) */
export function exitAllVents(game, now = game.now()) {
  for (const p of game.players.values()) {
    if (p.vent) startVentCooldown(game, p, now);
    p.vent = null;
  }
}

/** 체류 제한(직업 ventMaxSec): 시간이 다 되면 지금 벤트에서 강제로 나온다 (틱마다) */
export function enforceVentLimits(game, now = game.now()) {
  if (game.phase !== PHASE.PLAYING) return;
  for (const p of game.players.values()) {
    if (!p.vent || p.ventEnteredAt === null || p.ventEnteredAt === undefined) continue;
    const max = game.getRoleOf(p)?.ventMaxSec ?? 0;
    if (!(max > 0) || now - p.ventEnteredAt < max * 1000 / game.timeScale) continue;
    const cur = ventById(game, p.vent);
    p.vent = null;
    p.ventAt = now;
    if (cur) { placeIn(p, cur); fx(game, cur, now, 'exit', p); }
    startVentCooldown(game, p, now);
  }
}

/** 스냅샷용: 체류 제한이 있는 직업이 벤트 안이면 남은 ms와 전체 ms */
export function ventTimeLeft(game, p, now = game.now()) {
  const max = game.getRoleOf(p)?.ventMaxSec ?? 0;
  if (!p.vent || !(max > 0) || p.ventEnteredAt === null || p.ventEnteredAt === undefined) return null;
  const total = max * 1000 / game.timeScale;
  return { left: Math.max(0, Math.ceil(total - (now - p.ventEnteredAt))), total: Math.round(total) };
}

/** 오래된 연출 정리 (틱마다) */
export function pruneVentFx(game, now = game.now()) {
  if (game.ventFx.length) game.ventFx = game.ventFx.filter((f) => now - f.at < VENT.FX_MS);
}
