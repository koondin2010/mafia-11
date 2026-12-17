import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lobby, validateName, dedupeName, cleanText } from '../server/lobby.js';
import { parseMessage, RateLimiter } from '../server/net.js';
import { sanitizeSettings } from '../server/settings.js';
import { DEFAULT_SETTINGS, SETTINGS_SCHEMA, PHASE, TIMING, LIMITS } from '../shared/constants.js';
import { fakeClient, fakeClock, quietLog, setupRoom } from './_helpers.js';

function newLobby(opts = {}) {
  return new Lobby({ clock: fakeClock(), log: quietLog(), ...opts });
}
function join(lobby, name, code) {
  const c = fakeClient(name);
  lobby.connect(c);
  lobby.handle(c, code ? { t: 'joinRoom', name, code } : { t: 'createRoom', name });
  return c;
}

/* ───── 텍스트 / 메시지 검증 ───── */

test('닉네임 검증: 2~8자, 제어문자 제거', () => {
  assert.equal(validateName('가'), null);
  assert.equal(validateName('가나'), '가나');
  assert.equal(validateName('123456789'), null);
  assert.equal(validateName('  우주인  '), '우주인');
  assert.equal(validateName('a\u0000​b'), 'ab');
  assert.equal(validateName('<b>hi</b>'), 'bhi/b'); // HTML 문자 제거
});

test('닉네임 중복 시 숫자 부여, 최대 길이 유지', () => {
  assert.equal(dedupeName('철수', new Set(['철수'])), '철수2');
  assert.equal(dedupeName('철수', new Set(['철수', '철수2'])), '철수3');
  assert.equal(dedupeName('abcdefgh', new Set(['abcdefgh'])), 'abcdefg2');
});

test('채팅 정리: 공백 정리, 제어문자 제거', () => {
  assert.equal(cleanText(' 안녕\n\t하세요 '), '안녕 하세요');
});

test('parseMessage: 스키마 검증', () => {
  assert.deepEqual(parseMessage('{"t":"setReady","ready":true,"junk":1}'), { t: 'setReady', ready: true });
  assert.equal(parseMessage('{"t":"setReady","ready":"yes"}'), null);
  assert.equal(parseMessage('{"t":"hack"}'), null);
  assert.equal(parseMessage('{"t":"__proto__"}'), null);
  assert.equal(parseMessage('not json'), null);
  assert.equal(parseMessage('[1,2]'), null);
  assert.equal(parseMessage('{"t":"joinRoom","name":"ab"}'), null); // code 누락
  assert.equal(parseMessage(JSON.stringify({ t: 'chat', text: 'x'.repeat(5000) })), null); // 너무 큼
  assert.deepEqual(parseMessage('{"t":"createRoom","name":"ab"}'), { t: 'createRoom', name: 'ab' });
});

test('parseMessage: 사보타주 종류 — 모든 맵의 위기·문·돌 굴리기는 통과, 모르는 종류는 거부', async () => {
  const { SABOTAGE } = await import('../shared/constants.js');
  for (const kind of Object.keys(SABOTAGE.CRISES)) assert.deepEqual(parseMessage(JSON.stringify({ t: 'sabotage', kind })), { t: 'sabotage', kind }, kind);
  assert.deepEqual(parseMessage('{"t":"sabotage","kind":"doors","doorId":"d1"}'), { t: 'sabotage', kind: 'doors', doorId: 'd1' });
  assert.deepEqual(parseMessage('{"t":"sabotage","kind":"boulder","trackId":"north"}'), { t: 'sabotage', kind: 'boulder', trackId: 'north' });
  assert.equal(parseMessage('{"t":"sabotage","kind":"meteor"}'), null);
  assert.equal(parseMessage('{"t":"sabotage","kind":"__proto__"}'), null);
});

test('레이트리밋: 초당 상한 초과 시 거부, 다음 초에 회복', () => {
  let t = 0;
  const rl = new RateLimiter(5, () => t);
  for (let i = 0; i < 5; i++) assert.equal(rl.hit(), true);
  assert.equal(rl.hit(), false);
  t += 1000;
  assert.equal(rl.hit(), true);
});

/* ───── 방 생성/입장 ───── */

test('방 만들기 → 영문 대문자 4자리 코드, 방장 지정', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const rs = a.last('roomState');
  assert.match(rs.code, /^[A-Z]{4}$/);
  assert.equal(rs.hostId, a.id);
  assert.equal(rs.you, a.id);
});

test('입장: 코드 소문자 허용, 없는 방/형식 오류/중복 입장 거부', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const code = a.last('roomState').code;
  const b = join(lobby, '브라보', code.toLowerCase());
  assert.equal(b.last('roomState').players.length, 2);
  assert.equal(join(lobby, '찰리', 'ZZZZ' === code ? 'YYYY' : 'ZZZZ').last('error').code, 'ROOM_NOT_FOUND');
  assert.equal(join(lobby, '델타', 'AB1').last('error').code, 'INVALID_CODE');
  lobby.handle(b, { t: 'joinRoom', name: '브라보', code });
  assert.equal(b.last('error').code, 'ALREADY_IN_ROOM');
});

test('같은 닉네임은 뒤에 숫자가 붙고, 색은 겹치지 않게 자동 배정', () => {
  const lobby = newLobby();
  const a = join(lobby, '우주');
  const b = join(lobby, '우주', a.last('roomState').code);
  const players = b.last('roomState').players;
  assert.deepEqual(players.map((p) => p.name), ['우주', '우주2']);
  assert.notEqual(players[0].color, players[1].color);
});

test('최대 인원 초과 시 입장 거부', () => {
  const { lobby, room } = setupRoom(Lobby, 4);
  room.settings.maxPlayers = 4;
  assert.equal(join(lobby, '초과', room.code).last('error').code, 'ROOM_FULL');
});

/* ───── 색상 / 준비 / 채팅 ───── */

test('색상: 다른 사람이 고른 색은 거부, 없는 색 거부', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const b = join(lobby, '브라보', a.last('roomState').code);
  const aColor = a.last('roomState').players[0].color;
  lobby.handle(b, { t: 'setColor', color: aColor });
  assert.equal(b.last('error').code, 'COLOR_TAKEN');
  lobby.handle(b, { t: 'setColor', color: 'rainbow' });
  assert.equal(b.last('error').code, 'INVALID_COLOR');
  lobby.handle(b, { t: 'setColor', color: 'violet' });
  assert.equal(a.last('roomState').players[1].color, 'violet');
});

test('채팅: 1초 1메시지, 길이 제한, 전원에게 전달', () => {
  const clock = fakeClock();
  const lobby = newLobby({ clock });
  const a = join(lobby, '알파');
  const b = join(lobby, '브라보', a.last('roomState').code);
  lobby.handle(a, { t: 'chat', text: '<script>안녕</script>' });
  const got = b.last('chatMsg').messages[0];
  assert.equal(got.text, '<script>안녕</script>'); // 원문 그대로 전달, 클라는 textContent로만 렌더
  assert.equal(got.from.name, '알파');
  lobby.handle(a, { t: 'chat', text: '또' });
  assert.equal(a.last('error').code, 'CHAT_TOO_FAST');
  clock.advance(1000);
  lobby.handle(a, { t: 'chat', text: 'x'.repeat(LIMITS.CHAT_MAX + 1) });
  assert.equal(a.last('error').code, 'CHAT_INVALID');
  lobby.handle(a, { t: 'chat', text: '   ' });
  assert.equal(a.last('error').code, 'CHAT_INVALID');
});

/* ───── 설정 ───── */

test('설정: 방장만 변경 가능', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const b = join(lobby, '브라보', a.last('roomState').code);
  lobby.handle(b, { t: 'setSettings', settings: { killCooldown: 40 } });
  assert.equal(b.last('error').code, 'NOT_HOST');
  lobby.handle(a, { t: 'setSettings', settings: { killCooldown: 40 } });
  assert.equal(b.last('settings').settings.killCooldown, 40);
});

test('설정: 범위 밖 값은 보정, 잘못된 타입/모르는 키는 거부', () => {
  const r = sanitizeSettings({ killCooldown: 999, moveSpeed: 0.1, emergencyCooldown: 5, emergencyInitialCooldown: 61, discussTime: 'long', hacked: 1 });
  assert.equal(r.settings.killCooldown, 60);
  assert.equal(r.settings.moveSpeed, 0.75);
  assert.equal(r.settings.emergencyCooldown, 10);
  assert.equal(r.settings.emergencyInitialCooldown, 60);
  assert.equal(r.settings.discussTime, DEFAULT_SETTINGS.discussTime);
  assert.deepEqual(r.rejected.sort(), ['discussTime', 'hacked']);
  assert.ok(r.corrected.includes('killCooldown'));
  assert.equal(sanitizeSettings({ killRange: 'huge' }).rejected[0], 'killRange');
  assert.equal(sanitizeSettings({ revealRoleOnEject: 1 }).rejected[0], 'revealRoleOnEject');
  assert.equal(sanitizeSettings({ __proto__: { x: 1 } }).rejected.length, 0);
});

test('설정: 마피아 수는 최대 인원 절반 미만, 최대 인원은 현재 인원 이상', () => {
  assert.equal(sanitizeSettings({ maxPlayers: 6, mafiaCount: 5 }).settings.mafiaCount, 2);
  assert.equal(sanitizeSettings({ maxPlayers: 4 }, DEFAULT_SETTINGS, { playerCount: 7 }).settings.maxPlayers, 7);
});

test('설정 스키마: 긴급 회의 쿨타임 2종 존재, 플레이어당 횟수 설정은 없음', () => {
  assert.deepEqual([SETTINGS_SCHEMA.emergencyCooldown.default, SETTINGS_SCHEMA.emergencyCooldown.min, SETTINGS_SCHEMA.emergencyCooldown.max], [30, 10, 120]);
  assert.deepEqual([SETTINGS_SCHEMA.emergencyInitialCooldown.default, SETTINGS_SCHEMA.emergencyInitialCooldown.min, SETTINGS_SCHEMA.emergencyInitialCooldown.max], [15, 0, 60]);
  const keys = Object.keys(SETTINGS_SCHEMA).join(',').toLowerCase();
  assert.equal(/emergency(count|limit|uses|perplayer)/.test(keys), false);
});

/* ───── 시작 조건 ───── */

test('시작: 방장만, 4명 이상, 방장 외 전원 준비', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const code = a.last('roomState').code;
  const others = ['브라보', '찰리', '델타'].map((n) => join(lobby, n, code));
  lobby.handle(others[0], { t: 'startGame' });
  assert.equal(others[0].last('error').code, 'NOT_HOST');
  lobby.handle(a, { t: 'startGame' });
  assert.equal(a.last('error').code, 'NOT_ALL_READY');
  others.forEach((c) => lobby.handle(c, { t: 'setReady', ready: true }));
  lobby.handle(a, { t: 'startGame' });
  assert.equal(a.last('phaseChange').phase, PHASE.ROLE_REVEAL);
  // 게임 중에는 입장/설정/채팅 불가
  assert.equal(join(lobby, '늦은이', code).last('error').code, 'GAME_IN_PROGRESS');
  lobby.handle(a, { t: 'setSettings', settings: { killCooldown: 30 } });
  assert.equal(a.last('error').code, 'WRONG_PHASE');
});

test('시작: 3명이면 거부', () => {
  const { lobby, host } = setupRoom(Lobby, 3);
  lobby.handle(host, { t: 'startGame' });
  assert.equal(host.last('error').code, 'NOT_ENOUGH_PLAYERS');
});

/* ───── 방장 위임 / 방 삭제 ───── */

test('방장이 나가면 다음 사람에게 위임, 마지막 사람이 나가면 방 삭제', () => {
  const lobby = newLobby();
  const a = join(lobby, '알파');
  const code = a.last('roomState').code;
  const b = join(lobby, '브라보', code);
  const c = join(lobby, '찰리', code);
  lobby.handle(a, { t: 'leaveRoom' });
  assert.equal(a.last('leftRoom').t, 'leftRoom');
  assert.equal(c.last('roomState').hostId, b.id);
  lobby.handle(b, { t: 'leaveRoom' });
  assert.equal(c.last('roomState').hostId, c.id);
  lobby.handle(c, { t: 'leaveRoom' });
  assert.equal(lobby.rooms.has(code), false);
});

test('게임 중 전원이 나가면 방 삭제 + 타이머 정리', () => {
  const { lobby, clients, host, room, clock } = setupRoom(Lobby, 4);
  lobby.handle(host, { t: 'startGame' });
  assert.ok(clock.pending() > 0);
  const game = room.game;
  clients.forEach((c) => lobby.handle(c, { t: 'leaveRoom' }));
  assert.equal(lobby.rooms.size, 0);
  assert.equal(game.timer.isActive(), false);
  assert.equal(clock.pending(), 0);
});

/* ───── 대기실 복귀 ───── */

test('게임 → 대기실 복귀: 설정 유지, 준비 초기화', () => {
  const { lobby, clients, host, room, clock } = setupRoom(Lobby, 5);
  lobby.handle(host, { t: 'setSettings', settings: { killCooldown: 45, emergencyCooldown: 60, mafiaWinMode: 'wipeout' } });
  clients.slice(1).forEach((c) => lobby.handle(c, { t: 'setReady', ready: true }));
  lobby.handle(host, { t: 'startGame' });
  clock.advance(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS);
  assert.equal(room.phase, PHASE.PLAYING);

  // 게임 중에는 방장만 복귀 가능
  lobby.handle(clients[1], { t: 'backToLobby' });
  assert.equal(clients[1].last('error').code, 'NOT_HOST');
  lobby.handle(host, { t: 'backToLobby' });

  const rs = clients[2].last('roomState');
  assert.equal(rs.phase, PHASE.LOBBY);
  assert.equal(rs.settings.killCooldown, 45);
  assert.equal(rs.settings.emergencyCooldown, 60);
  assert.equal(rs.settings.mafiaWinMode, 'wipeout');
  assert.ok(rs.players.every((p) => !p.ready && !p.role));
  assert.equal(room.game, null);
  assert.equal(clock.pending(), 0);
});

test('게임 종료 화면에서는 누구나 대기실로 복귀 가능', () => {
  const { lobby, clients, host, room, clock } = setupRoom(Lobby, 4);
  lobby.handle(host, { t: 'startGame' });
  clock.advance(12_000);
  lobby.handle(host, { t: 'debug', action: 'winMafia' });
  assert.equal(room.phase, PHASE.GAME_OVER);
  lobby.handle(clients[3], { t: 'backToLobby' });
  assert.equal(room.phase, PHASE.LOBBY);
});

/* ───── 디버그 ───── */

test('디버그: 운영 모드에서는 거부', () => {
  const { lobby, host } = setupRoom(Lobby, 4, { dev: false });
  lobby.handle(host, { t: 'startGame' });
  lobby.handle(host, { t: 'debug', action: 'nextPhase' });
  assert.equal(host.last('error').code, 'DEBUG_DISABLED');
});

test('디버그: 긴급 버튼은 쿨타임 안내, 시체 신고는 즉시 회의, 다음 페이즈로 진행', () => {
  const { lobby, host, room, clock } = setupRoom(Lobby, 4);
  lobby.handle(host, { t: 'startGame' });
  lobby.handle(host, { t: 'debug', action: 'nextPhase' }); // ROLE_REVEAL → PLAYING
  assert.equal(room.phase, PHASE.PLAYING);
  lobby.handle(host, { t: 'debug', action: 'callEmergency' });
  assert.match(host.last('error').msg, /쿨타임 \d+초 남음/);
  lobby.handle(host, { t: 'debug', action: 'reportBody' });
  assert.equal(room.phase, PHASE.MEETING_DISCUSS);
  lobby.handle(host, { t: 'debug', action: 'nextPhase' });
  assert.equal(room.phase, PHASE.MEETING_VOTE);
  lobby.handle(host, { t: 'debug', action: 'nextPhase' });
  assert.equal(room.phase, PHASE.MEETING_RESULT);
  lobby.handle(host, { t: 'debug', action: 'nextPhase' });
  assert.equal(room.phase, PHASE.PLAYING);
  assert.equal(lobby.emergencyRemaining(room), room.settings.emergencyCooldown * 1000);
  clock.advance(1);
});

test('방장 넘기기: 대기실에서 방장만, 받은 사람이 방장 · 넘긴 사람은 일반 참가자', () => {
  const lobby = newLobby();
  const host = join(lobby, '방장');
  const code = host.last('roomState').code;
  const b = join(lobby, '둘째', code);
  const c = join(lobby, '셋째', code);
  // 방장이 아닌 사람은 못 넘긴다
  lobby.handle(b, { t: 'transferHost', playerId: c.id });
  assert.equal(b.last('error')?.code, 'NOT_HOST');
  // 자기 자신·없는 사람은 거부
  lobby.handle(host, { t: 'transferHost', playerId: host.id });
  assert.equal(host.last('error')?.code, 'ACTION_DENIED');
  lobby.handle(host, { t: 'transferHost', playerId: 'nobody' });
  assert.equal(host.last('error')?.code, 'ACTION_DENIED');
  lobby.handle(host, { t: 'transferHost', playerId: b.id });
  const rs = c.last('roomState');
  assert.equal(rs.players.find((p) => p.isHost).id, b.id);
  // 이제 둘째가 방장 권한(설정 변경)을 갖고, 옛 방장은 못 한다
  host.clear();
  lobby.handle(host, { t: 'setSettings', settings: { discussTime: 30 } });
  assert.equal(host.last('error')?.code, 'NOT_HOST');
  lobby.handle(b, { t: 'setSettings', settings: { discussTime: 30 } });
  assert.equal(b.last('settings').settings.discussTime, 30);
  assert.ok(c.all('chatMsg').some((m) => /방장을 넘겼습니다/.test(JSON.stringify(m))));
});
