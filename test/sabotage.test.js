// 사보타주: 위기(전력·산소) 시작·쿨타임·수리·시간 초과 승리·회의 취소 · 문 닫기(충돌·시야·밀어내기·재개방)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C, SABOTAGE } from '../shared/constants.js';
import { hasLineOfSight, isSolidTile } from '../shared/physics.js';
import { Game } from '../server/game.js';
import { getMissionType } from '../server/missions/index.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS;

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, ...settings }, clock, rand: seededRand(9), log: quietLog(),
  });
  const inbox = new Map();
  let over = null;
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  game.on('phase', (d) => { if (d.phase === PHASE.GAME_OVER || d.to === PHASE.GAME_OVER) over = d; });
  game.start();
  const list = game.playerList();
  const want = roles ?? ['mafia', ...Array(n - 1).fill('citizen')];
  list.forEach((p, i) => { p.roleId = want[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, pred) => [...(inbox.get(id) ?? [])].reverse().find(pred);
  return { game, clock, list, last, over: () => over };
}

const fixPoint = (game, kind) => game.map.objects.find((o) => o.type === 'fix' && o.kind === kind);

function solveFix(game, clock, p, kind, last) {
  const f = fixPoint(game, kind);
  p.x = f.x * TS; p.y = f.y * TS;
  const r = game.startMission(p.id, { missionId: `sabotage:${kind}` });
  assert.equal(r.ok, true, r.reason);
  const pz = last(p.id, (m) => m.t === S2C.MISSION_PUZZLE);
  assert.equal(pz.title, SABOTAGE.CRISES[kind].fixName);
  const def = SABOTAGE.CRISES[kind];
  clock.advance(getMissionType(def.type).minMs(def.params) + 1);
  return game.submitMission(p.id, { answer: pz.type === 'hold' ? { held: true } : { code: pz.puzzle.code } });
}

test('위기: 초기 대기 · 마피아만 · 한 번에 하나 · 긴급 버튼 불가 · 수리하면 끝 + 공용 쿨타임', () => {
  const { game, clock, list: [m, c, c2], last } = playing({ settings: { emergencyInitialCooldown: 0 } });
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'cooldown');
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(c.id, { kind: 'power' }).reason, 'role');
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).ok, true);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).reason, 'active');
  const snap = game.buildSnapshot(c);
  assert.equal(snap.sabotage.kind, 'power');
  assert.equal(snap.sabotageReadyMs, undefined, '시민 스냅샷엔 쿨타임 정보 없음');
  assert.ok(game.buildSnapshot(m).sabotageReadyMs !== undefined);
  const e = game.map.emergency;
  c2.x = (e.x - 2.5) * TS; c2.y = e.y * TS;
  assert.equal(game.emergencyButton(c2.id).ok, false);
  assert.equal(solveFix(game, clock, c, 'power', last).ok, true);
  assert.equal(game.sabotage.crisis, null);
  assert.equal(game.buildSnapshot(c).sabotage, undefined);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).reason, 'cooldown');
  clock.advance(game.settings.sabotageCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, true);
  assert.equal(solveFix(game, clock, c, 'oxygen', last).ok, true);
});

test('위기: 수리 지점 밖·유령·다른 위기는 시작 불가 / 시간이 다 되면 마피아 승리', () => {
  const { game, clock, list: [m, c], over } = playing();
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.startMission(c.id, { missionId: 'sabotage:power' }).reason, 'done', '위기 없음');
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, true);
  assert.equal(game.startMission(c.id, { missionId: 'sabotage:power' }).reason, 'done', '다른 위기');
  c.x = 5 * TS; c.y = 5 * TS;
  assert.equal(game.startMission(c.id, { missionId: 'sabotage:oxygen' }).reason, 'range');
  clock.advance(game.settings.sabotageTime * 1000 + 100);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(over().data.winner, 'mafia');
  assert.equal(over().data.reason, 'sabotage');
});

test('위기: 회의가 열리면 취소, 끝나면 공용 쿨타임 다시', () => {
  const { game, clock, list: [m, c] } = playing();
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).ok, true);
  // 시체 신고는 위기 중에도 된다
  clock.advance(game.settings.killInitialCooldown * 1000);
  m.x = 44.5 * TS; m.y = 28.5 * TS; c.x = 45.5 * TS; c.y = 28.5 * TS;
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  const r = game.playerList()[2];
  r.x = game.bodies[0].x + TS; r.y = game.bodies[0].y;
  assert.equal(game.report(r.id).ok, true);
  assert.equal(game.sabotage.crisis, null);
  clock.advance((game.settings.discussTime + game.settings.voteTime) * 1000 + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'cooldown');
});

test('문: 닫히면 이동·시야 차단 · 걸친 사람은 밀려남 · 시간이 지나면 열림 · 방마다 쿨타임', () => {
  const { game, clock, list: [m, c, c2] } = playing();
  const door = game.map.doors.find((d) => d.roomId === 'cargo');
  const [tx, ty] = door.tiles[1];
  c.x = (tx + 0.5) * TS; c.y = (ty + 0.5) * TS; // 문 위에 서 있다
  assert.equal(isSolidTile(game.grid, tx, ty), false);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'nope' }).reason, 'badRoom');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'cargo' }).ok, true, '문은 초기 대기 없음');
  assert.equal(isSolidTile(game.grid, tx, ty), true);
  const ctx = Math.floor(c.x / TS), cty = Math.floor(c.y / TS);
  assert.ok(!door.tiles.some(([x, y]) => x === ctx && y === cty), '문 타일 밖으로 밀려남');
  // 문 양쪽은 서로 안 보인다
  const [ax, ay] = [door.x, door.y - 2], [bx, by] = [door.x, door.y + 2];
  assert.equal(hasLineOfSight(game.grid, ax * TS, ay * TS, bx * TS, by * TS), false);
  assert.deepEqual(game.buildSnapshot(c2).doorsClosed.filter((id) => id.startsWith('door:cargo')).length, game.map.doors.filter((d) => d.roomId === 'cargo').length);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'cargo' }).reason, 'active');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'medbay' }).ok, true, '다른 방은 따로');
  clock.advance(SABOTAGE.DOOR_CLOSE_MS - SABOTAGE.ACTION_GAP_MS * 2);
  assert.equal(isSolidTile(game.grid, tx, ty), false);
  assert.ok(!(game.buildSnapshot(c2).doorsClosed ?? []).some((id) => id.startsWith('door:cargo')));
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'cargo' }).reason, 'cooldown');
  clock.advance(SABOTAGE.DOOR_COOLDOWN_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', roomId: 'cargo' }).ok, true);
});
