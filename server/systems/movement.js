// 서버 이동 시스템 — 고정 시간 입력 대기열 방식.
//  - 클라는 1/INPUT_HZ초마다 입력 1개를 보낸다(이동 중일 때만). 입력 1개 = 정확히 1/INPUT_HZ초 분량의 이동.
//  - 서버는 틱마다 흐른 실제 시간만큼 "이동 예산"을 쌓고, 예산이 허락하는 만큼 대기열의 입력을 순서대로 소화한다.
//    → 클라 예측과 서버 결과가 같은 입력·같은 dt로 계산되어 어긋나지 않는다(네트워크가 흔들려도 결과는 같음).
//    → 예산이 실제 시간에 묶여 있으므로 입력을 많이 보내도 더 빨리 움직일 수 없다(MOVE_BUDGET_MAX 만큼만 몰아서 처리).
import { WORLD } from '../../shared/constants.js';
import { normalizeInput, stepPlayer } from '../../shared/physics.js';
import { roomIdAt } from '../map/buildMap.js';

export const INPUT_STEP = 1 / WORLD.INPUT_HZ;
const MOVING_HOLD_MS = 160; // 입력이 잠깐 비어도 걷는 모션이 깜빡이지 않게

export function initMovementState(p) {
  p.inputQueue = [];
  p.lastQueuedSeq = -1; // 받은 마지막 seq (순서 검사)
  p.lastSeq = -1; // 처리 완료한 마지막 seq (= 스냅샷 ack)
  p.moveBudget = 0;
  p.lastMovedAt = -Infinity;
  p.moving = false;
}

/** input 메시지를 대기열에 넣는다. seq가 이전보다 작거나 같으면 무시(중복·순서 뒤바뀜) */
export function applyInput(player, { seq, dx, dy }) {
  if (!Number.isInteger(seq) || seq < 0 || seq <= player.lastQueuedSeq) return false;
  player.lastQueuedSeq = seq;
  const v = normalizeInput(dx, dy);
  player.inputQueue.push({ seq, dx: v.dx, dy: v.dy });
  if (player.inputQueue.length > WORLD.INPUT_QUEUE_MAX) player.inputQueue.shift(); // 오래된 것부터 버림(클라가 보정)
  return true;
}

/** 한 틱. dt(초)는 서버 시계 기준, now(ms)는 걷기 모션 판정용 */
export function stepMovement(game, dt, now = 0) {
  const { grid, map } = game;
  for (const p of game.players.values()) {
    if (!p.connected) continue; // 유령(alive=false)도 움직인다 — 벽 무시
    p.moveBudget = Math.min(WORLD.MOVE_BUDGET_MAX, p.moveBudget + dt);
    const q = p.inputQueue;
    while (q.length && p.moveBudget >= INPUT_STEP - 1e-6) {
      const inp = q.shift();
      p.moveBudget -= INPUT_STEP;
      const bx = p.x, by = p.y;
      stepPlayer(grid, p, inp.dx, inp.dy, INPUT_STEP, game.settings.moveSpeed, !p.alive);
      if (Math.hypot(p.x - bx, p.y - by) > 0.05) p.lastMovedAt = now;
      if (inp.dx < -0.01) p.facing = -1;
      else if (inp.dx > 0.01) p.facing = 1;
      p.lastSeq = inp.seq;
    }
    p.moving = now - p.lastMovedAt <= MOVING_HOLD_MS;
    p.roomId = roomIdAt(map, Math.floor(p.x / WORLD.TILE), Math.floor(p.y / WORLD.TILE));
  }
}

/** 스폰 지점에 원형 배치 (대기 중인 입력은 버린다; seq 기록은 유지) */
export function placeAtSpawns(game) {
  let i = 0;
  for (const p of game.players.values()) {
    const s = game.map.spawns[i % game.map.spawns.length];
    i += 1;
    p.x = s.x * WORLD.TILE;
    p.y = s.y * WORLD.TILE;
    p.inputQueue.length = 0;
    p.lastSeq = p.lastQueuedSeq; // 버린 입력까지 처리된 것으로 ack → 클라가 재적용하지 않음
    p.moveBudget = 0;
    p.moving = false;
    p.lastMovedAt = -Infinity;
    p.facing = s.x < game.map.emergency.x ? 1 : -1;
    p.roomId = roomIdAt(game.map, Math.floor(s.x), Math.floor(s.y));
  }
}
