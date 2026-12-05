// 삼키기(배 속) — 직업 능력이 game.swallow로 부른다. 직업 ID로 분기하지 않는다(누가 삼키든 같은 규칙).
//   · 삼켜진 사람(p.eatenBy = 삼킨 사람 id)은 살아 있지만(alive) 판에서 빠진다:
//     움직일 수 없고, 다른 사람 화면에서 사라지고, 능력·미션·신고·긴급·벤트·투표 대상이 아니며, 승패 집계에서도 산 사람이 아니다.
//     위치·시야는 삼킨 사람을 그대로 따라간다(그 사람이 보는 만큼만 본다).
//   · 회의가 열리는 순간 배 속의 모두가 소화된다(사망, 시체 없음).
//   · 삼킨 사람이 죽으면(킬·역병 등) 그 자리에서 배 속의 모두가 빠져나온다.
//   · 배 속 채팅(channel 'belly'): 삼킨 사람 + 지금 배 속에 있는 사람만. 회의마다(소화와 함께) 비워진다.
import { PHASE } from '../../shared/constants.js';
import { cancelMissionSession } from './missions.js';

/** 판에서 실제로 뛰고 있는 산 사람(삼켜지지 않은) */
export const isActive = (p) => !!p?.alive && !p.eatenBy;

/** 삼킨 사람 → 배 속 사람 목록 */
export function bellyOf(game, eaterId) {
  return [...game.players.values()].filter((p) => p.eatenBy === eaterId);
}

/** 이 사람이 속한 배 속 채팅 무리 { eaterId, ids } | null (삼킨 사람은 배가 비어 있지 않을 때만) */
export function bellyGroup(game, playerId) {
  const p = game.getPlayer(playerId);
  if (!p || game.phase !== PHASE.PLAYING) return null;
  const eaterId = p.eatenBy ?? (p.alive ? p.id : null);
  if (!eaterId) return null;
  const inside = bellyOf(game, eaterId);
  if (!inside.length) return null;
  return { eaterId, ids: [eaterId, ...inside.map((x) => x.id)] };
}

/** 삼키기: 대상은 판에서 빠지고 삼킨 사람을 따라다닌다 */
export function swallow(game, eater, victim) {
  cancelMissionSession(game, victim, 'eaten');
  victim.vent = null;
  victim.eatenBy = eater.id;
  victim.moving = false;
  victim.inputQueue.length = 0;
  victim.lastSeq = victim.lastQueuedSeq;
  followEater(game, victim, eater);
  game.marks?.delete(victim.id);
  game.emit('belly', { eaterId: eater.id });
  return { ok: true };
}

function followEater(game, p, eater) {
  p.x = eater.x; p.y = eater.y; p.roomId = eater.roomId; p.facing = eater.facing;
}

/** 매 틱: 배 속 사람 위치를 삼킨 사람에게 맞춘다 */
export function tickBelly(game) {
  for (const p of game.players.values()) {
    if (!p.eatenBy) continue;
    const eater = game.getPlayer(p.eatenBy);
    if (!eater) { release(p); continue; }
    followEater(game, p, eater);
  }
}

function release(p) {
  p.eatenBy = null;
}

/** 삼킨 사람이 죽거나 나가면: 배 속 모두가 그 자리에서 빠져나온다 */
export function releaseBelly(game, eater) {
  const out = bellyOf(game, eater.id);
  for (const p of out) {
    release(p);
    followEater(game, p, eater);
  }
  if (out.length) {
    game.bellyChat?.delete(eater.id);
    game.emit('belly', { eaterId: eater.id, released: out.map((p) => p.id) });
  }
  return out;
}

/** 회의가 열리는 순간: 배 속 모두 소화(사망, 시체 없음). 배 속 채팅도 비운다 */
export function digestAll(game, killPlayer) {
  const eaten = [...game.players.values()].filter((p) => p.eatenBy && p.alive);
  for (const p of eaten) {
    p.eatenBy = null;
    killPlayer(game, p, { createBody: false, cause: 'digest' });
  }
  game.bellyChat?.clear();
  return eaten;
}
