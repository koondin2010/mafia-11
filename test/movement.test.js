import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, moveCircle, stepPlayer, normalizeInput, speedPx } from '../shared/physics.js';
import { WORLD } from '../shared/constants.js';
import { applyInput, stepMovement, initMovementState, INPUT_STEP } from '../server/systems/movement.js';
import { RateLimiter, TokenBucket } from '../server/net.js';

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

test('속도 배율 반영 (기본 WORLD.BASE_SPEED_TILES × moveSpeed)', () => {
  assert.equal(speedPx(1), WORLD.BASE_SPEED_TILES * TS);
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

function mkPlayer() {
  const p = { id: 'p', alive: true, connected: true, x: 3 * TS, y: 3.5 * TS, facing: 1 };
  initMovementState(p);
  return p;
}
const mkGame = (p) => ({ grid: room, map: { width: 10, height: 7, roomGrid: [] , rooms: [] }, settings: { moveSpeed: 1 }, players: new Map([[p.id, p]]) });

test('applyInput: 중복·역순 seq 무시, 정규화해서 대기열에 쌓음', () => {
  const pl = mkPlayer();
  assert.equal(applyInput(pl, { seq: 5, dx: 1, dy: 1 }), true);
  assert.ok(Math.abs(Math.hypot(pl.inputQueue[0].dx, pl.inputQueue[0].dy) - 1) < 1e-9);
  assert.equal(applyInput(pl, { seq: 3, dx: -1, dy: 0 }), false);
  assert.equal(applyInput(pl, { seq: 5, dx: -1, dy: 0 }), false);
  assert.equal(applyInput(pl, { seq: 1.5, dx: 0, dy: 0 }), false);
  assert.equal(pl.inputQueue.length, 1);
});

test('고정 스텝: 서버 결과 = 같은 입력을 클라가 예측한 결과 (틱 타이밍이 흔들려도)', () => {
  const pl = mkPlayer();
  const game = mkGame(pl);
  const client = { x: pl.x, y: pl.y };
  const inputs = [];
  for (let i = 1; i <= 30; i++) inputs.push({ seq: i, dx: i < 15 ? 1 : 0.6, dy: i < 15 ? 0 : 0.8 });
  for (const inp of inputs) stepPlayer(room, client, inp.dx, inp.dy, INPUT_STEP, 1);
  // 입력이 몰려서/띄엄띄엄 도착하고 틱 간격도 불규칙
  let k = 0, now = 0;
  const dts = [0.05, 0.03, 0.09, 0.04, 0.07, 0.05, 0.12, 0.02, 0.05, 0.06, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05];
  for (const dt of dts) {
    const n = Math.floor(Math.random() * 4);
    for (let j = 0; j < n && k < inputs.length; j++) applyInput(pl, inputs[k++]);
    now += dt * 1000;
    stepMovement(game, dt, now);
  }
  while (k < inputs.length) applyInput(pl, inputs[k++]);
  for (let j = 0; j < 30; j++) { now += 50; stepMovement(game, 0.05, now); }
  assert.equal(pl.lastSeq, 30);
  assert.ok(Math.abs(pl.x - client.x) < 1e-6 && Math.abs(pl.y - client.y) < 1e-6, `${pl.x},${pl.y} vs ${client.x},${client.y}`);
});

test('속도 조작 불가: 입력을 한꺼번에 많이 보내도 실제 시간만큼만 움직인다', () => {
  const pl = mkPlayer();
  const game = mkGame(pl);
  pl.x = 1.5 * TS; pl.y = 2.5 * TS;
  for (let i = 1; i <= 40; i++) applyInput(pl, { seq: i, dx: 1, dy: 0 });
  stepMovement(game, 0.05, 50); // 50ms 동안
  const moved = pl.x - 1.5 * TS;
  assert.ok(moved <= speedPx(1) * 0.05 + speedPx(1) * INPUT_STEP + 1e-6, `moved ${moved}`);
});

test('레이트리밋: 이동 입력 몰림은 토큰 버킷으로 흡수, 일반 경고는 시간이 지나면 줄어든다', () => {
  let t = 0;
  const tb = new TokenBucket(40, 60, () => t);
  let ok = 0;
  for (let i = 0; i < 60; i++) if (tb.hit()) ok += 1; // 모바일망 몰림
  assert.equal(ok, 60);
  assert.equal(tb.hit(), false);
  t += 1000;
  assert.equal(tb.hit(), true);
  const rl = new RateLimiter(20, () => t);
  for (let i = 0; i < 25; i++) rl.hit();
  assert.equal(rl.strikes, 5);
  for (let s = 0; s < 6; s++) { t += 1000; rl.hit(); }
  assert.ok(rl.strikes <= 1, `strikes ${rl.strikes}`);
});

test('둥근 소품(propShapes): 발자국 구석은 지나가고 가운데 타원은 막힌다', async () => {
  const { circleFree } = await import('../shared/physics.js');
  const rows = ['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#########'];
  const tiles = rows.join('').replace(/#/g, '1').replace(/\./g, '2').split('');
  const pond = { kind: 'pond', x: 2, y: 2, w: 5, h: 3, solid: true };
  for (let y = pond.y; y < pond.y + pond.h; y++) for (let x = pond.x; x < pond.x + pond.w; x++) tiles[y * 9 + x] = '4';
  const g = makeGrid({ width: 9, height: 7, tileSize: TS, tiles: tiles.join(''), props: [pond] });
  assert.equal(g.solid[2 * 9 + 2], 0, '소품 칸이지만 칸 전체로는 안 막음');
  assert.equal(g.propSoft[2 * 9 + 2], 1);
  assert.ok(circleFree(g, 2.3 * TS, 2.3 * TS, R), '타원 바깥 구석은 빈자리');
  assert.ok(!circleFree(g, 4.5 * TS, 3.5 * TS, R), '가운데는 막힘');
  // 가운데로 걸어 들어가도 타원 밖에서 멈춘다
  const p = { x: 4.5 * TS, y: 1.4 * TS };
  for (let i = 0; i < 60; i++) stepPlayer(g, p, 0, 1, 1 / 30);
  const e = { cx: 4.5 * TS, cy: 3.5 * TS, rx: 0.48 * 5 * TS, ry: 0.45 * 3 * TS };
  assert.ok(((p.x - e.cx) / e.rx) ** 2 + ((p.y - e.cy) / e.ry) ** 2 > 1, '타원 안으로 못 들어감');
  // 표에 없는 소품은 예전처럼 칸 전체
  const crate = makeGrid({ width: 9, height: 7, tileSize: TS, tiles: tiles.join(''), props: [{ ...pond, kind: 'crate' }] });
  assert.equal(crate.solid[2 * 9 + 2], 1);
});
