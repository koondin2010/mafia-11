// 체험 모드: 대기실 없이 바로 시작 · 봇 · 승패 없음 · 직업 바꾸기 · 봇 되살리기 · 숨은 방
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, PHASE, WORLD, S2C } from '../shared/constants.js';
import { Lobby } from '../server/lobby.js';
import { DISTRIBUTION_TABLE } from '../server/roles/distribution.js';
import { listRoles, getRole } from '../server/roles/index.js';
import { fakeClock, fakeClient, quietLog, seededRand } from './_helpers.js';

const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS;

function practice() {
  const clock = fakeClock();
  const lobby = new Lobby({ dev: true, clock, rand: seededRand(5), log: quietLog() });
  const c = fakeClient('me');
  lobby.connect(c);
  lobby.handle(c, { t: 'createPractice', name: '연습생' });
  const room = lobby.roomOf(c);
  return { clock, lobby, c, room, game: room.game };
}

const bots = (game) => game.playerList().filter((p) => p.bot);

test('체험: 대기실 화면 없이 바로 직업 공개 → PLAYING, 모두 시민(구성표 filler)', () => {
  const { clock, c, room, game } = practice();
  assert.equal(room.practice, true);
  assert.equal(game.phase, PHASE.ROLE_REVEAL);
  assert.ok(!c.all(S2C.ROOM_STATE).some((m) => m.phase === PHASE.LOBBY), '대기실 roomState를 보내지 않는다');
  assert.equal(c.last(S2C.ROLE_REVEAL).role.id, DISTRIBUTION_TABLE.citizen.filler);
  assert.ok(bots(game).length >= 4, '봇이 여러 명');
  for (const p of game.playerList()) assert.equal(p.roleId, DISTRIBUTION_TABLE.citizen.filler);
  clock.advance(START + 10);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(c.last(S2C.ROOM_STATE).practice, true);
});

test('체험: 봇은 스폰 원의 내 반대편 1명 + 서로 다른 방, 움직이지 않고 미션 없음', () => {
  const { clock, game, c } = practice();
  clock.advance(START + 10);
  const me = game.getPlayer(c.id);
  const [opp, ...rest] = bots(game);
  const e = game.map.emergency;
  const ang = (p) => Math.atan2(p.y / WORLD.TILE - e.y, p.x / WORLD.TILE - e.x);
  const diff = Math.abs(((ang(me) - ang(opp) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  assert.ok(Math.PI - diff < 0.3, '반대편');
  const rooms = rest.map((b) => b.roomId);
  assert.ok(rooms.every(Boolean) && new Set(rooms).size === rooms.length, '방마다 한 명');
  for (const b of bots(game)) { assert.equal(b.connected, false); assert.equal(b.missions.length, 0); }
  assert.ok(me.missions.length > 0);
  const before = bots(game).map((b) => [b.x, b.y]);
  clock.advance(3000);
  assert.deepEqual(bots(game).map((b) => [b.x, b.y]), before);
});

test('체험: 방 목록에 없고 코드로도 못 들어온다', () => {
  const { lobby, room } = practice();
  assert.equal(lobby.listOpenRooms().length, 0);
  const other = fakeClient('x');
  lobby.connect(other);
  lobby.handle(other, { t: 'joinRoom', name: '침입', code: room.code });
  assert.equal(other.last(S2C.ERROR).code, 'ROOM_NOT_FOUND');
});

test('체험: 마피아로 바꿔 봇을 다 죽여도 게임이 끝나지 않고, 리셋하면 봇만 되살아난다', () => {
  const { clock, game, c, lobby } = practice();
  clock.advance(START + 10);
  const mafiaId = listRoles().find((r) => r.team === 'mafia' && r.abilities.some((a) => a.id === 'kill') && !r.abilities.some((a) => a.locked || a.uses)).id;
  lobby.handle(c, { t: 'practiceRole', roleId: mafiaId });
  const reveal = c.last(S2C.ROLE_REVEAL);
  assert.equal(reveal.replay, 'role');
  assert.equal(reveal.role.id, mafiaId);
  const me = game.getPlayer(c.id);
  assert.equal(me.roleId, mafiaId);
  for (const b of bots(game)) {
    me.x = b.x + 10; me.y = b.y;
    me.cooldowns.kill = 0;
    assert.equal(game.useAbility(c.id, { id: 'kill', targetId: b.id }).ok, true);
  }
  assert.ok(bots(game).every((b) => !b.alive));
  assert.equal(game.phase, PHASE.PLAYING, '승패 판정 없음');
  lobby.handle(c, { t: 'practiceReset' });
  assert.equal(c.last(S2C.ROLE_REVEAL).replay, 'reset');
  assert.ok(bots(game).every((b) => b.alive && !b.ghost));
  assert.equal(game.bodies.length, 0);
  assert.equal(me.roleId, mafiaId, '나는 그대로');
  const at = [me.x, me.y];
  lobby.handle(c, { t: 'practiceReset' });
  assert.deepEqual([me.x, me.y], at, '리셋해도 내 자리는 그대로');
});

test('체험: 산소 시간 초과도 게임을 끝내지 않는다 · 신고하면 회의가 열리고 봇은 기권', () => {
  const { clock, game, c, lobby } = practice();
  clock.advance(START + 10);
  const mafiaId = listRoles().find((r) => r.team === 'mafia' && r.canSabotage !== false).id;
  lobby.handle(c, { t: 'practiceRole', roleId: mafiaId });
  game.sabotage.readyAt = 0;
  assert.equal(game.requestSabotage(c.id, { kind: 'oxygen' }).ok, true);
  clock.advance(game.settings.sabotageTime * 1000 + 500);
  assert.equal(game.phase, PHASE.PLAYING);
  // 시민으로 돌아와 봇 시체 신고 → 회의 → 내 투표 한 번이면 결과
  lobby.handle(c, { t: 'practiceRole', roleId: DISTRIBUTION_TABLE.citizen.filler });
  const b = bots(game)[0];
  game.kill(game.getPlayer(c.id), b, getRole(mafiaId).abilities.find((a) => a.id === 'kill'));
  const me = game.getPlayer(c.id);
  me.x = game.bodies[0].x + 5; me.y = game.bodies[0].y;
  assert.equal(game.report(c.id).ok, true);
  clock.advance(game.settings.discussTime * 1000 + 10);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  lobby.handle(c, { t: 'vote', target: 'skip' });
  clock.advance(2500);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  clock.advance(TIMING.MEETING_RESULT_MS + 10);
  assert.equal(game.phase, PHASE.PLAYING);
});

test('체험: 죽은 상태에서 직업을 바꾸면 되살아나 스폰 자리로', () => {
  const { clock, game, c, lobby } = practice();
  clock.advance(START + 10);
  const me = game.getPlayer(c.id);
  me.alive = false; me.ghost = true; me.x = 0; me.y = 0;
  lobby.handle(c, { t: 'practiceRole', roleId: DISTRIBUTION_TABLE.citizen.filler });
  assert.equal(me.alive, true);
  assert.ok(me.x > 0 && me.y > 0);
});

test('체험: 없는 직업·PLAYING 아님·일반 방에서는 거부', () => {
  const { game, c, lobby } = practice();
  lobby.handle(c, { t: 'practiceReset' }); // 아직 ROLE_REVEAL
  assert.equal(c.last(S2C.ERROR).code, 'WRONG_PHASE');
  assert.equal(game.phase, PHASE.ROLE_REVEAL);
  const n = c.all(S2C.ERROR).length;
  lobby.handle(c, { t: 'practiceRole', roleId: 'nope' });
  assert.equal(c.all(S2C.ERROR).length, n + 1);
  const other = fakeClient('h');
  lobby.connect(other);
  lobby.handle(other, { t: 'createRoom', name: '방장' });
  lobby.handle(other, { t: 'practiceReset' });
  assert.equal(other.last(S2C.ERROR).code, 'WRONG_PHASE');
});

test('체험: 나가거나 대기실로 돌아가기 = 방 정리, 끊기면 유예 뒤 정리', () => {
  const a = practice();
  a.clock.advance(START + 10);
  a.lobby.handle(a.c, { t: 'backToLobby' });
  assert.equal(a.lobby.rooms.size, 0);
  assert.ok(a.c.last(S2C.LEFT_ROOM));
  const b = practice();
  b.clock.advance(START + 10);
  b.lobby.disconnect(b.c);
  b.clock.advance(TIMING.GRACE_GAME_MS + 10);
  assert.equal(b.lobby.rooms.size, 0);
});
