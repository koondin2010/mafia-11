// 바깥 공기 · 에어록 (사막 기지). 맵에 바깥 칸(outdoor)이 있을 때만 동작한다.
//   - 기지 밖으로는 걸어 나갈 수 없다(문이 없다). 산소 장비실 에어록에서 산소통을 끼우는 작업(AIR.EXIT)을 끝내면
//     해치로 걸어 들어가 바깥 해치 앞으로 나온다(transit). 그때 산소통 = AIR.TANK_MS, 바깥에서는 줄기만 한다.
//   - 바깥 해치 앞에서 AIR.ENTER 작업을 끝내면 같은 연출로 기지 안(산소통 끼운 자리)으로 돌아온다.
//   - 바깥에서 산소통이 0이 되면(들어가는 작업 중이어도) AIR.SUFFOCATE_MS 동안 점점 느려지다가 시체 없이 죽는다(cause 'suffocate').
//     그 자리에는 모래 더미(game.sandPiles — 장식, 신고 불가)가 쌓인다.
//   - 유령·배 속·체험 봇은 해당 없음. 벤트 안·통과 중에는 줄지 않는다.
// 서버 상태: p.air(ms | null = 기지 안) · p.outdoor · p.suffocateAt · p.transit {side, at, from, hatchA, hatchB, to}
import { AIR, WORLD, PHASE } from '../../shared/constants.js';
import { isOutdoorTile, roomIdAt } from '../map/buildMap.js';
import { crisisSlowMul } from './sabotage.js';
import { killPlayer } from './kill.js';
import { checkGameEnd } from './gameEnd.js';
import { callRoleHook } from '../roles/index.js';
import { stepCable } from './cable.js';

const TS = WORLD.TILE;
const tileOf = (v) => Math.floor(v / TS);

/** 라운드 시작(허브 배치 뒤): 모두 기지 안 */
export function initAir(game) {
  game.sandPiles ??= [];
  for (const p of game.players.values()) { p.air = null; p.outdoor = false; p.suffocateAt = null; p.transit = null; }
}

const exempt = (p) => !p.alive || p.eatenBy || p.bot;

/** 에어록 작업 성공(missions.js) → 해치 통과 시작. side 'out' = 안 → 밖, 'in' = 밖 → 안 */
export function beginTransit(game, p, airlock, side, now = game.now()) {
  const tp = (pt) => ({ x: pt.x * TS, y: pt.y * TS });
  const out = side === 'out';
  p.transit = {
    side, at: now, airlockId: airlock.id,
    from: { x: p.x, y: p.y },
    hatchA: tp(out ? airlock.hatchIn : airlock.hatchOut), // 걸어 들어가는 해치
    hatchB: tp(out ? airlock.hatchOut : airlock.hatchIn), // 걸어 나오는 해치
    to: tp(out ? airlock.outside : airlock.inside),
  };
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq;
  p.moveBudget = 0;
  game.hatchFx ??= [];
  game.hatchFx.push({ airlockId: airlock.id, side, at: now, ...tp(out ? airlock.hatchIn : airlock.hatchOut) });
}

const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

/** 통과 중 위치(서버가 직접 옮긴다 — 입력은 버린다) */
function stepTransit(game, p, now) {
  const t = p.transit;
  const e = now - t.at;
  if (p.inputQueue.length) { p.lastSeq = p.inputQueue[p.inputQueue.length - 1].seq; p.inputQueue.length = 0; }
  p.moveBudget = 0;
  if (e >= AIR.TRANSIT_MS) {
    p.x = t.to.x; p.y = t.to.y;
    p.transit = null;
    p.moving = false;
  } else if (e < AIR.TRANSIT_SWAP_MS) {
    const k = ease(Math.min(1, e / (AIR.TRANSIT_SWAP_MS * 0.8)));
    p.x = lerp(t.from.x, t.hatchA.x, k); p.y = lerp(t.from.y, t.hatchA.y, k);
    p.moving = k < 1;
  } else {
    if (!t.swapped) {
      t.swapped = true;
      if (t.side === 'out') p.air = AIR.TANK_MS; // 새 산소통으로 바깥에
      else { p.air = null; p.suffocateAt = null; }
    }
    const k = ease(Math.min(1, (e - AIR.TRANSIT_SWAP_MS) / (AIR.TRANSIT_MS - AIR.TRANSIT_SWAP_MS)));
    p.x = lerp(t.hatchB.x, t.to.x, k); p.y = lerp(t.hatchB.y, t.to.y, k);
    p.moving = k < 1;
  }
  const dx = t.swapped ? t.to.x - t.hatchB.x : t.hatchA.x - t.from.x;
  if (Math.abs(dx) > 2) p.facing = dx < 0 ? -1 : 1;
  p.roomId = roomIdAt(game.map, tileOf(p.x), tileOf(p.y));
}

/** 해치 안에 들어가 있는 순간(다른 사람에게 안 보임) */
export const inHatch = (game, p) => !!p.transit && p.transit.kind !== 'cable' && Math.abs(game.now() - p.transit.at - AIR.TRANSIT_SWAP_MS) < AIR.TRANSIT_SWAP_MS * 0.22;

/** 이동 시스템이 이 사람을 건너뛰어야 하나(통과 중) */
export const inTransit = (p) => !!p.transit;

/** 매 틱(PLAYING): 통과 진행 · 산소통 · 질식 */
export function tickAir(game, dt, now = game.now()) {
  if (game.phase !== PHASE.PLAYING) return;
  // 케이블카(협곡): 바깥 공기와 무관
  for (const p of game.players.values()) {
    if (p.transit?.kind !== 'cable') continue;
    if (!p.alive || p.eatenBy) p.transit = null;
    else stepCable(game, p, now);
  }
  if (!game.map.hasOutdoor) return;
  if (game.hatchFx?.length) game.hatchFx = game.hatchFx.filter((f) => now - f.at < 1400);
  for (const p of game.players.values()) {
    if (p.transit) { if (exempt(p)) p.transit = null; else stepTransit(game, p, now); }
    p.outdoor = isOutdoorTile(game.map, tileOf(p.x), tileOf(p.y));
    if (exempt(p) || !p.outdoor) {
      if (!p.transit) { p.air = null; p.suffocateAt = null; }
      continue;
    }
    if (p.transit || p.vent) continue; // 통과 중·벤트 안에서는 줄지 않는다
    p.air = Math.max(0, (p.air ?? AIR.TANK_MS) - dt * 1000);
    if (p.air > 0) { p.suffocateAt = null; continue; }
    p.suffocateAt ??= now;
    if (now - p.suffocateAt >= AIR.SUFFOCATE_MS) suffocate(game, p, now);
  }
}

/** 질식: 시체 없이 사망 + 모래 더미(장식) */
function suffocate(game, p, now) {
  game.sandPiles ??= [];
  game.sandPiles.push({ id: `s${++game.sandSeq || (game.sandSeq = 1)}`, x: p.x, y: p.y + 6, at: now });
  p.suffocateAt = null;
  p.air = null;
  killPlayer(game, p, { createBody: false, cause: 'suffocate' });
  callRoleHook(p.roleId, 'onDeath', game.ctxFor(p, { killer: null, cause: 'suffocate', body: null }));
  checkGameEnd(game);
}

/** 이동 속도 배율: 위기(포자) × 질식(점점 느려짐) */
export function speedMulOf(game, p) {
  if (!p.alive) return 1;
  let mul = crisisSlowMul(game, p);
  if (p.suffocateAt != null) {
    const k = Math.min(1, (game.now() - p.suffocateAt) / AIR.SUFFOCATE_MS);
    mul *= 1 - (1 - AIR.SUFFOCATE_MIN_SPEED) * k;
  }
  return mul;
}

/** 본인 스냅샷: air(바깥·통과 중) · outdoor · suffocate(질식 경과 ms) · transit{side, ms} · speedMul */
export function airSnapshot(game, p) {
  const out = {};
  if (p.transit?.kind === 'cable' && p.alive) out.transit = { kind: 'cable', cableId: p.transit.cableId, side: p.transit.side, ms: Math.round(game.now() - p.transit.at), dur: Math.round(p.transit.dur) };
  if (game.map.hasOutdoor && p.alive) {
    if (p.air != null) out.air = Math.round(p.air);
    if (p.outdoor) out.outdoor = true;
    if (p.suffocateAt != null) out.suffocate = Math.round(game.now() - p.suffocateAt);
    if (p.transit) out.transit = { side: p.transit.side, ms: Math.round(game.now() - p.transit.at) };
  }
  const mul = speedMulOf(game, p);
  if (mul !== 1) out.speedMul = Math.round(mul * 1000) / 1000;
  return out;
}
