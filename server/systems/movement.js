// 서버 이동 시스템 — 입력 저장·검증, 서버 시간 dt 기준 적분, 방 판정.
// 클라 시간은 신뢰하지 않는다. 입력은 "방향"만 받고 거리는 서버가 계산한다.
import { WORLD } from '../../shared/constants.js';
import { normalizeInput, stepPlayer } from '../../shared/physics.js';
import { roomIdAt } from '../map/buildMap.js';

/** input 메시지 반영. seq가 이전보다 작거나 같으면 무시(순서 뒤바뀜 대비) */
export function applyInput(player, { seq, dx, dy }) {
  if (!Number.isInteger(seq) || seq < 0 || seq <= player.lastSeq) return false;
  player.lastSeq = seq;
  player.input = normalizeInput(dx, dy);
  return true;
}

/** 한 틱 이동. dt(초)는 서버 시계 기준 */
export function stepMovement(game, dt) {
  const { grid, map } = game;
  for (const p of game.players.values()) {
    if (!p.alive || !p.connected) continue;
    const { dx, dy } = p.input;
    const bx = p.x, by = p.y;
    if (dx || dy) stepPlayer(grid, p, dx, dy, dt, game.settings.moveSpeed);
    p.moving = Math.hypot(p.x - bx, p.y - by) > 0.05;
    if (dx < -0.01) p.facing = -1;
    else if (dx > 0.01) p.facing = 1;
    p.roomId = roomIdAt(map, Math.floor(p.x / WORLD.TILE), Math.floor(p.y / WORLD.TILE));
  }
}

/** 스폰 지점에 원형 배치 */
export function placeAtSpawns(game) {
  let i = 0;
  for (const p of game.players.values()) {
    const s = game.map.spawns[i % game.map.spawns.length];
    i += 1;
    p.x = s.x * WORLD.TILE;
    p.y = s.y * WORLD.TILE;
    p.input = { dx: 0, dy: 0 };
    p.moving = false;
    p.facing = s.x < game.map.emergency.x ? 1 : -1;
    p.roomId = roomIdAt(game.map, Math.floor(s.x), Math.floor(s.y));
  }
}
