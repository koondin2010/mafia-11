// 6단계: 재접속(세션 토큰 · 유예 · fullState) · 이중 접속 인수 · 강퇴/잠금 · 연결 관리
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, PHASE, MEETING_CAUSE, LIMITS, reconnectDelayMs } from '../shared/constants.js';
import { Lobby } from '../server/lobby.js';
import { sweepDead } from '../server/net.js';
import { fakeClock, fakeClient, quietLog, seededRand, setupRoom } from './_helpers.js';

const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;

/** 끊고 새 연결로 resume — 새 fakeClient(새 연결 id)를 돌려준다 */
function reconnect(lobby, oldClient) {
  const token = oldClient.last('session').token;
  lobby.disconnect(oldClient);
  const c = fakeClient('re');
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token });
  return c;
}

function startedRoom(n = 5, seed = 3) {
  const clock = fakeClock();
  const env = setupRoom(Lobby, n, { clock, rand: seededRand(seed) });
  env.lobby.handle(env.host, { t: 'setSettings', settings: { roleDetail: true } });
  env.lobby.handle(env.host, { t: 'startGame' });
  return env;
}

/* ───── 토큰 ───── */

test('방에 들어가면 128bit 재접속 토큰을 본인에게만 발급', () => {
  const { clients } = setupRoom(Lobby, 4);
  const tokens = clients.map((c) => c.last('session')?.token);
  for (const t of tokens) assert.match(t, /^[0-9a-f]{32}$/);
  assert.equal(new Set(tokens).size, 4);
  // 다른 사람의 roomState에 토큰이 들어가지 않는다
  const rs = JSON.stringify(clients[1].last('roomState'));
  for (const t of tokens) assert.equal(rs.includes(t), false);
});

test('welcome에 서버 버전이 들어간다 (클라 "새 버전" 알림용)', () => {
  const lobby = new Lobby({ log: quietLog(), version: '1.2.3+abc' });
  const c = fakeClient();
  lobby.connect(c);
  assert.equal(c.last('welcome').serverVersion, '1.2.3+abc');
});

/* ───── 대기실 ───── */

test('대기실: 끊기면 "연결 끊김" 표시로 남고, 유예 안에 돌아오면 같은 자리로', () => {
  const { lobby, clients, room, clock } = setupRoom(Lobby, 4);
  const b = clients[1];
  const id = b.id;
  lobby.disconnect(b);
  assert.equal(room.players.has(id), true);
  assert.equal(clients[0].last('roomState').players.find((p) => p.id === id).offline, true);
  clock.advance(TIMING.GRACE_LOBBY_MS - 1000);
  const c = fakeClient('re');
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token: b.last('session').token });
  const st = c.last('resumed');
  assert.ok(st);
  assert.equal(c.id, id, '같은 플레이어 id로 이어진다');
  assert.equal(st.room.phase, PHASE.LOBBY);
  assert.equal(st.room.you, id);
  assert.equal(room.players.get(id).offline, false);
  assert.equal(clients[0].last('roomState').players.find((p) => p.id === id).offline, undefined);
  // 유예 타이머가 지워져 나중에 쫓겨나지 않는다
  clock.advance(TIMING.GRACE_LOBBY_MS * 2);
  assert.equal(room.players.has(id), true);
});

test('대기실: 유예(60초) 초과면 자리 제거 + 방장이었으면 다음 사람에게 위임', () => {
  const { lobby, clients, room, clock, host } = setupRoom(Lobby, 4);
  lobby.disconnect(host);
  clock.advance(TIMING.GRACE_LOBBY_MS + 10);
  assert.equal(room.players.has(host.id), false);
  assert.equal(room.hostId, clients[1].id);
  assert.match(clients[1].last('chatMsg').messages.at(-1).text, /연결이 끊겨 나가 .*방장이 되었습니다/);
  // 만료된 토큰 재사용 → expired
  const c = fakeClient();
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token: host.last('session').token });
  assert.equal(c.last('resumeFailed').reason, 'expired');
});

test('모든 사람이 끊기고 유예가 지나면 방 정리 + 타이머 누수 없음', () => {
  const { lobby, clients, room, clock } = startedRoom(4);
  clock.advance(START);
  const game = room.game;
  clients.forEach((c) => lobby.disconnect(c));
  assert.equal(lobby.rooms.size, 1, '유예 중엔 남아 있다');
  clock.advance(TIMING.GRACE_GAME_MS + 10);
  assert.equal(lobby.rooms.size, 0);
  assert.equal(game.disposed, true);
  assert.equal(clock.pending(), 0, '틱·페이즈·유예 타이머 전부 정리');
  const c = fakeClient();
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token: clients[0].last('session').token });
  assert.ok(['roomGone', 'expired'].includes(c.last('resumeFailed').reason));
});

/* ───── 페이즈별 복구 ───── */

test('ROLE_REVEAL 중 재접속: 내 직업 + 동료(getVisibleRoleInfo 경유)로 복구', () => {
  const { lobby, clients, room } = startedRoom(6, 5);
  const mafia = room.game.playerList().filter((p) => p.roleId === 'mafia');
  const mc = clients.find((c) => c.id === mafia[0].id);
  const c = reconnect(lobby, mc);
  const st = c.last('resumed');
  assert.equal(st.phase.phase, PHASE.ROLE_REVEAL);
  assert.equal(st.role.role.id, 'mafia');
  if (mafia.length > 1) assert.ok(st.role.teammates.some((t) => t.id === mafia[1].id));
});

test('PLAYING 중 재접속: 직업·쿨타임·미션 목록·스냅샷·긴급 쿨타임까지 복구, 위치 유지', () => {
  const { lobby, clients, room, clock } = startedRoom(5, 7);
  clock.advance(START + 2000);
  const game = room.game;
  const citizen = game.playerList().find((p) => p.roleId === 'citizen');
  const cc = clients.find((c) => c.id === citizen.id);
  const before = { x: citizen.x, y: citizen.y };
  const c = reconnect(lobby, cc);
  const st = c.last('resumed');
  assert.equal(st.phase.phase, PHASE.PLAYING);
  assert.equal(st.role.role.id, 'citizen');
  assert.equal(st.missions.length, game.settings.missionsPerPlayer);
  assert.ok(st.snapshot && st.snapshot.self);
  assert.equal(st.snapshot.self.x, Math.round(before.x * 10) / 10);
  assert.ok(st.phase.emergencyReadyAt > 0);
  assert.ok(typeof st.phase.endsAt === 'object' || st.phase.endsAt === null);
  // 다시 입력이 먹는다 (seq를 처음부터 센다)
  lobby.handle(c, { t: 'input', seq: 1, dx: 1, dy: 0 });
  clock.advance(200);
  assert.notEqual(citizen.x, before.x);
});

test('PLAYING 중 끊긴 사람: 다른 사람 눈엔 평소처럼 보이고(끊김 표시 없음) 그 자리에 정지, 미션 세션 취소', () => {
  const { lobby, clients, room, clock } = startedRoom(5, 7);
  clock.advance(START + 500);
  const game = room.game;
  const [a, b] = game.playerList().filter((p) => p.roleId !== 'mafia');
  b.x = a.x + 40; b.y = a.y;
  b.missionSession = { missionId: 'x', stepIndex: 0, startedAt: game.now() };
  lobby.disconnect(clients.find((c) => c.id === b.id));
  assert.equal(b.missionSession, null);
  const snap = game.buildSnapshot(a);
  const seen = snap.others.find((o) => o.id === b.id);
  assert.ok(seen, '끊긴 사람도 보인다');
  assert.equal(JSON.stringify(seen).includes('offline'), false);
  assert.equal(JSON.stringify(seen).includes('connected'), false);
  const x0 = b.x;
  clock.advance(1000);
  assert.equal(b.x, x0, '입력 0 → 정지');
});

test('끊긴 상태에서 킬 당하면 복귀 시 유령으로 (사망 연출 없이 상태만)', () => {
  const { lobby, clients, room, clock } = startedRoom(5, 7);
  clock.advance(START + 1);
  const game = room.game;
  const killer = game.playerList().find((p) => p.roleId === 'mafia');
  const victim = game.playerList().find((p) => p.roleId === 'citizen');
  const vc = clients.find((c) => c.id === victim.id);
  const token = vc.last('session').token;
  lobby.disconnect(vc);
  victim.x = killer.x + 20; victim.y = killer.y;
  killer.cooldowns.kill = 0;
  const r = game.useAbility(killer.id, { id: 'kill', targetId: victim.id });
  assert.equal(r.ok, true, r.reason);
  const c = fakeClient('re');
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token });
  const st = c.last('resumed');
  assert.equal(st.alive, false);
  assert.equal(st.snapshot?.self.alive ?? false, false);
});

test('유예(45초) 초과: 퇴장 처리 → 미완료 미션 total 감소 + checkGameEnd (마피아 전원 끊김 → 시민 승)', () => {
  const { lobby, clients, room, clock } = startedRoom(5, 2);
  clock.advance(START);
  const game = room.game;
  const total0 = game.missionStats.total;
  const cit = game.playerList().find((p) => p.roleId === 'citizen');
  lobby.disconnect(clients.find((c) => c.id === cit.id));
  clock.advance(TIMING.GRACE_GAME_MS - 100);
  assert.equal(game.players.has(cit.id), true);
  clock.advance(200);
  assert.equal(game.players.has(cit.id), false);
  assert.ok(game.missionStats.total < total0);
  for (const m of game.playerList().filter((p) => p.roleId === 'mafia')) lobby.disconnect(clients.find((c) => c.id === m.id));
  clock.advance(TIMING.GRACE_GAME_MS + 100);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'citizen');
});

test('회의 중 끊김: 기권 취급으로 회의가 안 멈추고, 돌아와서 아직 VOTE면 투표 가능', () => {
  const { lobby, clients, room, clock } = startedRoom(6, 4);
  clock.advance(START);
  const game = room.game;
  const alive = game.playerList();
  game.callMeeting(MEETING_CAUSE.REPORT, alive[0].id);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  game.timer.fireNow();
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  const late = alive[5];
  const lc = clients.find((c) => c.id === late.id);
  const token = lc.last('session').token;
  lobby.disconnect(lc);
  // 나머지 중 일부만 투표 → 아직 VOTE
  game.vote(alive[0].id, 'skip');
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  const c = fakeClient('re');
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token });
  const st = c.last('resumed');
  assert.equal(st.meeting.start.t, 'meetingStart');
  assert.deepEqual(st.meeting.votedIds, [alive[0].id]);
  assert.equal(st.meeting.myVote, null);
  assert.equal(lobby.handle(c, { t: 'vote', target: 'skip' }), true, '늦은 투표 가능');
  // 다시 끊기고 나머지가 다 투표하면 끊긴 사람 없이 조기 종료
  lobby.disconnect(c);
  for (const p of alive.slice(1, 5)) game.vote(p.id, 'skip');
  clock.advance(TIMING.VOTE_EARLY_END_MS + 10);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
});

test('회의 결과·GAME_OVER 중 재접속: 결과 데이터 포함', () => {
  const { lobby, clients, room, clock } = startedRoom(5, 4);
  clock.advance(START);
  const game = room.game;
  game.callMeeting(MEETING_CAUSE.REPORT, game.playerList()[0].id);
  game.timer.fireNow(); // → VOTE
  game.timer.fireNow(); // → RESULT
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  let c = reconnect(lobby, clients[1]);
  assert.ok(c.last('resumed').meeting.result);
  game.endGame('mafia', 'debug');
  const c2 = reconnect(lobby, clients[2]);
  const st = c2.last('resumed');
  assert.equal(st.phase.phase, PHASE.GAME_OVER);
  assert.equal(st.gameOver.winner, 'mafia');
  assert.equal(st.gameOver.players.length, 5, 'GAME_OVER는 전원 공개');
  c = null;
});

test('fullState에 다른 사람의 직업이 새지 않는다 (시민 시점)', () => {
  const { lobby, clients, room, clock } = startedRoom(6, 9);
  clock.advance(START);
  const game = room.game;
  const cit = game.playerList().find((p) => p.roleId === 'citizen');
  const c = reconnect(lobby, clients.find((x) => x.id === cit.id));
  const st = c.last('resumed');
  assert.equal(st.role.teammates.length, 0);
  for (const p of st.room.players) if (p.id !== cit.id) assert.equal(p.role, null);
  const others = JSON.stringify({ room: st.room.players.filter((p) => p.id !== cit.id), snapshot: st.snapshot });
  for (const roleWord of ['mafia', 'gunner', 'plague', 'psycho', '마피아']) assert.equal(others.includes(roleWord), false, roleWord);
});

/* ───── 토큰 오류 · 이중 접속 ───── */

test('잘못된 토큰 · 형식이 이상한 토큰 → resumeFailed expired, 상태 오염 없음', () => {
  const { lobby, room } = setupRoom(Lobby, 4);
  const n = room.players.size;
  const c = fakeClient();
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token: 'deadbeef'.repeat(4) });
  assert.equal(c.last('resumeFailed').reason, 'expired');
  lobby.handle(c, { t: 'resume', token: '' });
  assert.equal(c.all('resumeFailed').length, 2);
  assert.equal(room.players.size, n);
  assert.equal(lobby.roomOf(c), null);
});

test('같은 토큰으로 두 번째 연결: 새 연결이 인수, 이전 연결엔 replaced + 닫기, 이후 옛 연결 메시지는 무시', () => {
  const { lobby, clients, room } = setupRoom(Lobby, 4);
  const a = clients[1];
  let closed = false;
  a.close = () => { closed = true; };
  const c = fakeClient('tab2');
  lobby.connect(c);
  lobby.handle(c, { t: 'resume', token: a.last('session').token });
  assert.ok(a.last('replaced'));
  assert.equal(closed, true);
  assert.ok(c.last('resumed'));
  assert.equal(room.players.get(a.id).client, c);
  // 옛 연결이 보내는 건 무시, 옛 연결 close도 새 연결에 영향 없음
  assert.equal(lobby.handle(a, { t: 'setReady', ready: false }), false);
  lobby.disconnect(a);
  assert.equal(room.players.get(a.id).offline, false);
});

/* ───── 강퇴 · 잠금 · 게임 중 입장 ───── */

test('강퇴: 방장만, 대상에게 안내 + 같은 기기는 재입장 불가, 토큰은 kicked', () => {
  const lobby = new Lobby({ log: quietLog() });
  const host = fakeClient('h'); lobby.connect(host);
  lobby.handle(host, { t: 'createRoom', name: '방장', token: 'dev-h' });
  const code = lobby.roomOf(host).code;
  const b = fakeClient('b'); lobby.connect(b);
  lobby.handle(b, { t: 'joinRoom', name: '브라보', code, token: 'dev-b' });
  const c = fakeClient('c'); lobby.connect(c);
  lobby.handle(c, { t: 'joinRoom', name: '찰리', code, token: 'dev-c' });
  assert.equal(lobby.handle(c, { t: 'kick', playerId: b.id }), false, '방장이 아니면 거부');
  assert.equal(c.last('error').code, 'NOT_HOST');
  assert.equal(lobby.handle(host, { t: 'kick', playerId: b.id }), true);
  assert.ok(b.last('kicked'));
  assert.equal(lobby.roomOf(b), null);
  lobby.handle(b, { t: 'joinRoom', name: '브라보', code, token: 'dev-b' });
  assert.equal(b.last('error').code, 'KICKED_BEFORE');
  const r = fakeClient(); lobby.connect(r);
  lobby.handle(r, { t: 'resume', token: b.all('session')[0].token });
  assert.equal(r.last('resumeFailed').reason, 'kicked');
  assert.equal(lobby.handle(host, { t: 'kick', playerId: host.id }), false, '자기 자신은 강퇴 불가');
});

test('방 잠금: 켜면 신규 입장 불가 · 목록에서 입장 불가 표시, 끄면 다시 가능', () => {
  const { lobby, host, room } = setupRoom(Lobby, 4);
  lobby.handle(host, { t: 'setLock', locked: true });
  assert.equal(room.locked, true);
  assert.equal(host.last('roomState').locked, true);
  const d = fakeClient(); lobby.connect(d);
  lobby.handle(d, { t: 'joinRoom', name: '델타', code: room.code });
  assert.equal(d.last('error').code, 'ROOM_LOCKED');
  assert.equal(lobby.listOpenRooms()[0].joinable, false);
  lobby.handle(host, { t: 'setLock', locked: false });
  lobby.handle(d, { t: 'joinRoom', name: '델타', code: room.code });
  assert.equal(lobby.roomOf(d), room);
});

test('게임 중 입장 시도 → "게임이 진행 중이에요. 끝나면 들어올 수 있어요"', () => {
  const { lobby, room } = startedRoom(4);
  const d = fakeClient(); lobby.connect(d);
  lobby.handle(d, { t: 'joinRoom', name: '델타', code: room.code });
  assert.equal(d.last('error').code, 'GAME_IN_PROGRESS');
  assert.match(d.last('error').msg, /끝나면 들어올 수 있어요/);
});

test('방 코드에 헷갈리는 글자(O·I·0·1)가 없다 · 최대 방 수 제한', () => {
  const lobby = new Lobby({ log: quietLog(), maxRooms: 3 });
  for (let i = 0; i < 200; i++) assert.doesNotMatch(lobby.generateCode(), /[OI01]/);
  for (let i = 0; i < 3; i++) { const c = fakeClient(); lobby.connect(c); lobby.handle(c, { t: 'createRoom', name: `방장${i}` }); }
  const c = fakeClient(); lobby.connect(c);
  lobby.handle(c, { t: 'createRoom', name: '넷째' });
  assert.equal(c.last('error').code, 'SERVER_FULL');
});

test('없는 방 코드 대입: IP당 분당 20회 넘으면 거부 (같은 공유기의 정상 입장은 영향 없음)', () => {
  const clock = fakeClock();
  const lobby = new Lobby({ log: quietLog(), clock });
  const host = fakeClient(); lobby.connect(host);
  lobby.handle(host, { t: 'createRoom', name: '방장' });
  const code = lobby.roomOf(host).code;
  const att = fakeClient(); att.ip = '1.2.3.4'; lobby.connect(att);
  for (let i = 0; i < LIMITS.JOIN_FAIL_PER_MIN; i++) lobby.handle(att, { t: 'joinRoom', name: '공격', code: code === 'ZZZZ' ? 'YYYY' : 'ZZZZ' });
  lobby.handle(att, { t: 'joinRoom', name: '공격', code });
  assert.equal(att.last('error').code, 'RATE_LIMITED');
  const friend = fakeClient(); friend.ip = '5.6.7.8'; lobby.connect(friend);
  lobby.handle(friend, { t: 'joinRoom', name: '친구', code });
  assert.equal(lobby.roomOf(friend)?.code, code);
  clock.advance(61000);
  lobby.handle(att, { t: 'joinRoom', name: '공격', code });
  assert.equal(lobby.roomOf(att)?.code, code, '1분 뒤 풀림');
});

/* ───── 오류 격리 · 유휴 정리 ───── */

test('방 단위 치명 오류: 그 방만 정리하고 알림, 다른 방은 계속', () => {
  const clock = fakeClock();
  const a = setupRoom(Lobby, 4, { clock });
  const lobby = a.lobby;
  const h2 = fakeClient(); lobby.connect(h2);
  lobby.handle(h2, { t: 'createRoom', name: '다른방' });
  lobby.handle(a.host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(a.host, { t: 'startGame' });
  const game = a.room.game;
  game.timer.start(10, () => { throw new Error('일부러 낸 오류'); });
  clock.advance(20);
  assert.equal(lobby.rooms.has(a.room.code), false);
  assert.equal(a.clients[1].last('roomClosed').reason, 'error');
  assert.equal(lobby.rooms.size, 1, '다른 방은 그대로');
  assert.equal(game.disposed, true);
});

test('유휴 정리: 대기실에서 30분 넘게 활동 없는 방 삭제', () => {
  const { lobby, clock, clients } = setupRoom(Lobby, 4);
  clock.advance(TIMING.ROOM_IDLE_MS - 1000);
  lobby.housekeep();
  assert.equal(lobby.rooms.size, 1);
  clock.advance(2000);
  lobby.housekeep();
  assert.equal(lobby.rooms.size, 0);
  assert.equal(clients[0].last('roomClosed').reason, 'idle');
});

/* ───── 연결 관리 ───── */

test('하트비트: 60초 응답 없으면 종료, 나머지엔 ping', () => {
  const mk = (lastSeen) => ({ lastSeen, terminated: false, pinged: 0, terminate() { this.terminated = true; }, ping() { this.pinged += 1; } });
  const fresh = mk(100_000), stale = mk(100_000 - TIMING.DEAD_AFTER_MS - 1);
  const closed = sweepDead({ clients: new Set([fresh, stale]) }, 100_000);
  assert.equal(closed, 1);
  assert.equal(stale.terminated, true);
  assert.equal(fresh.terminated, false);
  assert.equal(fresh.pinged, 1);
  assert.ok(TIMING.HEARTBEAT_MS <= 25000, '프록시 유휴 끊김보다 짧게');
});

test('클라 재연결 백오프: 0.5s → 1s → 2s → 4s → 최대 5s', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 10].map(reconnectDelayMs), [500, 1000, 2000, 4000, 5000, 5000]);
});
