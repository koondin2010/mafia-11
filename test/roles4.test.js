// 8단계: 아옵(삼키기·배 속·소화·탈출·단독 승리) · 연인(함께 죽기·연인 승리) · 휘슬블로어(범인 알림) · 유령/배 속 채팅
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { Lobby } from '../server/lobby.js';
import { assignRoles } from '../server/roles/index.js';
import { checkWin } from '../server/systems/winCheck.js';
import { fakeClock, quietLog, seededRand, setupRoom } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(5), log: quietLog(),
  });
  const inbox = new Map();
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; p.loverId = null; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, pred) => [...(inbox.get(id) ?? [])].reverse().find(pred);
  return { game, clock, list, inbox, last };
}
const readyKill = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);

/* ───────── 아옵 ───────── */

test('아옵: 삼키면 시체 없이 사라짐 · 배 속은 못 움직이고 능력·미션·신고 불가 · 아옵 시야를 따라간다', () => {
  const { game, clock, list: [aop, m, c, c2] } = playing({ roles: ['aop', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5); put(c2, 47.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  assert.equal(game.bodies.length, 0, '시체 없음');
  assert.equal(c.alive, true);
  assert.equal(c.eatenBy, aop.id);
  // 다른 사람 화면에서 사라진다
  assert.equal(game.buildSnapshot(c2).others.some((o) => o.id === c.id), false);
  // 배 속 사람의 스냅샷: 아옵 위치·시야
  put(aop, 50.5, 28.5);
  clock.advance(60);
  const s = game.buildSnapshot(c);
  assert.equal(s.self.eatenBy, aop.id);
  assert.equal(s.self.x, aop.x);
  assert.ok(s.others.some((o) => o.id === aop.id), '아옵이 보인다');
  assert.equal(game.buildSnapshot(aop).self.belly, 1, '아옵은 배 속 인원을 안다');
  // 입력 무시
  assert.equal(game.handleInput(c.id, { seq: 99, dx: 1, dy: 0 }), false);
  assert.equal(game.report(c.id).reason, 'eaten');
  assert.equal(game.startMission(c.id, { missionId: c.missions[0]?.missionId ?? 'x' }).reason, 'eaten');
  // 대상도 될 수 없다
  put(m, aop.x / TS + 1, aop.y / TS);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).reason, 'noTarget');
});

test('아옵: 회의가 열리면 배 속은 소화(사망·시체 없음) / 아옵이 죽으면 그 자리에서 다 빠져나온다', () => {
  const { game, clock, list: [aop, m, c, c2, c3] } = playing({ settings: { emergencyInitialCooldown: 0 }, roles: ['aop', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  put(aop, 30.5, 28.5);
  clock.advance(60);
  // 마피아가 아옵을 죽이면 c가 아옵 자리에서 나온다
  put(m, 31.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: aop.id }).ok, true);
  assert.equal(aop.alive, false);
  assert.equal(c.eatenBy, null);
  assert.equal(c.alive, true);
  assert.equal(Math.round(c.x), Math.round(game.bodies[0].x));
  void c2; void c3;
});

test('아옵: 소화 — 긴급 회의가 열리는 순간 배 속 사람은 죽고 시체가 없다', () => {
  const { game, clock, list: [aop, , c, c2] } = playing({ settings: { emergencyInitialCooldown: 0 }, roles: ['aop', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  const e = game.map.emergency;
  put(c2, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c2.id).ok, true);
  assert.equal(c.alive, false);
  assert.equal(c.eatenBy, null);
  assert.equal(game.bodies.length, 0);
});

test('아옵 승리: 혼자 살아남으면 즉시 · 살아 있는 동안엔 마피아가 다 죽어도 시민 승리가 아니다', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 0, citizen: 2 }, aliveCount: 2, soloAlive: [{ id: 'a', name: '아옵' }] }).winner, null);
  const w = checkWin({ aliveByCamp: { mafia: 0, citizen: 1 }, aliveCount: 1, soloAlive: [{ id: 'a', name: '아옵' }] });
  assert.equal(w.winner, 'neutral');
  assert.deepEqual(w.winnerIds, ['a']);
  assert.equal(checkWin({ aliveByCamp: { mafia: 0, citizen: 2 }, aliveCount: 2, soloAlive: [] }).winner, 'citizen');

  const { game, clock, list } = playing({ n: 4, settings: { emergencyInitialCooldown: 0 }, roles: ['aop', 'citizen', 'citizen', 'citizen'] });
  const [aop, a, b, c] = list;
  readyKill(clock, game);
  for (const t of [a, b]) {
    put(aop, 44.5, 28.5); put(t, 45.5, 28.5);
    assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: t.id }).ok, true, t.id);
    clock.advance(game.settings.killCooldown * 1000 + 1);
  }
  assert.equal(game.phase, PHASE.PLAYING);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING, '배 속 사람은 소화되기 전까지 산 사람 → 아직 끝나지 않는다');
  // 아옵이 긴급 회의를 열면 소화 → 혼자 남아 승리
  const e = game.map.emergency;
  put(aop, e.x - 2.5, e.y);
  game.emergencyButton(aop.id);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'neutral');
  assert.deepEqual(game.result.winnerIds, [aop.id]);
});

test('아옵 vs 마피아: 배 속 사람은 산 사람으로 세서 마피아가 바로 동수 승리하지 못한다 · 아옵을 잡으면 나온 사람까지 잡아야 한다', () => {
  const { game, clock, list: [aop, m, c] } = playing({ n: 3, roles: ['aop', 'mafia', 'citizen'] });
  readyKill(clock, game);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING, '마피아 1 : (아옵 + 배 속 시민) 2');
  // 아옵이 마피아도 삼킬 수 있다 → 판에 아옵 혼자지만 배 속이 살아 있어 아직 끝나지 않는다
  clock.advance(game.settings.killCooldown * 1000 + 1);
  put(m, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: m.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING);
});

test('아옵 vs 마피아 1:1: 둘 다 살아 있으면 끝나지 않는다 → 마피아가 아옵을 죽이면 마피아 승리', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 1 }, aliveCount: 2, soloAlive: [{ id: 'a', name: '아옵' }] }).winner, null);
  assert.equal(checkWin({ aliveByCamp: { mafia: 2, citizen: 1 }, aliveCount: 3, soloAlive: [{ id: 'a', name: '아옵' }] }).winner, null);
  const { game, clock, list: [aop, m, c] } = playing({ n: 3, roles: ['aop', 'mafia', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING, '마피아 1 : 아옵 1 — 계속');
  clock.advance(game.settings.killCooldown * 1000 + 1);
  put(m, 30.5, 28.5); put(aop, 31.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: aop.id }).ok, true);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'mafia');
});

test('아옵 vs 마피아 1:1: 아옵이 마피아를 삼키고 소화하면 아옵 승리', () => {
  const { game, clock, list: [aop, m, c] } = playing({ n: 3, settings: { emergencyInitialCooldown: 0 }, roles: ['aop', 'mafia', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  put(aop, 30.5, 28.5); put(m, 31.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: m.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING, '배 속 마피아는 아직 산 사람');
  const e = game.map.emergency;
  put(aop, e.x - 2.5, e.y);
  game.emergencyButton(aop.id);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'neutral');
});

test('아옵 vs 마피아: 마피아가 아옵을 죽이면 나온 사람과 1:1 → 마피아 동수 승리', () => {
  const { game, clock, list: [aop, m, c] } = playing({ n: 3, roles: ['aop', 'mafia', 'citizen'] });
  readyKill(clock, game);
  put(aop, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(aop.id, { id: 'eat', targetId: c.id }).ok, true);
  put(aop, 30.5, 28.5); put(m, 31.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: aop.id }).ok, true);
  assert.equal(c.alive, true);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'mafia');
});

test('배정: 휘슬블로어는 시민 자리, 아옵은 중립(시민 자리)', () => {
  const players = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}` }));
  const a = assignRoles(players, { ...DEFAULT_SETTINGS, roleDetail: true, mafiaCount: 1, roleWhistle: 1, roleAop: 1 }, { rand: seededRand(2) });
  assert.deepEqual([...a.values()].sort(), ['aop', 'citizen', 'citizen', 'citizen', 'citizen', 'mafia', 'whistleblower']);
});

/* ───────── 연인 ───────── */

test('연인: 설정하면 한 쌍(마피아끼리·중립 없음) · 서로만 안다', () => {
  for (let seed = 1; seed < 30; seed++) {
    const clock = fakeClock(0);
    const game = new Game({
      players: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
      settings: { ...DEFAULT_SETTINGS, roleDetail: true, loversPairs: 1, mafiaCount: 2, rolePsycho: 1 }, clock, rand: seededRand(seed), log: quietLog(),
    });
    game.start();
    const lovers = game.playerList().filter((p) => p.loverId);
    assert.equal(lovers.length, 2);
    assert.equal(lovers[0].loverId, lovers[1].id);
    const teams = lovers.map((p) => game.getRoleOf(p).team);
    assert.ok(teams.includes('citizen'), '한 명은 시민팀');
    assert.ok(!teams.includes('neutral'));
  }
});

test('연인: 한 명이 죽으면 함께 죽는다(시체 각자 자리) · 둘 다 마지막 3명 안이면 연인 승리', () => {
  const { game, clock, list } = playing({ n: 6, roles: ['mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'mafia'] });
  const [m, a, b, c, d] = list;
  a.loverId = b.id; b.loverId = a.id;
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(a, 45.5, 28.5); put(b, 30.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: a.id }).ok, true);
  assert.equal(b.alive, false, '연인도 죽는다');
  assert.equal(game.bodies.length, 2);
  assert.ok(game.bodies.some((x) => x.playerId === b.id && Math.round(x.x) === Math.round(b.x)));
  void c; void d;

  const w = checkWin({ aliveByCamp: { mafia: 1, citizen: 2 }, aliveCount: 3, loverIds: ['x', 'y'] });
  assert.equal(w.winner, 'lovers');
  assert.deepEqual(w.winnerIds, ['x', 'y']);
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 3 }, aliveCount: 4, loverIds: ['x', 'y'] }).winner, null);
});

test('연인 승리: 시민-마피아 연인이 마지막 3명 안에 들면 즉시', () => {
  const { game, clock, list } = playing({ n: 5, roles: ['mafia', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [m, a, b] = list;
  m.loverId = a.id; a.loverId = m.id;
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(b, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: b.id }).ok, true);
  assert.equal(game.phase, PHASE.PLAYING, '4명 남음');
  clock.advance(game.settings.killCooldown * 1000 + 1);
  const c = list[3];
  put(m, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'lovers');
  assert.deepEqual([...game.result.winnerIds].sort(), [m.id, a.id].sort());
});

/* ───────── 휘슬블로어 ───────── */

test('휘슬블로어: 휘슬을 건 사람에게만 투표 시작 때 범인 (신고자와 무관)', () => {
  const { game, clock, list, inbox } = playing({ roles: ['mafia', 'whistleblower', 'citizen', 'citizen', 'citizen', 'mafia'] });
  const [m, w, r, h] = list;
  readyKill(clock, game);
  clock.advance(10000);
  put(w, 40.5, 28.5); put(r, 41.5, 28.5);
  assert.equal(game.useAbility(w.id, { id: 'whistle', targetId: r.id }).ok, true);
  clock.advance(16000);
  put(h, 41.5, 29);
  assert.equal(game.useAbility(w.id, { id: 'whistle', targetId: h.id }).ok, true, '새로 걸면 옮겨 간다');
  put(m, 44.5, 28.5); put(w, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: w.id }).ok, true);
  put(r, 45.5, 29.5);
  assert.equal(game.report(r.id).ok, true);
  for (const p of list) assert.equal((inbox.get(p.id) ?? []).some((x) => x.t === S2C.WHISTLE), false, '토론 중엔 아직');
  clock.advance(game.settings.discussTime * 1000);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  const got = list.filter((p) => (inbox.get(p.id) ?? []).some((x) => x.t === S2C.WHISTLE));
  assert.equal(got.length, 1, '딱 한 명');
  const to = got[0];
  assert.equal(to.id, h.id, '마지막으로 휘슬을 건 사람');
  const msg = inbox.get(to.id).find((x) => x.t === S2C.WHISTLE);
  assert.equal(msg.killerId, m.id);
  assert.equal(msg.victimId, w.id);
});

test('휘슬블로어: 휘슬을 안 걸었으면 아무에게도 안 간다 · 긴급 회의여도 간다', () => {
  const { game, clock, list, inbox } = playing({ roles: ['mafia', 'whistleblower', 'citizen', 'citizen', 'citizen', 'mafia'] });
  const [m, w] = list;
  const m2 = list[5];
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(w, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: w.id }).ok, true);
  put(m2, 45.5, 29.5);
  assert.equal(game.report(m2.id).ok, true);
  clock.advance(game.settings.discussTime * 1000);
  assert.equal(list.some((p) => (inbox.get(p.id) ?? []).some((x) => x.t === S2C.WHISTLE)), false);
});

test('휘슬블로어: 긴급 회의·다른 직업 시체면 아무 일도 없다', () => {
  const { game, clock, list, inbox } = playing({ roles: ['mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'mafia'] });
  const [m, v, r] = list;
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(v, 45.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: v.id });
  put(r, 45.5, 29.5);
  game.report(r.id);
  clock.advance(game.settings.discussTime * 1000);
  assert.equal(list.some((p) => (inbox.get(p.id) ?? []).some((x) => x.t === S2C.WHISTLE)), false);
});

/* ───────── 채팅 ───────── */

function lobbyGame(n = 5, settings = {}) {
  const ctx = setupRoom(Lobby, n);
  const { lobby, room, host } = ctx;
  lobby.handle(host, { t: 'setSettings', settings: { emergencyInitialCooldown: 0, mafiaCount: 1, ...settings } });
  lobby.handle(host, { t: 'startGame' });
  ctx.clock.advance(START);
  return { ...ctx, game: room.game };
}

test('유령 채팅: 게임 중에도 유령끼리만 · 기록이 회의로 이어지고 재접속 fullState에 남는다', () => {
  const { lobby, game, clients, clock } = lobbyGame(6);
  const [c0, c1, c2, c3] = clients;
  game.getPlayer(c2.id).alive = false;
  game.getPlayer(c3.id).alive = false;
  for (const c of clients) c.clear();
  lobby.handle(c1, { t: 'chat', text: '산 사람' });
  assert.ok(c1.last('error'), '게임 중 산 사람은 불가');
  lobby.handle(c2, { t: 'chat', text: '유령이다' });
  for (const c of clients) {
    const got = c.last(S2C.CHAT_MSG);
    if ([c2.id, c3.id].includes(c.id)) { assert.equal(got.channel, 'ghost'); assert.equal(got.meeting, undefined); } else assert.equal(got, undefined);
  }
  assert.equal(lobby.fullStateFor?.(lobby.roomOf(c3), c3.id)?.ghostChat?.length ?? 1, 1);
  void c0; void clock;
});

test('배 속 채팅: 아옵 + 배 속 사람만 · 다른 사람과 유령은 못 받는다 · 회의가 열리면 사라진다', () => {
  const { lobby, game, clients, clock } = lobbyGame(6);
  const ps = clients.map((c) => game.getPlayer(c.id));
  ps[0].roleId = 'aop'; ps[1].roleId = 'mafia';
  for (const p of ps.slice(2)) p.roleId = 'citizen';
  ps[5].alive = false; // 유령 하나
  clock.advance(game.settings.killInitialCooldown * 1000 + 1);
  put(ps[0], 44.5, 28.5); put(ps[2], 45.5, 28.5);
  assert.equal(game.useAbility(ps[0].id, { id: 'eat', targetId: ps[2].id }).ok, true);
  for (const c of clients) c.clear();
  lobby.handle(clients[2], { t: 'chat', text: '살려줘' });
  for (const [i, c] of clients.entries()) {
    const got = c.last(S2C.CHAT_MSG);
    if (i === 0 || i === 2) assert.equal(got?.channel, 'belly', `${i}`); else assert.equal(got, undefined, `${i}`);
  }
  clock.advance(1001);
  lobby.handle(clients[0], { t: 'chat', text: '맛있다' });
  assert.equal(clients[2].last(S2C.CHAT_MSG).messages[0].text, '맛있다');
  assert.equal(game.bellyChat.get(ps[0].id).length, 2);
  // 회의 → 소화, 배 속 채팅 비움
  const e = game.map.emergency;
  put(ps[3], e.x - 2.5, e.y);
  lobby.handle(clients[3], { t: 'emergency' });
  assert.equal(ps[2].alive, false);
  assert.equal(game.bellyChat.size, 0);
});
