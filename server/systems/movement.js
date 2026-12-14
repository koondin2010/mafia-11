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
    if (p.transit) continue; // 에어록 통과 중: 서버가 직접 옮긴다(air.js stepTransit)
    if (p.missionSession || p.vent || p.eatenBy) {
      // 미션 중·벤트 안에선 정지: 들어온 입력은 버리고 ack만 (클라는 서버 위치로 맞춘다)
      if (p.inputQueue.length) { p.lastSeq = p.inputQueue[p.inputQueue.length - 1].seq; p.inputQueue.length = 0; }
      p.moveBudget = 0;
      p.moving = false;
      continue;
    }
    p.moveBudget = Math.min(WORLD.MOVE_BUDGET_MAX, p.moveBudget + dt);
    const q = p.inputQueue;
    while (q.length && p.moveBudget >= INPUT_STEP - 1e-6) {
      const inp = q.shift();
      p.moveBudget -= INPUT_STEP;
      const bx = p.x, by = p.y;
      stepPlayer(grid, p, inp.dx, inp.dy, INPUT_STEP, game.settings.moveSpeed * (p.speedMul ?? 1), !p.alive);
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
/**
 * 긴급 테이블 둘레에 인원수만큼 고르게 배치한다(사람이 적어도 한쪽에 몰리지 않게).
 * 막힌 자리면 반지름을 조금씩 넓히고, 끝내 안 되면 검증된 map.spawns를 쓴다.
 */
export function spawnPoints(map, grid, n) {
  const e = map.emergency;
  const r0 = WORLD.SPAWN_RADIUS_TILES;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    let pt = null;
    for (let r = r0; r <= r0 + 2 && !pt; r += 0.5) {
      const x = (e.x + Math.cos(a) * r) * WORLD.TILE, y = (e.y + Math.sin(a) * r) * WORLD.TILE;
      if (circleFree(grid, x, y, WORLD.PLAYER_RADIUS + 2)) pt = { x, y };
    }
    if (!pt) { const s = map.spawns[i % map.spawns.length]; pt = { x: s.x * WORLD.TILE, y: s.y * WORLD.TILE }; }
    pts.push(pt);
  }
  return pts;
}

export function circleFree(grid, x, y, r) {
  const ts = grid.ts;
  for (let ty = Math.floor((y - r) / ts); ty <= Math.floor((y + r) / ts); ty++) {
    for (let tx = Math.floor((x - r) / ts); tx <= Math.floor((x + r) / ts); tx++) {
      if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height || grid.solid[ty * grid.width + tx]) return false;
    }
  }
  return true;
}

export function placeAtSpawns(game) {
  const list = [...game.players.values()];
  const pts = spawnPoints(game.map, game.grid, list.length);
  list.forEach((p, i) => {
    const s = { x: pts[i].x / WORLD.TILE, y: pts[i].y / WORLD.TILE };
    p.x = pts[i].x;
    p.y = pts[i].y;
    p.inputQueue.length = 0;
    p.lastSeq = p.lastQueuedSeq; // 버린 입력까지 처리된 것으로 ack → 클라가 재적용하지 않음
    p.moveBudget = 0;
    p.moving = false;
    p.lastMovedAt = -Infinity;
    p.facing = s.x < game.map.emergency.x ? 1 : -1;
    p.roomId = roomIdAt(game.map, Math.floor(s.x), Math.floor(s.y));
  });
}
