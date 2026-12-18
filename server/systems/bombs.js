// 폭탄(폭탄마) — 심기 · 알아챔 · 넘기기 · 폭발 · 회의 정지.
//   심기(능력 use) → REVEAL_MS 뒤 받은 사람 화면에 뜸 → 그로부터 FUSE 7~10초 뒤 폭발.
//   받은 사람은 받은 뒤 PASS_DELAY_MS가 지나면 가까운 아무에게나(진영 무관) 넘길 수 있다 — 터지는 시각은 그대로.
//   회의 동안 시계가 멈추고, 끝났을 때 AFTER_MEETING_MIN_MS보다 적게 남았으면 그만큼으로 늘린다.
//   터지면 시체는 까맣게 탄다(burnt) — 신고·조사·감염 대상이 아니다(unreportable).
// 직업 ID로 분기하지 않는다: 폭탄은 능력 정의의 use에서 game.plantBomb으로 생긴다.
import { BOMB, PHASE, WORLD } from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/physics.js';
import { callRoleHook } from '../roles/index.js';
import { killPlayer } from './kill.js';
import { checkGameEnd } from './gameEnd.js';
import { canSee } from './vision.js';

export function initBombs(game) {
  game.bombs = [];
  game.bombFx = [];
  game.bombSeq ??= 0;
}

export const bombHeldBy = (game, playerId) => (game.bombs ?? []).find((b) => b.holderId === playerId) ?? null;

/** 폭탄 심기 — 검증(사거리·벽·대상)은 능력 시스템이 끝냈다 */
export function plantBomb(game, bomber, target) {
  if (bombHeldBy(game, target.id)) return { ok: false, reason: 'invalidTarget' };
  const now = game.now();
  const ts = game.timeScale;
  const revealAt = now + BOMB.REVEAL_MS / ts;
  const fuse = BOMB.FUSE_MIN_MS + game.randInt(BOMB.FUSE_MAX_MS - BOMB.FUSE_MIN_MS + 1);
  game.bombs.push({
    id: `bomb${++game.bombSeq}`, bomberId: bomber.id, holderId: target.id,
    revealAt, explodeAt: revealAt + fuse / ts, passReadyAt: revealAt + BOMB.PASS_DELAY_MS / ts,
  });
  return { ok: true };
}

/** 넘기기: 받은 사람(알아챈 뒤 PASS_DELAY 지남) → 가까운 산 사람 */
export function passBomb(game, playerId, targetId) {
  const now = game.now();
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  const p = game.getPlayer(playerId);
  if (!p || !p.alive) return { ok: false, reason: 'dead' };
  const bomb = bombHeldBy(game, p.id);
  if (!bomb || now < bomb.revealAt) return { ok: false, reason: 'noBomb' }; // 아직 모르는 폭탄은 넘길 수 없다
  if (p.eatenBy) return { ok: false, reason: 'eaten' };
  if (p.vent) return { ok: false, reason: 'vent' };
  if (p.transit) return { ok: false, reason: 'busy' };
  if (now < bomb.passReadyAt) return { ok: false, reason: 'cooldown' };
  const t = typeof targetId === 'string' ? game.getPlayer(targetId) : null;
  if (!t || !t.alive || t.eatenBy || t.vent || t.transit) return { ok: false, reason: 'noTarget' };
  if (t.id === p.id) return { ok: false, reason: 'self' };
  if (bombHeldBy(game, t.id)) return { ok: false, reason: 'invalidTarget' };
  if (Math.hypot(t.x - p.x, t.y - p.y) > BOMB.PASS_RANGE_TILES * WORLD.TILE) return { ok: false, reason: 'range' };
  if (!hasLineOfSight(game.grid, p.x, p.y, t.x, t.y)) return { ok: false, reason: 'blocked' };
  bomb.holderId = t.id;
  bomb.passReadyAt = now + BOMB.PASS_DELAY_MS / game.timeScale;
  bomb.passedAt = now;
  bomb.explodeAt = Math.max(bomb.explodeAt, now + BOMB.PASS_MIN_LEFT_MS / game.timeScale); // 넘겨받은 사람은 최소 5초
  return { ok: true };
}

function explode(game, bomb, now) {
  game.bombs = game.bombs.filter((b) => b !== bomb);
  const holder = game.getPlayer(bomb.holderId);
  if (!holder?.alive) return;
  const bomber = game.getPlayer(bomb.bomberId) ?? null;
  game.bombFx.push({ id: bomb.id, x: holder.x, y: holder.y, at: now });
  const body = killPlayer(game, holder, { cause: 'bomb' });
  holder.killedBy = bomb.bomberId;
  if (body) { body.burnt = true; body.unreportable = true; body.killerId = bomb.bomberId; }
  if (bomber) { bomber.stats.kills += 1; bomber.roundKills = (bomber.roundKills ?? 0) + 1; }
  callRoleHook(holder.roleId, 'onDeath', game.ctxFor(holder, { killer: bomber, cause: 'bomb', body }));
  if (bomber) callRoleHook(bomber.roleId, 'onKill', game.ctxFor(bomber, { victim: holder }));
  checkGameEnd(game);
}

export function tickBombs(game, now) {
  if (game.bombFx?.length) game.bombFx = game.bombFx.filter((f) => now - f.at < BOMB.FX_MS);
  if (!game.bombs?.length) return;
  for (const bomb of [...game.bombs]) {
    const holder = game.getPlayer(bomb.holderId);
    if (!holder || !holder.alive) { game.bombs = game.bombs.filter((b) => b !== bomb); continue; } // 다른 이유로 죽으면 폭탄도 끝
    if (now < bomb.explodeAt || holder.transit) continue; // 곤돌라·해치 안에선 나올 때까지 기다린다
    explode(game, bomb, now);
    if (game.phase !== PHASE.PLAYING) return;
  }
}

/** 회의가 끝나 PLAYING으로 돌아올 때: 멈춰 있던 만큼 밀고, 너무 조금 남았으면 AFTER_MEETING_MIN_MS로 */
export function resumeBombs(game, shift, now) {
  game.bombFx = [];
  for (const b of game.bombs ?? []) {
    b.revealAt += shift; b.explodeAt += shift; b.passReadyAt += shift;
    const min = now + BOMB.AFTER_MEETING_MIN_MS / game.timeScale;
    if (b.explodeAt < min) b.explodeAt = min;
  }
}

/** 체험 모드 리셋·직업 바꾸기 등: 모두 없앤다 */
export function clearBombs(game) {
  game.bombs = [];
}

/**
 * 스냅샷: 받은 사람에게만 self.bomb { id, passMs, leftMs? (COUNTDOWN 이하일 때만) },
 * 심은 사람·유령에게는 others[].bomb(그 폭탄을 든 사람), 모두에게 시야/들리는 거리 안 폭발 bombFx.
 */
export function bombSelf(game, viewer, now) {
  const b = bombHeldBy(game, viewer.id);
  if (!b || !viewer.alive || now < b.revealAt) return null;
  const left = Math.max(0, b.explodeAt - now);
  const out = { id: b.id, passMs: Math.max(0, Math.ceil(b.passReadyAt - now)) };
  if (left <= BOMB.COUNTDOWN_MS / game.timeScale) out.leftMs = Math.ceil(left * game.timeScale);
  return out;
}

export function bombVisibleOn(game, viewer, p) {
  const b = bombHeldBy(game, p.id);
  if (!b) return false;
  return !viewer.alive || b.bomberId === viewer.id;
}

export function bombFxFor(game, viewer, radius, now) {
  const out = [];
  const ghostView = !viewer.alive;
  for (const f of game.bombFx ?? []) {
    const d = Math.hypot(f.x - viewer.x, f.y - viewer.y) / WORLD.TILE;
    const seen = ghostView || canSee(game.grid, viewer, f, radius);
    if (!seen && d > BOMB.HEAR_TILES) continue;
    const o = { id: f.id, age: Math.round(now - f.at), d: Math.round(d * 10) / 10 };
    if (seen) Object.assign(o, { x: Math.round(f.x), y: Math.round(f.y) });
    out.push(o);
  }
  return out;
}
