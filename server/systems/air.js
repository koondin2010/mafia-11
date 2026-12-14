// 바깥 공기(사막 기지) — 맵에 바깥 칸(map.outdoor)이 있을 때만 쓴다. 직업과 무관(모든 산 사람이 같다).
//   바깥에 있으면 산소통(p.air, ms)이 실제 시간만큼 줄고, 기지 안(바깥이 아닌 칸)에선 AIR.REFILL_RATE배로 다시 찬다.
//   다 떨어진 채 바깥에 있으면 이동 속도 × AIR.EMPTY_SPEED, 시야 × AIR.EMPTY_VISION — 기지로 돌아오면 바로 풀린다(죽지 않음).
//   유령·배 속·벤트 안은 줄지 않는다.
// 이동 속도 배율(speedMulOf)은 위기 slow(포자)와 함께 여기서 모은다 — 스냅샷 self.speedMul로 클라 예측도 같은 값을 쓴다.
import { AIR, WORLD } from '../../shared/constants.js';
import { isOutdoorTile } from '../map/buildMap.js';
import { crisisSlowMul } from './sabotage.js';

export function initAir(game) {
  for (const p of game.players.values()) { p.air = AIR.MAX_MS; p.outdoor = false; }
}

const tileOf = (v) => Math.floor(v / WORLD.TILE);

/** 매 틱(이동 다음): 바깥 판정 + 산소통 증감 */
export function tickAir(game, dt) {
  if (!game.map.hasOutdoor) return;
  for (const p of game.players.values()) {
    p.outdoor = isOutdoorTile(game.map, tileOf(p.x), tileOf(p.y));
    if (!p.alive || p.eatenBy || p.vent) { p.air = AIR.MAX_MS; continue; }
    const ms = dt * 1000;
    p.air = p.outdoor ? Math.max(0, (p.air ?? AIR.MAX_MS) - ms) : Math.min(AIR.MAX_MS, (p.air ?? AIR.MAX_MS) + ms * AIR.REFILL_RATE);
  }
}

/** 산소통이 비었고 바깥인가 */
export const airEmpty = (game, p) => !!game.map.hasOutdoor && p.alive && p.outdoor && (p.air ?? AIR.MAX_MS) <= 0;

export function airVisionMul(game, p) {
  return airEmpty(game, p) ? AIR.EMPTY_VISION : 1;
}

/** 이 사람의 이동 속도 배율 (유령 = 1) */
export function speedMulOf(game, p) {
  if (!p.alive) return 1;
  let mul = crisisSlowMul(game, p);
  if (airEmpty(game, p)) mul *= AIR.EMPTY_SPEED;
  return mul;
}

/** 스냅샷 self 조각 */
export function airSnapshot(game, p) {
  const out = {};
  if (game.map.hasOutdoor && p.alive) {
    out.air = Math.round(p.air ?? AIR.MAX_MS);
    if (p.outdoor) out.outdoor = true;
  }
  const mul = speedMulOf(game, p);
  if (mul !== 1) out.speedMul = Math.round(mul * 1000) / 1000;
  return out;
}
