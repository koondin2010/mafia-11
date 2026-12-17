import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../shared/physics.js';
import { WORLD, DEFAULT_SETTINGS, TIMING } from '../shared/constants.js';
import { hasLineOfSight, canSee, visionRadiusTiles } from '../server/systems/vision.js';
import { getRole } from '../server/roles/index.js';
import { Game } from '../server/game.js';
import { Lobby } from '../server/lobby.js';
import { fakeClock, quietLog, seededRand, setupRoom } from './_helpers.js';

const TS = WORLD.TILE;
const grid = makeGrid({
  width: 12, height: 5, tileSize: TS,
  tiles: ['111111111111', '122222122221', '122222122221', '122222222221', '111111111111'].join(''),
});
const at = (tx, ty) => ({ x: (tx + 0.5) * TS, y: (ty + 0.5) * TS });

test('벽 뒤는 안 보이고, 트인 직선은 보인다', () => {
  assert.equal(hasLineOfSight(grid, at(2, 1).x, at(2, 1).y, at(9, 1).x, at(9, 1).y), false); // (6,1) 벽
  assert.equal(hasLineOfSight(grid, at(2, 3).x, at(2, 3).y, at(9, 3).x, at(9, 3).y), true);
  assert.equal(hasLineOfSight(grid, at(3, 2).x, at(3, 2).y, at(3, 2).x, at(3, 2).y), true);
});

test('반경 밖이면 직선이 트여 있어도 안 보인다', () => {
  assert.equal(canSee(grid, at(1, 3), at(10, 3), 5), false);
  assert.equal(canSee(grid, at(1, 3), at(5, 3), 5), true);
});

test('시야 반경은 직업의 visionSetting 속성으로 결정 (직업 ID 분기 없음)', () => {
  const s = { ...DEFAULT_SETTINGS, roleDetail: true, visionCrew: 4, visionMafia: 11 };
  assert.equal(getRole('citizen').visionSetting, 'visionCrew');
  assert.equal(getRole('mafia').visionSetting, 'visionMafia');
  assert.equal(visionRadiusTiles(getRole('citizen'), s), 4);
  assert.equal(visionRadiusTiles(getRole('mafia'), s), 11);
  assert.equal(visionRadiusTiles({ visionSetting: 'visionCrew' }, s), 4); // 새 직업도 속성만으로 동작
});

function playingGame(settings = { ...DEFAULT_SETTINGS, roleDetail: true }) {
  const clock = fakeClock(0);
  const game = new Game({
    players: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id, color: 'sky' })),
    settings, clock, rand: seededRand(11), log: quietLog(),
  });
  const snaps = new Map();
  game.on('snapshot', ({ playerId, msg }) => snaps.set(playerId, msg));
  game.start();
  clock.advance(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS);
  return { game, clock, snaps };
}

test('스냅샷: 반경 밖/벽 뒤 플레이어는 빠지고, 시야 안은 포함', () => {
  const { game, clock, snaps } = playingGame({ ...DEFAULT_SETTINGS, roleDetail: true, visionCrew: 8, visionMafia: 8 });
  const [a, b, c, d, e, f] = game.playerList();
  const put = (p, tx, ty) => { p.x = (tx + 0.5) * TS; p.y = (ty + 0.5) * TS; };
  put(a, 59, 29); // 허브 오른쪽 위
  put(b, 57, 31); // 2~3타일 거리, 트여 있음
  put(c, 15, 50); // 멀리 연료 저장고 (반경 밖)
  put(d, 46, 40); // 허브-화물칸 복도 쪽 (판정만 확인)
  put(e, 25, 32); // 보안실 안 (반경 밖)
  put(f, 65, 25); // 통신 탑 통로 — 거리 7.2타일(반경 안)이지만 허브 벽에 막힘
  clock.advance(1000 / WORLD.TICK_HZ);
  const ids = snaps.get(a.id).others.map((o) => o.id);
  assert.ok(ids.includes(b.id), '가까운 b는 보여야 함');
  assert.ok(!ids.includes(c.id), '반경 밖 c는 안 보여야 함');
  assert.ok(!ids.includes(e.id), '벽 뒤·반경 밖 e는 안 보여야 함');
  assert.ok(!ids.includes(f.id), '벽 바로 뒤 f는 거리 안이어도 안 보여야 함');
});

test('마피아 시야가 더 크면 같은 거리의 대상을 마피아만 본다', () => {
  const { game, clock, snaps } = playingGame({ ...DEFAULT_SETTINGS, roleDetail: true, visionCrew: 3, visionMafia: 9 });
  const mafia = game.playList?.() ?? game.playerList().find((p) => p.roleId === 'mafia');
  const crew = game.playerList().find((p) => p.roleId === 'citizen');
  const target = game.playerList().find((p) => p !== mafia && p !== crew);
  for (const p of game.playerList()) { p.x = 52.5 * TS; p.y = 44.5 * TS; }
  mafia.x = 52.5 * TS; crew.x = 52.5 * TS; crew.y = 33.5 * TS; mafia.y = 33.5 * TS;
  target.x = 58.5 * TS; target.y = 33.5 * TS; // 6타일 거리, 허브 안에서 트여 있음
  clock.advance(1000 / WORLD.TICK_HZ);
  assert.ok(snaps.get(mafia.id).others.some((o) => o.id === target.id), '마피아(9타일)는 봄');
  assert.ok(!snaps.get(crew.id).others.some((o) => o.id === target.id), '시민(3타일)은 못 봄');
});

test('스냅샷 누수 검사: 직업·시야 밖 좌표가 JSON에 문자열로도 없다', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 6, { clock, rand: seededRand(5) });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS);
  const game = room.game;
  const ps = game.playerList();
  // 한 명을 멀리 화물칸 구석으로 (정수가 아닌 특이한 좌표로 → 문자열 검색이 확실하도록)
  const far = ps[5];
  far.x = 15.37 * TS; far.y = 50.61 * TS;
  clients.forEach((c) => c.clear());
  clock.advance(1000 / WORLD.TICK_HZ * 3);
  const farX = String(Math.round(far.x * 10) / 10), farY = String(Math.round(far.y * 10) / 10);
  for (const c of clients) {
    if (c.id === far.id) continue;
    const json = JSON.stringify(c.all('snap'));
    assert.ok(json.length > 0);
    assert.equal(json.includes(farX), false, '시야 밖 x좌표 누수');
    assert.equal(json.includes(farY), false, '시야 밖 y좌표 누수');
    for (const bad of ['"roleId"', '"role"', '"team"', '"mafia"', '"citizen"', 'mission']) {
      assert.equal(json.includes(bad), false, `스냅샷에 ${bad} 포함`);
    }
  }
});

test('PLAYING이 아니면 input 무시, 스냅샷 중단', () => {
  const { game, clock, snaps } = playingGame();
  game.callMeeting('report', game.playerList()[0].id);
  const p = game.playerList()[0];
  assert.equal(game.handleInput(p.id, { seq: 99, dx: 1, dy: 0 }), false);
  snaps.clear();
  clock.advance(1000);
  assert.equal(snaps.size, 0);
});
