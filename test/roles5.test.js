// 10.24 직업 손질·새 직업: 장의사 추적 · 영매사 유령 화살표 · 스토커 · 탐정 · 저격수 · 정치인 2표 · 중립 추방 이름 · 폭탄 넘기기 최소 5초
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C, BOMB } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';
import { publicResult } from '../server/systems/meeting.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, emergencyInitialCooldown: 0, ...settings }, clock, rand: seededRand(5), log: quietLog(),
  });
  const inbox = new Map();
  const all = [];
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  game.on('broadcast', ({ msg }) => all.push(msg));
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; p.loverId = null; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, pred) => [...(inbox.get(id) ?? [])].reverse().find(pred);
  return { game, clock, list, inbox, last, all };
}
const readyKill = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);
const toVote = (game, clock) => { game.emergencyButton; clock.advance(game.settings.discussTime * 1000); assert.equal(game.phase, PHASE.MEETING_VOTE); };
function meeting(game, clock, callerId) {
  assert.equal(game.callMeeting('emergency', callerId).ok, true);
  toVote(game, clock);
}

test('장의사 추적: 가장 먼 시체에 화살표 · 조사해야 쿨타임이 돈다', () => {
  const { game, clock, list: [m, u, a, b] } = playing({ roles: ['mafia', 'undertaker', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(a, 45.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: a.id }).ok, true);
  clock.advance(game.settings.killCooldown * 1000 + 1);
  put(m, 30.5, 28.5); put(b, 31.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: b.id }).ok, true);
  put(u, 46.5, 28.5);
  assert.equal(game.useAbility(u.id, { id: 'track' }).ok, true);
  const snap = game.buildSnapshot(u).self;
  assert.equal(snap.pointers.length, 1);
  const far = game.bodies.find((x) => x.playerId === b.id);
  assert.equal(snap.pointers[0].x, Math.round(far.x), '가장 먼 시체');
  assert.deepEqual(snap.waiting, ['track']);
  clock.advance(60000);
  assert.equal(game.useAbility(u.id, { id: 'track' }).reason, 'waiting', '조사 전엔 다시 못 쓴다');
  put(u, far.x / TS + 1, far.y / TS);
  assert.equal(game.useAbility(u.id, { id: 'autopsy', targetId: far.id }).ok, true);
  const s2 = game.buildSnapshot(u).self;
  assert.equal(s2.pointers, undefined, '조사하면 화살표 끝');
  assert.ok(s2.cooldowns.track > 20000, '그때부터 쿨타임');
});

test('장의사 추적: 시체가 없으면 실패하고 쿨타임 없음 · 회의로 시체가 사라지면 쿨타임 시작', () => {
  const { game, clock, list: [m, u, a] } = playing({ roles: ['mafia', 'undertaker', 'citizen', 'citizen', 'citizen', 'citizen'] });
  clock.advance(15001);
  assert.equal(game.useAbility(u.id, { id: 'track' }).ok, false);
  assert.equal(game.buildSnapshot(u).self.cooldowns.track ?? 0, 0);
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(a, 45.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: a.id });
  assert.equal(game.useAbility(u.id, { id: 'track' }).ok, true);
  meeting(game, clock, u.id);
  clock.advance(game.settings.voteTime * 1000 + TIMING.MEETING_RESULT_MS + 10);
  assert.equal(game.phase, PHASE.PLAYING);
  const s = game.buildSnapshot(u).self;
  assert.equal(s.waiting, undefined);
  assert.ok(s.cooldowns.track > 0);
});

test('영매사: 교령하면 3초 동안 유령 위치 화살표', () => {
  const { game, clock, list: [m, med, a] } = playing({ roles: ['mafia', 'medium', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(a, 45.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: a.id });
  assert.equal(game.useAbility(med.id, { id: 'seance' }).ok, true);
  assert.equal(game.buildSnapshot(med).self.pointers.length, 1);
  assert.equal(game.buildSnapshot(med).self.pointers[0].kind, 'ghost');
  clock.advance(3100);
  assert.equal(game.buildSnapshot(med).self.pointers, undefined);
});

test('스토커: 찍은 사람을 계속 가리키고, 죽으면 시체를 가리킨다', () => {
  const { game, clock, list: [m, s, a] } = playing({ roles: ['mafia', 'stalker', 'citizen', 'citizen', 'citizen', 'citizen'] });
  clock.advance(5001);
  put(s, 40.5, 28.5); put(a, 41.5, 28.5);
  assert.equal(game.useAbility(s.id, { id: 'stalk', targetId: a.id }).ok, true);
  put(a, 10.5, 10.5);
  let ptr = game.buildSnapshot(s).self.pointers[0];
  assert.equal(ptr.kind, 'player'); assert.equal(ptr.x, Math.round(a.x));
  readyKill(clock, game);
  put(a, 45.5, 28.5); put(m, 44.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: a.id });
  ptr = game.buildSnapshot(s).self.pointers[0];
  assert.equal(ptr.kind, 'body');
});

test('탐정: 이번 라운드에 죽였는지 · 회의 뒤 초기화 · 마피아에게 투표하면 추리 성공', () => {
  const { game, clock, list: [m, d, a, b], last } = playing({ n: 7, roles: ['mafia', 'detective', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(a, 45.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: a.id });
  put(d, 43.5, 28.5);
  assert.equal(game.useAbility(d.id, { id: 'inspect', targetId: m.id }).ok, true);
  assert.equal(last(d.id, (x) => x.ability === 'inspect').killed, true);
  clock.advance(20001);
  put(b, 42.5, 28.5);
  game.useAbility(d.id, { id: 'inspect', targetId: b.id });
  assert.equal(last(d.id, (x) => x.ability === 'inspect').killed, false);
  meeting(game, clock, d.id);
  game.vote(d.id, m.id);
  clock.advance(game.settings.voteTime * 1000 + 10);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  assert.ok(last(d.id, (x) => x.ability === 'deduce'), '추리 성공 알림');
  assert.equal(m.roundKills, 1);
  clock.advance(TIMING.MEETING_RESULT_MS + 10);
  if (game.phase === PHASE.PLAYING) assert.equal(m.roundKills ?? 0, 0);
});

test('저격수: 투표 중 직업을 맞히면 대상이, 틀리면 저격수가 죽는다 (2발 · 회의마다 한 발)', () => {
  const { game, clock, list: [sn, m2, a, b, c, d, e], all } = playing({ n: 7, settings: { mafiaCount: 2 }, roles: ['sniper', 'mafia', 'detective', 'citizen', 'citizen', 'citizen', 'citizen'] });
  meeting(game, clock, a.id);
  assert.equal(game.useAbility(sn.id, { id: 'snipe', targetId: m2.id, guess: 'mafia' }).reason, 'invalidTarget', '마피아는 못 고른다');
  assert.equal(game.useAbility(sn.id, { id: 'snipe', targetId: a.id, guess: 'detective' }).ok, true);
  assert.equal(a.alive, false);
  assert.deepEqual(all.at(-1), { t: S2C.SNIPE, ok: true, deadId: a.id });
  assert.equal(game.bodies.length, 0, '시체 없음');
  assert.equal(game.buildSnapshot(sn).self.uses.snipe, 1);
  assert.equal(game.useAbility(sn.id, { id: 'snipe', targetId: b.id, guess: 'detective' }).ok, false, '회의마다 한 발');
  assert.equal(b.alive, true);
  clock.advance(game.settings.voteTime * 1000 + 10);
  clock.advance(TIMING.MEETING_RESULT_MS + 10);
  assert.equal(game.phase, PHASE.PLAYING);
  game.emergency.readyAt = 0; // 긴급 공용 쿨타임은 이 테스트와 무관
  meeting(game, clock, c.id);
  const r2 = game.useAbility(sn.id, { id: 'snipe', targetId: b.id, guess: 'detective' }); assert.equal(r2.ok, true, r2.reason);
  assert.equal(sn.alive, false, '틀리면 저격수가 죽는다');
  assert.equal(b.alive, true);
  assert.deepEqual(all.at(-1), { t: S2C.SNIPE, ok: false, deadId: sn.id });
  void c; void d; void e;
});

test('저격수: 토론 중·플레이 중엔 못 쓴다 · 회의 시작 메시지에 마피아가 아닌 직업 목록', () => {
  const { game, list: [sn, , a] } = playing({ n: 7, settings: { mafiaCount: 2 }, roles: ['sniper', 'mafia', 'detective', 'citizen', 'citizen', 'stalker', 'citizen'] });
  assert.equal(game.useAbility(sn.id, { id: 'snipe', targetId: a.id, guess: 'detective' }).reason, 'phase');
  assert.equal(game.callMeeting('emergency', a.id).ok, true);
  assert.equal(game.useAbility(sn.id, { id: 'snipe', targetId: a.id, guess: 'detective' }).reason, 'phase');
  assert.deepEqual(game.guessableRoles().map((r) => r.id).sort(), ['citizen', 'detective', 'stalker']);
});

test('정치인: 한 표가 두 표', () => {
  const { game, clock, list: [m, pol, a, b, c, d] } = playing({ roles: ['mafia', 'politician', 'citizen', 'citizen', 'citizen', 'citizen'] });
  meeting(game, clock, a.id);
  game.vote(pol.id, m.id);
  game.vote(a.id, b.id);
  clock.advance(game.settings.voteTime * 1000 + 10);
  assert.equal(game.meeting.outcome.ejectedId, m.id);
  void c; void d;
});

test('중립이 추방되면 직업 이름까지 공개', () => {
  const { game, list: [, psy] } = playing({ roles: ['mafia', 'psycho', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const out = publicResult(game, { outcome: { ejectedId: psy.id, reason: 'majority', tally: {}, skip: 0, voteMap: {} }, ejected: psy });
  assert.equal(out.ejectedRoleName, '사이코패스');
  assert.equal(out.ejectedMafia, false);
});

test('폭탄: 심고 15초 고정 · 넘기면 남은 시간을 그대로 이어받음 · 카운트다운은 5초부터', () => {
  const { game, clock, list: [bo, a, b] } = playing({ roles: ['bomber', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(bo, 44.5, 28.5); put(a, 45.5, 28.5); put(b, 46.5, 28.5);
  assert.equal(game.useAbility(bo.id, { id: 'bomb', targetId: a.id }).ok, true);
  const bomb = game.bombs[0];
  assert.equal(bomb.explodeAt - game.now(), BOMB.FUSE_MS, '심은 순간부터 15초');
  clock.advance(bomb.explodeAt - game.now() - 4000); // 4초 남았을 때 넘긴다
  const before = bomb.explodeAt;
  assert.equal(game.passBomb(a.id, b.id).ok, true);
  assert.equal(bomb.explodeAt, before, '넘겨도 터지는 시각은 그대로');
  const left = game.buildSnapshot(b).self.bomb.leftMs;
  assert.ok(left <= 4000 && left > 3900, `받자마자 남은 4초를 이어받아 카운트다운 (${left})`);
});
