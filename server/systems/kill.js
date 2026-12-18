// 킬 처리 파이프라인. 검증은 abilities.js가 끝낸 상태로 들어온다.
//   ① (검증 통과) → ② 피해자 직업 onKillAttempt (cancel이면 짧은 쿨타임만) → ③ 사망·유령 전환
//   → ④ 시체 생성 + 킬러를 시체 위치로 → ⑤ 킬러 쿨타임 → ⑥ onDeath(피해자) · onKill(킬러) → ⑦ 승패 판정
// 다른 플레이어에게 킬 사실을 직접 알리는 메시지는 없다. 시야 안에 시체가 나타나는 것만 보인다.
import { KILL, abilityCooldownMs } from '../../shared/constants.js';
import { callRoleHook } from '../roles/index.js';
import { setCooldown } from './abilities.js';
import { checkGameEnd } from './gameEnd.js';
import { cancelMissionSession } from './missions.js';
import { releaseBelly } from './belly.js';

/**
 * 사망 처리(원인 무관): 유령 전환 + 시체. 킬·추방·역병·소화·연인 따라 죽기 모두 여기로.
 *  - 배 속(eatenBy)에서 죽으면 시체가 없다. 삼킨 사람이 죽으면 배 속 모두가 그 자리에서 빠져나온다(belly.js)
 *  - 연인(loverId)이 살아 있으면 함께 죽는다(시체는 원래 죽음에 시체가 있을 때만, 그 사람 자리에)
 */
export function killPlayer(game, victim, { createBody = true, cause = 'kill' } = {}) {
  if (!victim.alive) return null;
  if (victim.eatenBy) { victim.eatenBy = null; createBody = false; }
  releaseBelly(game, victim);
  cancelMissionSession(game, victim, 'died'); // 진행 중이던 미션은 취소 (유령이 되어 다시 할 수 있다)
  victim.vent = null;
  victim.infection = null; // 죽으면 감염 상태도 끝
  game.marks?.delete(victim.id); // 죽은 사람의 표식(군기 등)은 의미가 없다
  victim.alive = false;
  victim.ghost = true;
  victim.moving = false;
  let body = null;
  if (createBody) {
    // 피해자의 직전 위치는 이미 통과 가능한 지점이므로 그대로 쓴다
    body = { id: `b${++game.bodySeq}`, playerId: victim.id, color: victim.color, x: victim.x, y: victim.y, roomId: victim.roomId, createdAt: game.now() };
    game.bodies.push(body);
  }
  game.emit('death', { playerId: victim.id, cause });
  const lover = victim.loverId ? game.getPlayer(victim.loverId) : null;
  if (lover?.alive) {
    killPlayer(game, lover, { createBody, cause: 'lover' });
    callRoleHook(lover.roleId, 'onDeath', game.ctxFor(lover, { killer: null, cause: 'lover', body: null }));
  }
  return body;
}

/** 회의 후 시체 정리 (PLAYING 복귀 시) */
export function clearBodies(game) {
  game.bodies.length = 0;
}

/**
 * @returns {{ ok: boolean, reason?: string, cooldownHandled: true }}
 */
export function performKill(game, killer, victim, ability) {
  const now = game.now();
  // ② 방어형 직업이 막을 수 있다
  const attempt = callRoleHook(victim.roleId, 'onKillAttempt', game.ctxFor(victim, { killer, victim }));
  if (attempt && attempt.cancel) {
    setCooldown(killer, ability.id, KILL.FAIL_COOLDOWN_MS, now);
    return { ok: false, reason: 'cancelled', cooldownHandled: true };
  }
  // ③④ 사망 + 시체 + 킬러 이동
  const body = killPlayer(game, victim);
  if (body) body.killerId = killer.id; // 서버만 안다
  victim.killedBy = killer.id; // 휘슬블로어(whistleToMarked)용 — 서버만 안다
  if (ability.fx === 'shot') game.addShotFx(killer, victim); // 총격 연출 + 총소리 (원격 킬)
  if ((ability.teleport ?? KILL.TELEPORT) && body) {
    killer.x = body.x;
    killer.y = body.y;
    killer.roomId = body.roomId;
  }
  // ⑤ 쿨타임 + 통계
  setCooldown(killer, ability.id, abilityCooldownMs(ability, game.settings) / game.timeScale, now);
  killer.stats.kills += 1;
  killer.roundKills = (killer.roundKills ?? 0) + 1; // 탐정 조사용(회의마다 0으로)
  // ⑥ 훅 (onDeath의 body: 캐나다 거위처럼 "내 시체"가 필요한 직업용)
  callRoleHook(victim.roleId, 'onDeath', game.ctxFor(victim, { killer, cause: 'kill', body }));
  callRoleHook(killer.roleId, 'onKill', game.ctxFor(killer, { victim }));
  // ⑦ 승패
  checkGameEnd(game);
  return { ok: true, cooldownHandled: true };
}
