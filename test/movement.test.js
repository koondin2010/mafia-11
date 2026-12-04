import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, moveCircle, stepPlayer, normalizeInput, speedPx } from '../shared/physics.js';
import { WORLD } from '../shared/constants.js';
import { applyInput } from '../server/systems/movement.js';

const TS = WORLD.TILE;
const R = WORLD.PLAYER_RADIUS;

/** 문자열 그림 → 그리드. '#'=벽, '.'=바닥 */
function gridFrom(rows) {
  const tiles = rows.join('').replace(/#/g, '1').replace(/\./g, '2');
  return makeGrid({ width: rows[0].length, height: rows.length, tileSize: TS, tiles });
}

const room = gridFrom([
  '##########',
  '#........#',
  '#........#',
  '#........#',
  '#....#...#',
  '#........#',
  '##########',
]);

test('벽 관통 불가: 오른쪽 벽으로 계속 밀어도 벽 안쪽에 머문다', () => {
  const p = { x: 5 * TS, y: 2.5 * TS };
  for (let i = 0; i < 200; i++) stepPlayer(room, p, 1, 0, 0.05, 1);
  assert.ok(p.x <= 9 * TS - R + 0.01, `x=${p.x}`);
  assert.ok(p.x > 9 * TS - R - 1);
});

test('벽 따라 슬라이딩: 대각선으로 벽에 붙으면 벽을 따라 미끄러진다', () => {
  const p = { x: 3 * TS, y: 1 * TS + R + 2 }; // 위쪽 벽 근처
  const y0 = p.y;
  for (let i = 0; i < 20; i++) stepPlayer(room, p, 1, -1, 0.05, 1);
  assert.ok(p.x > 3 * TS + 50, `x 방향으로 진행해야 함: ${p.x}`);
  assert.ok(p.y >= TS + R - 0.01 && p.y <= y0, `y는 벽에 막힘: ${p.y}`);
});

test('대각 입력도 직선과 같은 속도 (정규화)', () => {
  const a = { x: 3 * TS, y: 3 * TS }, b = { x: 3 * TS, y: 3 * TS };
  stepPlayer(room, a, 1, 0, 0.1, 1);
  stepPlayer(room, b, 1, 1, 0.1, 1);
  const da = Math.hypot(a.x - 3 * TS, a.y - 3 * TS), db = Math.hypot(b.x - 3 * TS, b.y - 3 * TS);
  assert.ok(Math.abs(da - db) < 0.01, `${da} vs ${db}`);
  assert.deepEqual(normalizeInput(3, 4), { dx: 0.6, dy: 0.8 });
  assert.deepEqual(normalizeInput(0, 0), { dx: 0, dy: 0 });
  assert.deepEqual(normalizeInput(NaN, 1), { dx: 0, dy: 0 });
});

test('속도 배율 반영 (기본 4.6타일/초 × moveSpeed)', () => {
  assert.equal(speedPx(1), 4.6 * TS);
  const a = { x: 2 * TS, y: 2.5 * TS }, b = { x: 2 * TS, y: 2.5 * TS };
  stepPlayer(room, a, 1, 0, 0.1, 1);
  stepPlayer(room, b, 1, 0, 0.1, 1.5);
  assert.ok(Math.abs((b.x - 2 * TS) / (a.x - 2 * TS) - 1.5) < 1e-6);
});

test('큰 dt에서도 터널링 없음 (얇은 기둥 통과 불가)', () => {
  // (5,4) 기둥 왼쪽에서 오른쪽으로 한 번에 크게 이동
  const p = { x: 4 * TS, y: 4.5 * TS };
  moveCircle(room, p, TS * 4, 0);
  assert.ok(p.x <= 5 * TS - R + 0.01, `기둥을 뚫으면 안 됨: ${p.x}`);
});

test('applyInput: 순서가 뒤바뀐 seq는 무시, 벡터 정규화', () => {
  const pl = { lastSeq: -1, input: { dx: 0, dy: 0 } };
  assert.equal(applyInput(pl, { seq: 5, dx: 1, dy: 1 }), true);
  assert.ok(Math.abs(Math.hypot(pl.input.dx, pl.input.dy) - 1) < 1e-9);
  assert.equal(applyInput(pl, { seq: 3, dx: -1, dy: 0 }), false);
  assert.equal(pl.lastSeq, 5);
  assert.equal(applyInput(pl, { seq: 1.5, dx: 0, dy: 0 }), false);
});
