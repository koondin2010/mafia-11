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
      if (onlyAbility && a.id !== onlyAbility && !(onlyAbility === 'kill' && a.resetWithKill)) continue; // 폭탄처럼 킬 대신인 능력도 회의 뒤 킬처럼
      p.cooldowns[a.id] = now + abilityCooldownMs(a, game.settings) / game.timeScale;
    }
  }
}

/**
 * 회의(토론·투표·결과) 동안 모든 능력 쿨타임은 흐르지 않는다.
 * 회의 시작에 멈춘 시각을 기록하고, PLAYING으로 돌아올 때 멈춰 있던 시간만큼 준비 시각을 뒤로 민다.
 */
export function pauseCooldowns(game, now = game.now()) {
  game.cooldownPausedAt = now;
}

export function resumeCooldowns(game, now = game.now()) {
  const at = game.cooldownPausedAt;
  game.cooldownPausedAt = null;
  if (at === null || at === undefined) return 0;
  const shift = Math.max(0, now - at);
  for (const p of game.players.values()) {
    for (const [id, readyAt] of Object.entries(p.cooldowns ?? {})) if (readyAt > at) p.cooldowns[id] = readyAt + shift;
  }
  return shift;
}

/** 잠긴 능력 해금(직업 훅에서) — readyInMs 뒤부터 쓸 수 있다. 스냅샷 self.unlocked로 본인에게 알린다 */
export function unlockAbility(game, player, abilityId, readyInMs = 0, now = game.now()) {
  (player.unlocked ??= {})[abilityId] = true;
  player.cooldowns[abilityId] = now + readyInMs / game.timeScale;
}

export function setCooldown(player, abilityId, ms, now) {
  player.cooldowns[abilityId] = now + ms;
}

/**
 * 능력의 지금 횟수 제한(null = 무제한). 능력 속성 `unlimitedWhenAlone`이면
 * 같은 팀 산 사람이 자기 혼자일 때 횟수 제한이 풀린다(역병의사: 마피아 중 혼자 남으면 킬을 기본 쿨타임으로 계속).
 */
export function usesLimit(game, player, ability) {
  if (ability.uses === null || ability.uses === undefined) return null;
  if (ability.unlimitedWhenAlone && player.alive) {
    const team = game.getRoleOf(player)?.team;
    let mates = 0;
    for (const p of game.players.values()) if (p !== player && p.alive && game.getRoleOf(p)?.team === team) mates += 1;
    if (mates === 0) return null;
  }
  return ability.uses;
}

/** 스냅샷용: 횟수 제한(uses)이 있는 능력의 남은 횟수 */
export function usesLeft(game, player) {
  const out = {};
  for (const a of game.getRoleOf(player)?.abilities ?? []) {
    const lim = usesLimit(game, player, a);
    if (lim !== null) out[a.id] = Math.max(0, lim - (player.abilityUses?.[a.id] ?? 0));
  }
  return out;
}

/** 스냅샷용: 남은 ms만. 회의 중(pausedAt)이면 멈춘 시각 기준 */
export function cooldownRemaining(player, now, pausedAt = null) {
  const out = {};
  const t = pausedAt ?? now;
  for (const [id, readyAt] of Object.entries(player.cooldowns ?? {})) out[id] = Math.max(0, Math.ceil(readyAt - t));
  return out;
}

/**
 * 능력 사용 요청 처리.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function useAbility(game, playerId, { id, targetId, guess }) {
  const now = game.now();
  const player = game.getPlayer(playerId);
  if (!player) return { ok: false, reason: 'noPlayer' };
  const role = game.getRoleOf(player);
  const ability = role?.abilities.find((a) => a.id === id);
  if (!ability) return { ok: false, reason: 'noAbility' };
  // 페이즈: 능력의 phases('playing' | 'meeting') → usableIn
  if (!ability.usableIn.includes(game.phase)) return { ok: false, reason: 'phase' };
  if (!player.alive) return { ok: false, reason: 'dead' };
  if (player.eatenBy) return { ok: false, reason: 'eaten' }; // 배 속에선 아무것도 못 한다
  if (ability.locked && !player.unlocked?.[id]) return { ok: false, reason: 'locked' }; // 해금 전 능력(스파이 골드건)
  if (player.vent) return { ok: false, reason: 'vent' };
  if (player.transit && game.phase === PHASE.PLAYING) return { ok: false, reason: 'busy' }; // 에어록 통과·곤돌라 안
  if (player.waiting?.[id]) return { ok: false, reason: 'waiting' }; // 화살표가 끝나기를 기다리는 능력(장의사 추적)
  if ((player.cooldowns[id] ?? 0) > (game.cooldownPausedAt ?? now)) return { ok: false, reason: 'cooldown' }; // 회의 중엔 멈춘 시각 기준
  const limit = usesLimit(game, player, ability);
  if (limit !== null && (player.abilityUses[id] ?? 0) >= limit) return { ok: false, reason: 'noUses' };
  const ctx = game.ctxFor(player, { ability, guess: typeof guess === 'string' ? guess.slice(0, 24) : null }); // guess: 저격수 직업 맞히기

  let target = null;
  if (ability.target === 'nearbyPlayer' || ability.target === 'player' || ability.target === 'anyAlivePlayer') {
    target = typeof targetId === 'string' ? game.getPlayer(targetId) : null;
    if (!target || !target.alive || target.eatenBy) return { ok: false, reason: 'noTarget' }; // 연결이 끊긴 사람도 대상이 된다(재접속 유예 중 — 다른 사람 눈엔 평소와 같다)
    if (target.vent && game.phase === PHASE.PLAYING) return { ok: false, reason: 'noTarget' }; // 벤트 안은 보이지도 닿지도 않는다
    if (target.transit && game.phase === PHASE.PLAYING) return { ok: false, reason: 'noTarget' }; // 곤돌라·해치 안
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
    if (!target || target.unreportable) return { ok: false, reason: 'noTarget' }; // 탄 시체는 조사·감염도 안 된다
    if (ability.canTarget && !ability.canTarget(ctx, target)) return { ok: false, reason: 'invalidTarget' };
    if (Math.hypot(target.x - player.x, target.y - player.y) > abilityRangeTiles(ability, game.settings) * WORLD.TILE) return { ok: false, reason: 'range' };
    if (!hasLineOfSight(game.grid, player.x, player.y, target.x, target.y)) return { ok: false, reason: 'blocked' };
  } else if (ability.target === 'nearbyVent') {
    // 벤트 대상(기계공): 존재만 — 거리·시선·쿨타임은 벤트 시스템(ventAction)이 본다
    target = typeof targetId === 'string' ? game.map.vents?.find((v) => v.id === targetId) ?? null : null;
    if (!target) return { ok: false, reason: 'noTarget' };
  }
  if (!ability.canUse(ctx, target)) return { ok: false, reason: 'cannotUse' };

  const result = ability.use(ctx, target, ability);
  // use가 쿨타임을 직접 다루지 않았으면 기본 쿨타임을 건다
  if (!result?.cooldownHandled) {
    const cdMs = abilityCooldownMs(ability, game.settings) / game.timeScale;
    // 회의 중엔 멈춘 시각 기준(쿨타임 0인 회의 능력이 막히지 않게 — 저격수)
    if (cdMs > 0) setCooldown(player, id, cdMs, game.cooldownPausedAt ?? now);
    else delete player.cooldowns[id];
  }
  if (result && result.ok === false) return { ok: false, reason: result.reason ?? 'cancelled' };
  player.abilityUses[id] = (player.abilityUses[id] ?? 0) + 1; // 성공한 사용만 센다
  // 횟수를 다 쓴 능력(자경단 처단·역병의사 킬 등 1회용)은 쿨타임을 돌리지 않는다 — 그대로 꺼진 상태(x0)
  if (limit !== null && player.abilityUses[id] >= limit) delete player.cooldowns[id];
  return { ok: true };
}
