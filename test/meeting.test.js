// 5단계: 신고 · 긴급 버튼 · 회의 상태머신 · 투표 집계 · 채팅 분리 · 추방 · 승패 · 통계 · 능력 phases
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { Lobby } from '../server/lobby.js';
import { registerRole, unregisterRole, validateRoleDef } from '../server/roles/index.js';
import { tallyVotes } from '../server/systems/vote.js';
import examplePolice from '../server/roles/_example_police.js';
import { fakeClock, quietLog, seededRand, setupRoom } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing({ n = 6, settings = {}, roles, timeScale } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(3), log: quietLog(), timeScale,
  });
  const events = [];
  for (const ev of ['meetingStart', 'voteStatus', 'meetingResult', 'death']) game.on(ev, (d) => events.push({ ev, ...d }));
  game.start();
  const list = game.playerList();
  const want = roles ?? ['mafia', ...Array(n - 1).fill('citizen')];
  list.forEach((p, i) => { p.roleId = want[i]; });
  // 배정을 바꿨으니 능력 쿨타임도 다시 (initAbilityCooldowns는 PLAYING 진입 때)
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  return { game, clock, list, events };
}
const readyKill = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);
const toVote = (game, clock) => clock.advance(game.settings.discussTime * 1000);

/* ───────── 투표 집계 (순수) ───────── */

test('집계: 단독 최다 + 스킵보다 많아야 추방', () => {
  const alive = ['a', 'b', 'c', 'd', 'e'];
  const r = tallyVotes({ votes: { a: 'c', b: 'c', d: 'skip', e: 'b' }, aliveIds: alive });
  assert.equal(r.ejectedId, 'c'); assert.equal(r.reason, 'majority');
  assert.deepEqual(r.voteMap, { a: 'c', b: 'c', d: 'skip', e: 'b' });
});

test('집계: 동률 → 아무도 / 스킵과 같으면 → 아무도 / 무투표 → none', () => {
  const alive = ['a', 'b', 'c', 'd'];
  assert.equal(tallyVotes({ votes: { a: 'c', b: 'd' }, aliveIds: alive }).reason, 'tie');
  assert.equal(tallyVotes({ votes: { a: 'c', b: 'skip' }, aliveIds: alive }).reason, 'skip');
  assert.equal(tallyVotes({ votes: { a: 'skip', b: 'skip', c: 'd' }, aliveIds: alive }).reason, 'skip');
  const none = tallyVotes({ votes: {}, aliveIds: alive });
  assert.equal(none.reason, 'none'); assert.equal(none.ejectedId, null);
});

test('집계: 기권(미투표)은 제외 · 죽은 사람 표/죽은 대상 무시 · voteWeight 반영', () => {
  const alive = ['a', 'b', 'c'];
  const r = tallyVotes({ votes: { a: 'b', x: 'c', c: 'dead' }, aliveIds: alive });
  assert.equal(r.ejectedId, 'b');
  assert.deepEqual(r.tally, { b: 1 });
  // 가중치 2인 사람 한 명 vs 1인 두 명 → 동률
  const w = tallyVotes({ votes: { a: 'b', b: 'c', c: 'c' }, weights: { a: 2 }, aliveIds: alive });
  assert.equal(w.reason, 'tie');
  const w3 = tallyVotes({ votes: { a: 'b', b: 'c', c: 'c' }, weights: { a: 3 }, aliveIds: alive });
  assert.equal(w3.ejectedId, 'b');
});

/* ───────── 트리거 ───────── */

test('신고: 거리 · 벽 · 사망자 · 페이즈 검증, 긴급 쿨타임과 무관', () => {
  const { game, clock, list: [m, c, c2] } = playing();
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  // 시체 없는 곳
  put(c2, 20.5, 9.5);
  assert.equal(game.report(c2.id).reason, 'range');
  // 사망자
  assert.equal(game.report(c.id).reason, 'dead');
  // 범위 안 (긴급 초기 쿨타임 중이어도 OK)
  const body = game.bodies[0];
  c2.x = body.x + TS; c2.y = body.y;
  assert.equal(game.report(c2.id).ok, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  assert.equal(game.meeting.cause, 'report');
  assert.equal(game.meeting.bodyId, body.id);
  // 두 번째 요청은 페이즈 때문에 거부 (경쟁 조건)
  assert.equal(game.report(m.id).reason, 'phase');
  assert.equal(game.emergencyButton(m.id).reason, 'phase');
});

test('긴급 버튼: 거리 · 초기 쿨타임 · 유령 불가', () => {
  const { game, clock, list: [, c, c2] } = playing({ settings: { emergencyInitialCooldown: 10 } });
  const e = game.map.emergency;
  put(c, 30.5, 28.5);
  assert.equal(game.emergencyButton(c.id).reason, 'range');
  put(c, e.x - 2.5, e.y);
  const r = game.emergencyButton(c.id);
  assert.equal(r.reason, 'cooldown'); assert.ok(r.remainingMs > 0 && r.remainingMs <= 10000);
  clock.advance(10001);
  c2.alive = false; put(c2, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c2.id).reason, 'dead');
  assert.equal(game.emergencyButton(c.id).ok, true);
  assert.equal(game.meeting.cause, 'emergency');
  assert.equal(game.meeting.callerId, c.id);
});

/* ───────── 상태머신 ───────── */

test('회의 흐름: DISCUSS → VOTE → (전원 투표 2초) → RESULT → 7초 → PLAYING, 시체 정리 · 킬 쿨타임 · 긴급 쿨타임', () => {
  const { game, clock, list, events } = playing({ n: 6 });
  const [m, c, c2] = list;
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: c.id });
  c2.x = game.bodies[0].x; c2.y = game.bodies[0].y;
  game.report(c2.id);
  assert.ok(events.some((e) => e.ev === 'meetingStart'));
  // 토론 중엔 투표 불가
  assert.equal(game.vote(c2.id, m.id).reason, 'phase');
  toVote(game, clock);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  // 유령 투표 불가 · 잘못된 대상 · 중복
  assert.equal(game.vote(c.id, m.id).reason, 'dead');
  assert.equal(game.vote(c2.id, c.id).reason, 'badTarget');
  assert.equal(game.vote(c2.id, m.id).ok, true);
  assert.equal(game.vote(c2.id, 'skip').reason, 'already');
  // voteStatus는 누가 했는지만
  const vs = events.filter((e) => e.ev === 'voteStatus').at(-1);
  assert.deepEqual(vs.votedIds, [c2.id]);
  assert.equal(JSON.stringify(vs).includes(m.id), false);
  // 나머지 산 사람 전원 투표 (자기 자신도 허용)
  for (const p of list) if (p.alive && p !== c2) assert.equal(game.vote(p.id, p === m ? m.id : m.id).ok, true);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  clock.advance(TIMING.VOTE_EARLY_END_MS);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  const res = events.find((e) => e.ev === 'meetingResult').result;
  assert.equal(res.ejectedId, m.id);
  assert.equal(m.alive, false);
  assert.equal(game.bodies.length, 1, '추방은 시체를 만들지 않는다');
  // 마피아 0명 → 결과를 보여 준 뒤 GAME_OVER
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'citizen');
});

test('회의 후 PLAYING 복귀: 시체 제거 · 허브 복귀 · 킬 쿨타임 리셋 · 긴급 쿨타임 시작', () => {
  const { game, clock, list } = playing({ n: 7, settings: { mafiaCount: 2 }, roles: ['mafia', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [m, , c, c2] = list;
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: c.id });
  c2.x = game.bodies[0].x; c2.y = game.bodies[0].y;
  game.report(c2.id);
  toVote(game, clock);
  clock.advance(game.settings.voteTime * 1000); // 아무도 투표 안 함 → none
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  assert.equal(game.meeting.outcome.reason, 'none');
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(game.bodies.length, 0);
  assert.ok(Math.abs(m.x / TS - 50) < 6 && Math.abs(m.y / TS - 30) < 6, '허브 근처로 복귀');
  const now = game.now();
  assert.equal(m.cooldowns.kill - now, game.settings.killCooldown * 1000);
  assert.equal(game.emergencyButton(c2.id).ok, false);
});

test('discussTime 0 → 바로 투표', () => {
  const { game, clock, list: [, c] } = playing({ settings: { discussTime: 0, emergencyInitialCooldown: 0 } });
  const e = game.map.emergency;
  put(c, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c.id).ok, true);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  clock.advance(1);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
});

test('투표 중 연결 끊김: 남은 사람이 다 투표했으면 멈추지 않는다', () => {
  const { game, clock, list } = playing({ n: 5, settings: { emergencyInitialCooldown: 0 } });
  const e = game.map.emergency;
  put(list[1], e.x - 2.5, e.y);
  game.emergencyButton(list[1].id);
  toVote(game, clock);
  for (const p of list.slice(0, 4)) game.vote(p.id, 'skip');
  assert.equal(game.meeting.earlyEnd, false);
  game.removePlayer(list[4].id);
  assert.equal(game.meeting.earlyEnd, true);
  clock.advance(TIMING.VOTE_EARLY_END_MS);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  assert.equal(game.meeting.outcome.reason, 'skip');
});

test('회의 시작: 미션 세션 강제 종료 · 이동 입력 버림 · 벤트에서 나옴', () => {
  const { game, clock, list: [m, c] } = playing({ settings: { emergencyInitialCooldown: 0 } });
  const v = game.map.vents[0];
  put(m, v.x, v.y);
  clock.advance(1000);
  assert.equal(game.vent(m.id, { action: 'enter' }).ok, true);
  c.inputQueue.push({ seq: 1, dx: 1, dy: 0 });
  const e = game.map.emergency;
  put(c, e.x - 2.5, e.y);
  game.emergencyButton(c.id);
  assert.equal(m.vent, null);
  assert.equal(c.inputQueue.length, 0);
});

test('추방 직업 공개 / 비공개 · 익명 투표면 voteMap 없음', () => {
  for (const [reveal, anon] of [[true, false], [false, true]]) {
    const { game, clock, list, events } = playing({ n: 7, settings: { mafiaCount: 2, emergencyInitialCooldown: 0, revealRoleOnEject: reveal, anonymousVotes: anon }, roles: ['mafia', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
    const e = game.map.emergency;
    put(list[2], e.x - 2.5, e.y);
    game.emergencyButton(list[2].id);
    toVote(game, clock);
    for (const p of list) game.vote(p.id, list[0].id);
    clock.advance(TIMING.VOTE_EARLY_END_MS);
    const r = events.find((x) => x.ev === 'meetingResult').result;
    assert.equal(r.ejectedId, list[0].id);
    if (reveal) { assert.equal(r.ejectedMafia, true); assert.equal(r.mafiaLeft, 1); assert.equal('ejectedRole' in r, false); }
    else { assert.equal(r.roleHidden, true); assert.equal(r.ejectedMafia, undefined); assert.equal(r.mafiaLeft, undefined); }
    assert.equal('voteMap' in r, !anon);
    clock.advance(TIMING.MEETING_RESULT_MS);
    assert.equal(game.phase, PHASE.PLAYING, '마피아 1명 남음 → 계속');
  }
});

test('MAFIA_TIME_SCALE: 페이즈 타이머·쿨타임이 배속', () => {
  const clock = fakeClock(0);
  const game = new Game({ players: Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })), settings: { ...DEFAULT_SETTINGS, roleDetail: true, roleDetail: true }, clock, rand: seededRand(1), log: quietLog(), timeScale: 10 });
  game.start();
  clock.advance(START / 10);
  assert.equal(game.phase, PHASE.PLAYING);
});

/* ───────── 직업: 캐나다 거위 · 기계공 · 자경단 ───────── */

test('캐나다 거위: 킬로 죽으면 죽인 사람이 즉시 신고 (회의 호출자 = 킬러)', () => {
  const { game, clock, list: [m, g] } = playing({ roles: ['mafia', 'goose', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(g, 47.5, 28.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: g.id }).ok, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  assert.equal(game.meeting.cause, 'report');
  assert.equal(game.meeting.callerId, m.id);
  assert.equal(game.meeting.bodyPlayerId, g.id);
});

test('캐나다 거위: 추방으로 죽으면 아무 일 없음 · 킬로 게임이 끝나면 신고 안 함', () => {
  const { game, clock, list: [m, g, c] } = playing({ n: 4, roles: ['mafia', 'goose', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(g, 47.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: g.id }); // 3명 남음(마피아1:시민2) → 회의
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  toVote(game, clock);
  clock.advance(game.settings.voteTime * 1000);
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  clock.advance(game.settings.killCooldown * 1000 + 1); // 회의 뒤엔 일반 킬 쿨타임
  // 두 번째 킬은 패리티로 즉시 마피아 승 — 거위 아니어도 신고 시도 없이 끝
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: c.id });
  assert.equal(game.phase, PHASE.GAME_OVER);
});

test('기계공·마피아만 벤트 사용 · 연결된 벤트로만 이동 · 벤트 안에선 안 보이고 못 움직임', () => {
  const { game, clock, list: [m, mech, c] } = playing({ roles: ['mafia', 'mechanic', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [v0] = game.map.vents;
  clock.advance(1000);
  put(c, v0.x, v0.y);
  assert.equal(game.vent(c.id, { action: 'enter' }).reason, 'cannotVent');
  put(mech, v0.x, v0.y);
  assert.equal(game.vent(mech.id, { action: 'enter' }).ok, true);
  assert.equal(mech.vent, v0.id);
  assert.equal(game.vent(mech.id, { action: 'move', ventId: v0.links[0] }).reason, 'tooFast');
  clock.advance(400);
  const far = game.map.vents.find((v) => v.id !== v0.id && !v0.links.includes(v.id));
  assert.equal(game.vent(mech.id, { action: 'move', ventId: far.id }).reason, 'notLinked');
  assert.equal(game.vent(mech.id, { action: 'move', ventId: v0.links[0] }).ok, true);
  const v1 = game.map.vents.find((v) => v.id === v0.links[0]);
  assert.equal(mech.x, v1.x * TS);
  // 이동 입력 무시
  mech.inputQueue.push({ seq: 99, dx: 1, dy: 0 });
  const x0 = mech.x;
  clock.advance(100);
  assert.equal(mech.x, x0);
  // 같은 곳에 있는 시민 스냅샷에 안 보임
  put(c, v1.x + 0.5, v1.y);
  const snap = game.buildSnapshot(c);
  assert.equal(snap.others.some((o) => o.id === mech.id), false);
  assert.equal(game.buildSnapshot(mech).self.vent, v1.id);
  // 벤트 안에선 미션·신고 불가, 나오기
  assert.equal(game.report(mech.id).reason, 'vent');
  clock.advance(400);
  assert.equal(game.vent(mech.id, { action: 'exit' }).ok, true);
  assert.equal(mech.vent, null);
  assert.ok(game.buildSnapshot(c).others.some((o) => o.id === mech.id));
  // 멀리서는 못 들어감
  clock.advance(400);
  put(m, 46.5, 28.5);
  assert.equal(game.vent(m.id, { action: 'enter' }).reason, 'range');
});

test('벤트 안 마피아는 킬 불가, 벤트 안 사람은 킬 대상도 아님', () => {
  const { game, clock, list: [m, mech] } = playing({ settings: { mafiaCount: 1 }, roles: ['mafia', 'mechanic', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  const [v0] = game.map.vents;
  put(mech, v0.x, v0.y);
  game.vent(mech.id, { action: 'enter' });
  put(m, v0.x + 0.8, v0.y);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: mech.id }).ok, false);
  assert.equal(mech.alive, true);
});

test('보안관: 쿨타임마다 사격 · 마피아를 쏘면 살고 · 시민을 쏘면 함께 죽는다', () => {
  const { game, clock, list: [m, v, c, c2, m2] } = playing({ n: 7, settings: { mafiaCount: 2 }, roles: ['mafia', 'vigilante', 'citizen', 'citizen', 'mafia', 'citizen', 'citizen'] });
  readyKill(clock, game);
  assert.deepEqual(game.buildSnapshot(v).self.uses, {}, '횟수 제한 없음');
  put(v, 46.5, 28.5); put(m2, 47.5, 28.5);
  assert.equal(game.useAbility(v.id, { id: 'kill', targetId: m2.id }).ok, true);
  assert.equal(m2.alive, false);
  assert.equal(v.alive, true, '마피아를 쏘면 산다');
  assert.ok(game.buildSnapshot(v).self.cooldowns.kill > 0, '쿨타임');
  clock.advance(game.settings.killCooldown * 1000 + 1);
  put(c2, 47.5, 29.5);
  assert.equal(game.useAbility(v.id, { id: 'kill', targetId: c2.id }).ok, true);
  assert.equal(c2.alive, false);
  assert.equal(v.alive, false, '시민을 쏘면 나도 죽는다');
  assert.equal(c.alive, true);
  // 마피아의 킬은 횟수 제한 없음
  assert.deepEqual(game.buildSnapshot(m).self.uses, {});
});

test('직업 인원 설정: 마피아 → 설정된 직업 → 나머지 일반 시민', async () => {
  const { assignRoles } = await import('../server/roles/index.js');
  const players = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
  const settings = { ...DEFAULT_SETTINGS, roleDetail: true, mafiaCount: 2, roleGoose: 1, roleMechanic: 2, roleVigilante: 1 };
  const ids = [...assignRoles(players, settings, { rand: seededRand(5) }).values()];
  const count = (id) => ids.filter((r) => r === id).length;
  assert.equal(count('mafia'), 2);
  assert.equal(count('goose'), 1);
  assert.equal(count('mechanic'), 2);
  assert.equal(count('vigilante'), 1);
  assert.equal(count('citizen'), 2);
});

/* ───────── 능력 phases (경찰 예시) ───────── */

test('phases: 회의 전용 능력은 회의 중에만 · anyAlivePlayer 대상 · 1회', () => {
  const police = { ...examplePolice, id: 'policeT' };
  assert.doesNotThrow(() => validateRoleDef(police));
  registerRole(police, { test: true });
  try {
    const { game, list: [m, p, c] } = playing({ settings: { emergencyInitialCooldown: 0 }, roles: ['mafia', 'policeT', 'citizen', 'citizen', 'citizen', 'citizen'] });
    const aid = police.abilities[0].id;
    assert.equal(game.useAbility(p.id, { id: aid, targetId: m.id }).reason, 'phase');
    const e = game.map.emergency;
    put(c, e.x - 2.5, e.y);
    game.emergencyButton(c.id);
    const r = game.useAbility(p.id, { id: aid, targetId: m.id });
    assert.equal(r.ok, true);
    assert.equal(game.useAbility(p.id, { id: aid, targetId: c.id }).reason, 'noUses');
    // 마피아 킬은 회의 중 불가
    assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).reason, 'phase');
  } finally {
    unregisterRole('policeT');
  }
});

/* ───────── 통계 ───────── */

test('통계: kills / missionsDone (가짜 미션 제외)', () => {
  const { game, clock, list: [m, c] } = playing();
  readyKill(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: c.id });
  assert.equal(m.stats.kills, 1);
  assert.deepEqual(c.stats, { kills: 0, missionsDone: 0 });
});

/* ───────── 로비: 메시지 · 채팅 분리 ───────── */

function lobbyMeeting(n = 5) {
  const ctx = setupRoom(Lobby, n);
  const { lobby, room, host } = ctx;
  lobby.handle(host, { t: 'setSettings', settings: { emergencyInitialCooldown: 0, mafiaCount: 1 } });
  lobby.handle(host, { t: 'startGame' });
  ctx.clock.advance(START);
  const game = room.game;
  return { ...ctx, game };
}

test('로비: emergency 거부 → emergencyDenied{reason, remainingMs}, 성공 → 수신자별 meetingStart', () => {
  const { lobby, game, clients, room } = lobbyMeeting();
  const [c0] = clients;
  const p0 = game.getPlayer(c0.id);
  put(p0, 30.5, 28.5);
  lobby.handle(c0, { t: 'emergency' });
  assert.equal(c0.last(S2C.EMERGENCY_DENIED).reason, 'range');
  const e = game.map.emergency;
  put(p0, e.x - 2.5, e.y);
  lobby.handle(c0, { t: 'emergency' });
  assert.equal(room.phase, PHASE.MEETING_DISCUSS);
  for (const c of clients) {
    const ms = c.last(S2C.MEETING_START);
    assert.equal(ms.kind, 'emergency');
    assert.equal(ms.players.length, clients.length);
    assert.equal(ms.canVote, true);
    // 자기 직업 외에는 마피아 동료만 보인다 (시민에게 남의 직업 없음)
    const me = game.getPlayer(c.id);
    if (game.getRoleOf(me).team === 'citizen') assert.equal(ms.players.filter((x) => x.role).length, 1);
  }
});

test('로비: 신고 거부 → reportDenied', () => {
  const { lobby, clients } = lobbyMeeting();
  lobby.handle(clients[1], { t: 'report' });
  assert.equal(clients[1].last(S2C.REPORT_DENIED).reason, 'range');
});

test('로비 채팅: PLAYING 불가 · 회의 중 산 사람 → 전원, 유령 → 유령만', () => {
  const { lobby, game, clients, clock } = lobbyMeeting(6);
  const [c0, c1, c2] = clients;
  lobby.handle(c1, { t: 'chat', text: '안녕' });
  assert.ok(c1.last('error'));
  const ghost = game.getPlayer(c2.id);
  ghost.alive = false;
  const e = game.map.emergency;
  put(game.getPlayer(c0.id), e.x - 2.5, e.y);
  lobby.handle(c0, { t: 'emergency' });
  for (const c of clients) c.clear();
  lobby.handle(c1, { t: 'chat', text: '<b>누구야</b>' });
  for (const c of clients) {
    const msg = c.last(S2C.CHAT_MSG);
    assert.ok(msg, '산 사람 말은 모두에게');
    assert.equal(msg.messages[0].channel, 'alive');
  }
  for (const c of clients) c.clear();
  clock.advance(1001);
  lobby.handle(c2, { t: 'chat', text: '나 죽었어' });
  for (const c of clients) {
    const got = c.last(S2C.CHAT_MSG);
    if (game.getPlayer(c.id).alive) assert.equal(got, undefined, '산 사람은 유령 말을 못 받는다');
    else assert.equal(got.messages[0].channel, 'ghost');
  }
  // 레이트리밋 1초
  lobby.handle(c2, { t: 'chat', text: '또' });
  assert.ok(c2.last('error'));
});

test('로비: 투표 → voteStatus(누가 했는지만) → meetingResult · gameOver 통계', () => {
  const { lobby, game, clients, clock } = lobbyMeeting(5);
  const e = game.map.emergency;
  put(game.getPlayer(clients[0].id), e.x - 2.5, e.y);
  lobby.handle(clients[0], { t: 'emergency' });
  clock.advance(game.settings.discussTime * 1000);
  const mafia = game.playerList().find((p) => game.getRoleOf(p).team === 'mafia');
  for (const c of clients) lobby.handle(c, { t: 'vote', target: mafia.id });
  const vs = clients[0].last(S2C.VOTE_STATUS);
  assert.equal(vs.votedIds.length, clients.length);
  clock.advance(TIMING.VOTE_EARLY_END_MS);
  const res = clients[1].last(S2C.MEETING_RESULT);
  assert.equal(res.ejectedId, mafia.id);
  clock.advance(TIMING.MEETING_RESULT_MS);
  const go = clients[1].last(S2C.GAME_OVER);
  assert.equal(go.winner, 'citizen');
  assert.ok(go.players.every((p) => p.stats && typeof p.stats.kills === 'number'));
  assert.ok(go.reasonText.length > 0);
});

/* ───────── 회귀: 예전 버그가 다시 생기지 않게 ───────── */

test('회귀: 스폰 지점은 모두 서로 다르고 통과 가능한 칸', () => {
  const { game } = playing({ n: 10 });
  const seen = new Set();
  for (const s of game.map.spawns) {
    const k = `${s.x},${s.y}`;
    assert.equal(seen.has(k), false, `스폰 중복 ${k}`);
    seen.add(k);
    assert.equal(game.grid.solid[Math.floor(s.x) + Math.floor(s.y) * game.grid.width], 0, `스폰 ${k}가 막힘`);
  }
  // 게임 시작 위치끼리 겹치지 않음
  const pts = game.playerList().map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  assert.equal(new Set(pts).size, pts.length);
});

/* ───────── 토론 건너뛰기 ───────── */

test('토론 건너뛰기: 산 사람 - 1명이 누르면 바로 투표 · 취소 가능 · 유령/투표 중 불가', () => {
  const { game, list, events } = playing({ n: 6, settings: { emergencyInitialCooldown: 0 } });
  game.on('discussSkip', (d) => events.push({ ev: 'discussSkip', ...d }));
  list[5].alive = false; // 산 사람 5명 → 4명 필요
  const e = game.map.emergency;
  put(list[0], e.x - 2.5, e.y);
  game.emergencyButton(list[0].id);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  assert.equal(game.skipDiscuss(list[5].id, true).reason, 'dead');
  for (const p of list.slice(0, 3)) assert.equal(game.skipDiscuss(p.id, true).ok, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  const last = events.filter((x) => x.ev === 'discussSkip').at(-1);
  assert.deepEqual([last.ids.length, last.needed], [3, 4]);
  // 취소했다가 다시
  game.skipDiscuss(list[2].id, false);
  assert.equal(events.filter((x) => x.ev === 'discussSkip').at(-1).ids.length, 2);
  game.skipDiscuss(list[2].id, true);
  game.skipDiscuss(list[3].id, true);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  assert.equal(game.skipDiscuss(list[4].id, true).reason, 'phase');
  // 투표 시간은 처음부터 온전히
  assert.equal(game.timer.endsAt - game.now(), game.settings.voteTime * 1000);
});

test('토론 건너뛰기: 누르지 않은 사람이 나가 필요한 수가 줄면 바로 투표', () => {
  const { game, list } = playing({ n: 5, settings: { emergencyInitialCooldown: 0 } });
  const e = game.map.emergency;
  put(list[0], e.x - 2.5, e.y);
  game.emergencyButton(list[0].id); // 5명 → 4명 필요
  for (const p of list.slice(0, 3)) game.skipDiscuss(p.id, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  game.removePlayer(list[4].id); // 4명 → 3명 필요
  assert.equal(game.phase, PHASE.MEETING_VOTE);
});

test('로비: skipDiscuss → 모두에게 discussSkip, meetingStart에 skipNeeded', () => {
  const { lobby, game, clients } = lobbyMeeting(5);
  const e = game.map.emergency;
  put(game.getPlayer(clients[0].id), e.x - 2.5, e.y);
  lobby.handle(clients[0], { t: 'emergency' });
  assert.equal(clients[1].last(S2C.MEETING_START).skipNeeded, 4);
  lobby.handle(clients[1], { t: 'skipDiscuss', on: true });
  assert.deepEqual(clients[3].last(S2C.DISCUSS_SKIP), { t: S2C.DISCUSS_SKIP, ids: [clients[1].id], needed: 4 });
});

test('회의 동안 능력 쿨타임이 흐르지 않는다 (킬 외 능력은 남은 시간 그대로)', () => {
  const { game, clock, list } = playing({ settings: { emergencyInitialCooldown: 0 } });
  const c = list[1];
  c.cooldowns.test = game.now() + 20000; // 20초 남은 가상 능력
  const e = game.map.emergency;
  put(c, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c.id).ok, true);
  clock.advance(5000);
  assert.equal(game.buildSnapshot(c).self.cooldowns.test, 20000, '회의 중 스냅샷 남은 시간 고정');
  clock.advance(game.settings.discussTime * 1000 - 5000);
  clock.advance(game.settings.voteTime * 1000 + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(c.cooldowns.test - game.now(), 20000, '회의가 끝나도 남은 시간 그대로');
});

test('기계공 벤트: Q 스킬(nearbyVent) · 체류 10초 뒤 강제로 나옴 · 나온 뒤 15초 쿨타임 · 마피아는 제한 없음', () => {
  const { game, clock, list: [m, mech] } = playing({ roles: ['mafia', 'mechanic', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [v0] = game.map.vents;
  clock.advance(1000);
  put(mech, v0.x, v0.y);
  assert.equal(game.useAbility(mech.id, { id: 'vent', targetId: v0.id }).ok, true);
  assert.equal(mech.vent, v0.id);
  const s1 = game.buildSnapshot(mech).self;
  assert.ok(s1.ventLeft > 9000 && s1.ventTotal === 10000);
  // 벤트 사이 이동으로는 시간이 초기화되지 않는다
  clock.advance(5000);
  assert.equal(game.vent(mech.id, { action: 'move', ventId: v0.links[0] }).ok, true);
  clock.advance(5100);
  assert.equal(mech.vent, null, '10초가 지나면 강제로 나온다');
  assert.ok(game.ventFx.some((f) => f.kind === 'exit' && f.id === mech.id));
  assert.equal(game.buildSnapshot(mech).self.ventLeft, undefined);
  // 15초 쿨타임: 스킬·E 둘 다 막힌다
  const v1 = game.map.vents.find((v) => v.id === v0.links[0]);
  clock.advance(400);
  assert.equal(game.vent(mech.id, { action: 'enter' }).reason, 'cooldown');
  assert.equal(game.useAbility(mech.id, { id: 'vent', targetId: v1.id }).reason, 'cooldown');
  assert.ok(game.buildSnapshot(mech).self.cooldowns.vent > 14000);
  clock.advance(14700);
  assert.equal(game.vent(mech.id, { action: 'enter' }).ok, true);
  // 스스로 나와도 쿨타임
  clock.advance(400);
  assert.equal(game.vent(mech.id, { action: 'exit' }).ok, true);
  clock.advance(400);
  assert.equal(game.vent(mech.id, { action: 'enter' }).reason, 'cooldown');
  // 마피아: 체류 제한·쿨타임 없음
  put(m, v0.x, v0.y);
  assert.equal(game.vent(m.id, { action: 'enter' }).ok, true);
  clock.advance(20000);
  assert.equal(m.vent, v0.id);
  assert.equal(game.buildSnapshot(m).self.ventLeft, undefined);
  clock.advance(400);
  assert.equal(game.vent(m.id, { action: 'exit' }).ok, true);
  clock.advance(400);
  assert.equal(game.vent(m.id, { action: 'enter' }).ok, true);
});

test('긴급 회의 횟수: 사람마다 emergencyPerPlayer번까지 · 다 쓰면 limit · 시체 신고·다른 사람은 그대로', () => {
  const { game, clock, list: [, c, c2] } = playing({ n: 6, settings: { emergencyPerPlayer: 2, emergencyInitialCooldown: 0, emergencyCooldown: 10, discussTime: 0 } });
  const e = game.map.emergency;
  const backToPlay = () => { for (let i = 0; i < 400 && game.phase !== PHASE.PLAYING; i++) clock.advance(1000); assert.equal(game.phase, PHASE.PLAYING); clock.advance(11000); };
  const snapLeft = (p) => game.buildSnapshot(p).self.emergencyLeft;
  assert.equal(snapLeft(c), 2);
  for (let k = 0; k < 2; k++) {
    put(c, e.x - 2.5, e.y);
    assert.equal(game.emergencyButton(c.id).ok, true, `${k + 1}번째`);
    backToPlay();
  }
  assert.equal(snapLeft(c), 0);
  put(c, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c.id).reason, 'limit');
  put(c2, e.x + 2.5, e.y);
  assert.equal(game.emergencyButton(c2.id).ok, true); // 다른 사람은 자기 횟수대로
});

test('긴급 회의 횟수 0 = 무제한 (스냅샷에 emergencyLeft 없음)', () => {
  const { game, list: [, c] } = playing({ settings: { emergencyPerPlayer: 0 } });
  assert.equal('emergencyLeft' in game.buildSnapshot(c).self, false);
});

test('아옵이 추방되면 직업 이름 공개(revealNameOnEject) · 마피아·시민은 이름 없음', () => {
  const { game, clock, list, events } = playing({ n: 7, settings: { mafiaCount: 2, emergencyInitialCooldown: 0 }, roles: ['mafia', 'mafia', 'aop', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const e = game.map.emergency;
  put(list[3], e.x - 2.5, e.y);
  game.emergencyButton(list[3].id);
  toVote(game, clock);
  for (const p of list) game.vote(p.id, list[2].id);
  clock.advance(TIMING.VOTE_EARLY_END_MS);
  const r = events.find((x) => x.ev === 'meetingResult').result;
  assert.equal(r.ejectedId, list[2].id);
  assert.equal(r.ejectedRoleName, '아옵');
  assert.equal(r.ejectedMafia, false);
});
