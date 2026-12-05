// 직업 능력 공통 처리 — 검증 · 쿨타임. 직업 ID로 분기하지 않고 능력 정의의 속성만 본다.
//   target: 'nearbyPlayer'  → 대상 생존 · 자기 자신 아님 · canTarget · 사거리(range) · 벽 없음(타일 DDA)
//   cooldown / initialCooldown → 플레이어별 { abilityId: readyAt } (서버만 안다, 스냅샷엔 남은 ms만)
import { PHASE, WORLD, abilityRangeTiles, abilityCooldownMs, resolveSecondsMs } from '../../shared/constants.js';
import { hasLineOfSight } from './vision.js';

/** 게임 시작 시: 능력마다 initialCooldown(없으면 0)으로 쿨타임 시작 */
export function initAbilityCooldowns(game, now = game.now()) {
  for (const p of game.players.values()) {
    p.cooldowns = {};
    const role = game.getRoleOf(p);
    for (const a of role?.abilities ?? []) p.cooldowns[a.id] = now + resolveSecondsMs(a.initialCooldown, game.settings) / game.timeScale;
  }
}

/**
 * 쿨타임 전체 재시작 (회의 종료 후 등). 5단계에서 회의 종료 시 호출한다.
 * @param {{ onlyAbility?: string }} opts  특정 능력만
 */
export function resetAbilityCooldowns(game, { onlyAbility } = {}, now = game.now()) {
  for (const p of game.players.values()) {
    const role = game.getRoleOf(p);
    for (const a of role?.abilities ?? []) {
      if (onlyAbility && a.id !== onlyAbility) continue;
      p.cooldowns[a.id] = now + abilityCooldownMs(a, game.settings) / game.timeScale;
    }
  }
}

export function setCooldown(player, abilityId, ms, now) {
  player.cooldowns[abilityId] = now + ms;
}

/** 스냅샷용: 횟수 제한(uses)이 있는 능력의 남은 횟수 */
export function usesLeft(game, player) {
  const out = {};
  for (const a of game.getRoleOf(player)?.abilities ?? []) {
    if (a.uses !== null && a.uses !== undefined) out[a.id] = Math.max(0, a.uses - (player.abilityUses?.[a.id] ?? 0));
  }
  return out;
}

/** 스냅샷용: 남은 ms만 */
export function cooldownRemaining(player, now) {
  const out = {};
  for (const [id, readyAt] of Object.entries(player.cooldowns ?? {})) out[id] = Math.max(0, Math.ceil(readyAt - now));
  return out;
}

/**
 * 능력 사용 요청 처리.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function useAbility(game, playerId, { id, targetId }) {
  const now = game.now();
  const player = game.getPlayer(playerId);
  if (!player) return { ok: false, reason: 'noPlayer' };
  const role = game.getRoleOf(player);
  const ability = role?.abilities.find((a) => a.id === id);
  if (!ability) return { ok: false, reason: 'noAbility' };
  // 페이즈: 능력의 phases('playing' | 'meeting') → usableIn
  if (!ability.usableIn.includes(game.phase)) return { ok: false, reason: 'phase' };
  if (!player.alive) return { ok: false, reason: 'dead' };
  if (player.vent) return { ok: false, reason: 'vent' };
  if ((player.cooldowns[id] ?? 0) > now) return { ok: false, reason: 'cooldown' };
  if (ability.uses !== null && ability.uses !== undefined && (player.abilityUses[id] ?? 0) >= ability.uses) return { ok: false, reason: 'noUses' };
  const ctx = game.ctxFor(player, { ability });

  let target = null;
  if (ability.target === 'nearbyPlayer' || ability.target === 'player' || ability.target === 'anyAlivePlayer') {
    target = typeof targetId === 'string' ? game.getPlayer(targetId) : null;
    if (!target || !target.alive) return { ok: false, reason: 'noTarget' }; // 연결이 끊긴 사람도 대상이 된다(재접속 유예 중 — 다른 사람 눈엔 평소와 같다)
    if (target.vent && game.phase === PHASE.PLAYING) return { ok: false, reason: 'noTarget' }; // 벤트 안은 보이지도 닿지도 않는다
    if (target.id === player.id) return { ok: false, reason: 'self' };
    if (ability.canTarget && !ability.canTarget(ctx, target)) return { ok: false, reason: 'invalidTarget' };
    if (ability.target === 'nearbyPlayer') {
      const rangePx = abilityRangeTiles(ability, game.settings) * WORLD.TILE;
      if (Math.hypot(target.x - player.x, target.y - player.y) > rangePx) return { ok: false, reason: 'range' };
      if (!hasLineOfSight(game.grid, player.x, player.y, target.x, target.y)) return { ok: false, reason: 'blocked' };
    }
  } else if (ability.target === 'nearbyBody') {
    // 시체 대상(역병의사 감염): 존재 · canTarget · 사거리 · 벽 없음
    target = typeof targetId === 'string' ? game.bodies.find((b) => b.id === targetId) ?? null : null;
    if (!target) return { ok: false, reason: 'noTarget' };
    if (ability.canTarget && !ability.canTarget(ctx, target)) return { ok: false, reason: 'invalidTarget' };
    if (Math.hypot(target.x - player.x, target.y - player.y) > abilityRangeTiles(ability, game.settings) * WORLD.TILE) return { ok: false, reason: 'range' };
    if (!hasLineOfSight(game.grid, player.x, player.y, target.x, target.y)) return { ok: false, reason: 'blocked' };
  }
  if (!ability.canUse(ctx, target)) return { ok: false, reason: 'cannotUse' };

  const result = ability.use(ctx, target, ability);
  // use가 쿨타임을 직접 다루지 않았으면 기본 쿨타임을 건다
  if (!result?.cooldownHandled) setCooldown(player, id, abilityCooldownMs(ability, game.settings) / game.timeScale, now);
  if (result && result.ok === false) return { ok: false, reason: result.reason ?? 'cancelled' };
  player.abilityUses[id] = (player.abilityUses[id] ?? 0) + 1; // 성공한 사용만 센다
  return { ok: true };
}
