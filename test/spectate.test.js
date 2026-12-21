// 11: 게임 중인 방 관전 — 플레이어가 아니라서 입력·채팅·투표가 없고, 직업 정보는 결과 화면 전까지 절대 오지 않는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lobby } from '../server/lobby.js';
import { parseMessage } from '../server/net.js';
import { PHASE, LIMITS } from '../shared/constants.js';
import { fakeClient, fakeClock, setupRoom } from './_helpers.js';

function started(n = 5, settings = {}) {
  const clock = fakeClock();
  const ctx = setupRoom(Lobby, n, { clock });
  if (Object.keys(settings).length) ctx.lobby.handle(ctx.host, { t: 'setSettings', settings });
  ctx.lobby.handle(ctx.host, { t: 'startGame' });
  return { ...ctx, clock };
}
function watcher(lobby, code) {
  const sp = fakeClient('spec');
  lobby.connect(sp);
  lobby.handle(sp, { t: 'spectate', code });
  return sp;
}
const noRoles = (players) => players.every((p) => p.role === null || p.role === undefined);

test('관전: 메시지 모양 · 대기실/체험 방은 거부 · 방 목록에 spectatable', () => {
  assert.deepEqual(parseMessage(JSON.stringify({ t: 'spectate', code: 'ABCD' })), { t: 'spectate', code: 'ABCD' });
  assert.equal(parseMessage(JSON.stringify({ t: 'spectate' })), null);
  const { lobby, room, host } = setupRoom(Lobby, 4);
  const sp = watcher(lobby, room.code);
  assert.equal(sp.last('error').code, 'SPECTATE_DENIED', '대기실은 관전 불가(그냥 들어오면 된다)');
  assert.equal(lobby.listOpenRooms()[0].spectatable, false);
  lobby.handle(host, { t: 'startGame' });
  assert.equal(lobby.listOpenRooms()[0].spectatable, true);
  const pc = fakeClient('pr'); lobby.connect(pc);
  const pr = lobby.handle(pc, { t: 'createPractice', name: '체험' });
  const sp2 = watcher(lobby, pr.code);
  assert.equal(sp2.last('error').code, 'ROOM_NOT_FOUND', '체험 방은 없는 방처럼');
});

test('관전: 방장이 관전을 끄면 거부 · 인원 상한', () => {
  const { lobby, room } = started(4, { allowSpectate: false });
  assert.equal(watcher(lobby, room.code).last('error').code, 'SPECTATE_DENIED');
  assert.equal(lobby.listOpenRooms()[0].spectatable, false);
  const b = started(4);
  for (let i = 0; i < LIMITS.MAX_SPECTATORS; i++) assert.ok(watcher(b.lobby, b.room.code).last('spectateStart'));
  assert.equal(watcher(b.lobby, b.room.code).last('error').code, 'SPECTATE_DENIED');
  assert.equal(b.lobby.listOpenRooms().find((r) => r.code === b.room.code).spectatable, false);
});

test('관전: 직업 없는 유령 시점(전원·모든 시체) · 입력·채팅·능력·투표 불가 · 플레이어 수에 안 들어감', () => {
  const { lobby, room, clock, clients } = started(5);
  const sp = watcher(lobby, room.code);
  const st = sp.last('spectateStart');
  assert.equal(st.room.spectator, true);
  assert.equal(st.room.you, null);
  assert.ok(noRoles(st.room.players));
  assert.equal(room.players.size, 5);
  clock.advance(20000);
  assert.equal(room.phase, PHASE.PLAYING);
  const snap = sp.last('snap');
  assert.equal(snap.others.length, 5, '시야 제한 없이 전원');
  assert.equal(snap.self.alive, false);
  assert.deepEqual(snap.self.cooldowns, {});
  assert.equal(snap.self.emergencyLeft, undefined);
  assert.ok(!JSON.stringify(snap).includes('roleId'));
  sp.clear();
  lobby.handle(sp, { t: 'input', seq: 0, dx: 1, dy: 0 }); // 방이 없으니 아무 일도 없다(조용히 무시)
  assert.equal(sp.msgs.length, 0);
  sp.clear();
  lobby.handle(sp, { t: 'chat', text: 'hi' });
  assert.equal(sp.last('error')?.code, 'NOT_IN_ROOM', '채팅 불가');
  for (const msg of [{ t: 'useAbility', id: 'kill' }, { t: 'emergency' }, { t: 'vote', target: 'skip' }]) {
    sp.clear();
    lobby.handle(sp, msg);
    assert.ok(sp.msgs.every((m) => m.t === 'error' && m.code === 'NOT_IN_ROOM'), msg.t); // 거부되거나 조용히 무시
  }
  assert.equal(room.phase, PHASE.PLAYING, '긴급 버튼·투표가 먹히지 않았다');
  // 플레이어 쪽 roomState에 관전자 흔적이 없다
  assert.equal(clients[0].last('roomState').players.length, 5);
});

test('관전: 회의 카드에 직업 없음 · 산 사람 말만 · 유령 채팅은 안 옴', () => {
  const { lobby, room, clock, clients, host } = started(5, { ghostSeesRoles: true });
  clock.advance(20000);
  const game = room.game;
  const dead = game.getPlayer(clients[4].id);
  dead.alive = false; // 유령(채팅 채널만 보면 된다)
  const sp = watcher(lobby, room.code);
  lobby.handle(host, { t: 'debug', action: 'reportBody' });
  assert.equal(room.phase, PHASE.MEETING_DISCUSS);
  const ms = sp.last('meetingStart');
  assert.equal(ms.canVote, false);
  assert.ok(ms.players.every((p) => p.role === undefined), '유령 직업 공개 설정이어도 관전자에겐 없음');
  lobby.handle(clients[1], { t: 'chat', text: '산 사람' });
  assert.equal(sp.last('chatMsg').messages[0].text, '산 사람');
  sp.clear();
  lobby.handle(clients[4], { t: 'chat', text: '유령' });
  assert.equal(sp.all('chatMsg').length, 0);
});

test('관전: 결과 화면에서 전원 공개 → 대기실로 돌아가면 관전 끝 · 나가기 · 연결 끊김', () => {
  const { lobby, room, clock, host } = started(5);
  clock.advance(20000);
  const sp = watcher(lobby, room.code);
  const sp2 = watcher(lobby, room.code);
  lobby.handle(host, { t: 'debug', action: 'winMafia' });
  assert.equal(room.phase, PHASE.GAME_OVER);
  assert.ok(sp.last('gameOver').players.every((p) => p.role?.name));
  lobby.handle(sp2, { t: 'leaveRoom' });
  assert.ok(sp2.last('leftRoom'));
  assert.equal(room.spectators.size, 1);
  sp2.clear();
  lobby.handle(host, { t: 'backToLobby' });
  assert.equal(room.phase, PHASE.LOBBY);
  assert.equal(sp.last('spectateEnd').reason, 'lobby');
  assert.equal(sp2.all('spectateEnd').length, 0);
  assert.equal(room.spectators.size, 0);
  // 관전자는 대기실 방에 바로 들어갈 수 있다
  lobby.handle(sp, { t: 'joinRoom', name: '구경꾼', code: room.code });
  assert.equal(room.players.size, 6);

  const b = started(4);
  const sp3 = watcher(b.lobby, b.room.code);
  b.lobby.disconnect(sp3);
  assert.equal(b.room.spectators.size, 0);
  assert.equal(b.room.game.spectating, false);
});

test('관전: 관전자는 시점만 빌린다 — 영매사 유령 수에 안 들어가고, 유령 화면에도 안 보인다', () => {
  const { lobby, room, clock, clients } = started(5);
  clock.advance(20000);
  const game = room.game;
  const sp = watcher(lobby, room.code);
  watcher(lobby, room.code);
  assert.equal(game.players.size, 5, '관전자는 게임 플레이어가 아니다');
  const med = game.getPlayer(clients[0].id);
  med.roleId = 'medium';
  med.cooldowns = {};
  const ghost = game.getPlayer(clients[1].id);
  ghost.alive = false;
  clients[0].clear();
  assert.equal(game.useAbility(med.id, { id: 'seance' }).ok, true);
  assert.equal(clients[0].last('abilityResult').ghosts, 1, '진짜 유령 1명만');
  clients[1].clear();
  clock.advance(100);
  const gs = clients[1].last('snap');
  assert.equal(gs.others.length, 4, '유령 시점: 나 빼고 플레이어 4명만(관전자 없음)');
  assert.ok(gs.others.every((o) => !String(o.id).includes('spectator')));
  assert.ok(sp.last('snap').others.every((o) => !String(o.id).includes('spectator')));
});
