// 9단계: 계정(선택) — 저장소(경험치·레벨·도전과제·칭호·토큰), 구글 ID 토큰 검증, 대기실 칭호, 게임 종료 기록
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PHASE, S2C, TIMING } from '../shared/constants.js';
import { ACHIEVEMENTS, levelInfo, xpForGame, XP } from '../shared/progress.js';
import { AccountStore, createGoogleVerifier, publicMe } from '../server/accounts.js';
import { Lobby } from '../server/lobby.js';
import { fakeClient, fakeClock, quietLog } from './_helpers.js';

const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;

test('진행도: 레벨 곡선 · 경험치(패배 < 팀 승리 < 중립 승리)', () => {
  assert.deepEqual(levelInfo(0), { level: 1, into: 0, need: 100 });
  assert.equal(levelInfo(100).level, 2);
  assert.equal(levelInfo(99).level, 1);
  assert.ok(xpForGame(null) < xpForGame('team') && xpForGame('team') < xpForGame('solo'));
  assert.equal(xpForGame(null), XP.PLAY);
  assert.deepEqual(ACHIEVEMENTS.map((a) => [a.name, a.wins]), [['최초 승리', 1], ['좀 치는 놈', 10], ['더 마피아', 50], ['티-원', 100]]);
});

test('저장소: 로그인 → 토큰(해시만 저장) · 같은 계정 재로그인 · 로그아웃', () => {
  const s = new AccountStore({ log: quietLog() });
  const a = s.login('google:123', '하나');
  assert.ok(a.token.length >= 40);
  assert.equal(s.byToken(a.token).id, a.account.id);
  assert.ok(!JSON.stringify([...s.accounts.values()]).includes(a.token), '평문 토큰을 저장하지 않는다');
  const b = s.login('google:123', '하나');
  assert.equal(b.account.id, a.account.id, '같은 구글 계정 = 같은 계정');
  assert.equal(s.byToken(b.token).id, a.account.id);
  assert.equal(s.byToken('x'.repeat(43)), null);
  assert.equal(s.logout(a.token), true);
  assert.equal(s.byToken(a.token), null);
  assert.ok(s.byToken(b.token), '다른 기기 토큰은 그대로');
  assert.equal(publicMe(b.account).tokens, undefined);
});

test('저장소: 판 기록 · 승리 항목 · 도전과제(1·10번째 승리) · 칭호 장착은 딴 것만', () => {
  const s = new AccountStore({ log: quietLog() });
  const { account: a } = s.login('dev:x', 'x');
  let r = s.recordGame(a.id, { winKey: null, solo: false });
  assert.equal(r.xpGained, XP.PLAY);
  assert.deepEqual(r.newAchievements, []);
  assert.equal(s.setTitle(a.id, 'win1'), false, '아직 못 딴 칭호');
  r = s.recordGame(a.id, { winKey: 'aop', solo: true });
  assert.equal(r.xpGained, XP.PLAY + XP.SOLO_WIN);
  assert.deepEqual(r.newAchievements.map((x) => x.id), ['win1']);
  assert.equal(r.wins.aop, 1);
  for (let i = 0; i < 8; i++) s.recordGame(a.id, { winKey: 'citizen', solo: false });
  r = s.recordGame(a.id, { winKey: 'mafia', solo: false });
  assert.deepEqual(r.newAchievements.map((x) => x.name), ['좀 치는 놈']);
  assert.equal(r.totalWins, 10);
  assert.equal(r.plays, 11);
  assert.equal(s.setTitle(a.id, 'win10'), true);
  assert.equal(s.titleOf(a.id), '좀 치는 놈');
  assert.equal(s.setTitle(a.id, null), true);
  assert.equal(s.titleOf(a.id), null);
});

test('저장소: 파일에 쓰고 다시 읽는다 (임시 파일 → rename)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mafia-acc-'));
  const file = path.join(dir, 'accounts.json');
  const s = new AccountStore({ file, log: quietLog() });
  const { token, account } = s.login('google:9', '아홉');
  s.recordGame(account.id, { winKey: 'lovers', solo: true });
  s.flush();
  const s2 = new AccountStore({ file, log: quietLog() });
  const a2 = s2.byToken(token);
  assert.equal(a2.id, account.id);
  assert.equal(a2.wins.lovers, 1);
  assert.ok(!fs.existsSync(`${file}.tmp`));
  fs.rmSync(dir, { recursive: true, force: true });
});

/* ───── 구글 ID 토큰 검증 (가짜 키로 서명) ───── */

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function sign(payload, { kid = 'k1', key = privateKey } = {}) {
  const head = b64({ alg: 'RS256', kid, typ: 'JWT' });
  const body = b64(payload);
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const NOW = 1_800_000_000_000;
const good = { iss: 'https://accounts.google.com', aud: 'cid', sub: 'g-1', exp: NOW / 1000 + 600, iat: NOW / 1000, given_name: '구글<b>', email: 'secret@example.com' };
const verifier = () => createGoogleVerifier({ clientId: 'cid', now: () => NOW, fetchKeys: async () => ({ keys: [jwk] }) });

test('구글 검증: 올바른 토큰 → sub와 이름만 (이메일 없음)', async () => {
  const r = await verifier()(sign(good));
  assert.deepEqual(r, { sub: 'g-1', name: '구글b' });
});

test('구글 검증: 대상·발급자·만료·서명·키가 틀리면 거부', async () => {
  const v = verifier();
  await assert.rejects(v(sign({ ...good, aud: 'other' })), /audience/);
  await assert.rejects(v(sign({ ...good, iss: 'evil.com' })), /issuer/);
  await assert.rejects(v(sign({ ...good, exp: NOW / 1000 - 3600 })), /expired/);
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  await assert.rejects(v(sign(good, { key: other })), /signature/);
  await assert.rejects(v(sign(good, { kid: 'nope' })), /unknown key/);
  await assert.rejects(v('a.b'), /malformed/);
  const [h, , s] = sign(good).split('.');
  await assert.rejects(v(`${h}.${b64({ ...good, sub: 'g-2' })}.${s}`), /signature/, '내용을 바꾸면 서명 불일치');
});

/* ───── 대기실 · 게임 종료 ───── */

function lobbyWithAccounts(n = 4) {
  const clock = fakeClock();
  const accounts = new AccountStore({ log: quietLog(), now: clock.now });
  const lobby = new Lobby({ dev: true, clock, log: quietLog(), accounts });
  const logins = [];
  const clients = [];
  for (let i = 0; i < n; i++) {
    const c = fakeClient(`a${i}`);
    lobby.connect(c);
    clients.push(c);
    logins.push(i < n - 1 ? accounts.login(`dev:${i}`, `u${i}`) : null); // 마지막 사람은 로그인 안 함
  }
  const [host, ...rest] = clients;
  const room = lobby.handle(host, { t: 'createRoom', name: '방장', account: logins[0].token });
  rest.forEach((c, i) => lobby.handle(c, { t: 'joinRoom', name: `대원${i + 1}`, code: room.code, account: logins[i + 1]?.token }));
  rest.forEach((c) => lobby.handle(c, { t: 'setReady', ready: true }));
  return { lobby, clock, accounts, logins, clients, room: lobby.roomOf(host) };
}

test('대기실: 장착한 칭호가 roomState에 (게임 중엔 없음)', () => {
  const { lobby, accounts, logins, clients, room, clock } = lobbyWithAccounts();
  const a = logins[0].account;
  accounts.recordGame(a.id, { winKey: 'citizen', solo: false });
  accounts.setTitle(a.id, 'win1');
  lobby.refreshAccount(a.id);
  const host = clients[0];
  const st = host.last(S2C.ROOM_STATE);
  assert.equal(st.players.find((p) => p.name === '방장').title, '최초 승리');
  assert.equal(st.players.find((p) => p.name === '대원1').title, undefined);
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  assert.equal(room.game.phase, PHASE.PLAYING);
  assert.ok(host.last(S2C.ROOM_STATE).players.every((p) => p.title === undefined), '게임 중에는 칭호 없음');
});

test('게임 종료: 로그인한 사람에게만 accountResult · 이긴 쪽만 승리 기록 · 디버그 종료는 기록 안 함', () => {
  const { lobby, accounts, logins, clients, room, clock } = lobbyWithAccounts();
  lobby.handle(clients[0], { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = i === 0 ? 'mafia' : 'citizen'; p.loverId = null; });
  game.endGame('citizen', 'allMafiaEliminated');
  const res = clients.map((c) => c.last(S2C.ACCOUNT_RESULT));
  assert.equal(res[0].won, false);
  assert.equal(res[0].xpGained, XP.PLAY);
  assert.equal(res[1].won, true);
  assert.equal(res[1].wins.citizen, 1);
  assert.deepEqual(res[1].newAchievements.map((a) => a.name), ['최초 승리']);
  assert.equal(res[3], undefined, '로그인 안 한 사람은 없음');
  assert.equal(accounts.get(logins[1].account.id).plays, 1);
  assert.equal(accounts.get(logins[0].account.id).totalWins, 0);
  // 같은 판을 두 번 기록하지 않는다
  lobby.recordAccounts(room, game, { winner: 'citizen', reason: 'x' });
  assert.equal(accounts.get(logins[1].account.id).plays, 1);
  // 다음 판: 디버그 종료 → 기록 없음
  lobby.handle(clients[0], { t: 'backToLobby' });
  clients.slice(1).forEach((c) => lobby.handle(c, { t: 'setReady', ready: true }));
  lobby.handle(clients[0], { t: 'startGame' });
  clock.advance(START);
  room.game.endGame('mafia', 'debug');
  assert.equal(accounts.get(logins[1].account.id).plays, 1);
});

test('게임 종료: 중립 단독 승리는 그 직업 id로 기록 (winnerIds)', () => {
  const { lobby, accounts, logins, clients, room, clock } = lobbyWithAccounts();
  lobby.handle(clients[0], { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = i === 2 ? 'aop' : i === 0 ? 'mafia' : 'citizen'; p.loverId = null; });
  game.transition(PHASE.GAME_OVER, { winner: 'neutral', reason: 'soloSurvivor', winnerIds: [list[2].id], winnerName: '아옵' });
  const r = clients[2].last(S2C.ACCOUNT_RESULT);
  assert.equal(r.won, true);
  assert.equal(r.xpGained, XP.PLAY + XP.SOLO_WIN);
  assert.equal(accounts.get(logins[2].account.id).wins.aop, 1);
  assert.equal(clients[1].last(S2C.ACCOUNT_RESULT).won, false);
  assert.equal(clients[1].last(S2C.GAME_OVER).winnerName, '아옵');
});
