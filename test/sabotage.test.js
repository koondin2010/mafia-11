// 사보타주: 위기(전력·산소) 시작·공용 쿨타임·수리·시간 초과 승리·회의 뒤 재개 · 문(문마다 쿨타임·충돌·시야·밀어내기·재개방)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C, SABOTAGE } from '../shared/constants.js';
import { hasLineOfSight, isSolidTile } from '../shared/physics.js';
import { Game } from '../server/game.js';
import { getMissionType } from '../server/missions/index.js';
import { fakeClock, quietLog, seededRand, answerFor, answerWaitMs } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(9), log: quietLog(),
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
  const answer = answerFor(pz.type, pz.puzzle);
  clock.advance(answerWaitMs(answer, getMissionType(def.type).minMs(def.params)));
  return game.submitMission(p.id, { answer });
}

test('위기: 초기 대기 · 마피아만 · 한 번에 하나 · 긴급 버튼 불가 · 수리하면 끝 + 공용 쿨타임', () => {
  const { game, clock, list: [m, c, c2], last } = playing({ settings: { emergencyInitialCooldown: 0 } });
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'cooldown');
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(c.id, { kind: 'power' }).reason, 'role');
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).ok, true);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).reason, 'active');
  const snap = game.buildSnapshot(c);
  assert.equal(snap.sabotage.kind, 'power');
  assert.equal(snap.sabotageReadyMs, undefined, '시민 스냅샷엔 쿨타임 정보 없음');
  assert.ok(game.buildSnapshot(m).sabotageReadyMs !== undefined);
  assert.equal(snap.sabotage.leftMs, undefined, '정전은 제한 시간이 없다');
  assert.equal(snap.blackout, SABOTAGE.BLACKOUT_VISION, '시민 시야가 줄어든다');
  assert.equal(game.buildSnapshot(m).blackout, undefined, '마피아 시야는 그대로');
  assert.equal(solveFix(game, clock, c, 'power', last).ok, true);
  assert.equal(game.buildSnapshot(c).blackout, undefined, '발전기를 켜면 시야가 돌아온다');
  assert.equal(game.sabotage.crisis, null);
  assert.equal(game.buildSnapshot(c).sabotage, undefined);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).reason, 'cooldown');
  clock.advance(game.settings.sabotageCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, true);
  const e = game.map.emergency;
  c2.x = (e.x - 2.5) * TS; c2.y = e.y * TS;
  assert.equal(game.emergencyButton(c2.id).reason, 'sabotage', '산소 위기 중엔 긴급 버튼 불가');
  assert.equal(solveFix(game, clock, c, 'oxygen', last).ok, true);
});

test('정전: 시간이 흘러도 끝나지 않음 · 시야 하한 · 긴급 버튼 불가 · 회의를 지나도 그대로', () => {
  const { game, clock, list: [m, c, c2], last } = playing({ settings: { emergencyInitialCooldown: 0 } });
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).ok, true);
  clock.advance(game.settings.sabotageTime * 1000 * 3);
  assert.equal(game.phase, PHASE.PLAYING, '정전으로는 지지 않는다');
  // 시야: 줄어든 반경 밖(하지만 원래 반경 안)에 선 사람은 안 보인다
  const r0 = game.settings.visionCrew;
  const near = Math.max(SABOTAGE.BLACKOUT_MIN_TILES, r0 * SABOTAGE.BLACKOUT_VISION);
  c.x = 44.5 * TS; c.y = 28.5 * TS; c2.x = c.x + (near + 1) * TS; c2.y = c.y;
  assert.ok(near + 1 < r0);
  assert.equal(game.buildSnapshot(c).others.some((o) => o.id === c2.id), false);
  m.x = c.x - (near + 1) * TS; m.y = c.y;
  assert.equal(game.buildSnapshot(m).others.some((o) => o.id === c.id), true, '마피아는 멀리서도 본다');
  const e = game.map.emergency;
  c2.x = (e.x - 2.5) * TS; c2.y = e.y * TS;
  assert.equal(game.emergencyButton(c2.id).reason, 'sabotage', '정전 중에도 긴급 버튼 불가');
  assert.equal(game.forceReport(c2.id).ok, true, '신고 회의는 열린다');
  assert.equal(game.sabotage.crisis.kind, 'power', '회의 중에도 정전 유지');
  clock.advance((game.settings.discussTime + game.settings.voteTime) * 1000 + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(game.buildSnapshot(c).blackout, SABOTAGE.BLACKOUT_VISION, '회의가 끝나도 발전기를 켤 때까지');
  assert.equal(solveFix(game, clock, c, 'power', last).ok, true);
  assert.equal(game.buildSnapshot(c).blackout, undefined);
});

test('위기: 수리 지점 밖·유령·다른 위기는 시작 불가 / 시간이 다 되면 마피아 승리', () => {
  const { game, clock, list: [m, c], over } = playing();
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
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

test('산소 위기: 신고로 회의가 열리면 멈추고, 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다', () => {
  const { game, clock, list: [m, c], last } = playing();
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, true);
  clock.advance(game.settings.killInitialCooldown * 1000);
  m.x = 44.5 * TS; m.y = 28.5 * TS; c.x = 45.5 * TS; c.y = 28.5 * TS;
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  const r = game.playerList()[2];
  r.x = game.bodies[0].x + TS; r.y = game.bodies[0].y;
  assert.equal(game.report(r.id).ok, true); // 위기 중에도 신고는 된다
  assert.equal(game.sabotage.crisis, null, '회의 중엔 멈춤');
  assert.equal(game.buildSnapshot(r).sabotage, undefined);
  clock.advance((game.settings.discussTime + game.settings.voteTime) * 1000 + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  const snap = game.buildSnapshot(r);
  assert.equal(snap.sabotage.kind, 'oxygen', '회의 뒤 같은 위기가 이어진다');
  assert.equal(snap.sabotage.leftMs, game.settings.sabotageTime * 1000, '제한 시간은 처음부터');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'active');
  assert.equal(solveFix(game, clock, r, 'oxygen', last).ok, true);
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'cooldown', '고친 뒤 공용 쿨타임(전력·산소 같이)');
});

test('문: 문마다 따로 · 시작 10초 대기 · 닫히면 이동·시야 차단 · 걸친 사람은 밀려남 · 10초 뒤 열림 · 열린 뒤 1분 쿨타임', () => {
  const { game, clock, list: [m, c, c2] } = playing({ roles: ['mafia', 'citizen', 'citizen', 'mafia', 'citizen', 'citizen'] });
  const m2 = game.playerList()[3];
  const door = game.map.doors.find((d) => d.roomId === 'cargo');
  const other = game.map.doors.find((d) => d.roomId === 'cargo' && d.id !== door.id);
  const [tx, ty] = door.tiles[1];
  c.x = (tx + 0.5) * TS; c.y = (ty + 0.5) * TS; // 문 위에 서 있다
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', doorId: door.id }).reason, 'cooldown', '시작 직후 대기');
  assert.equal(game.buildSnapshot(m).doorReadyMs[door.id] > 0, true);
  clock.advance(SABOTAGE.DOOR_INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', doorId: 'nope' }).reason, 'badRoom');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', doorId: door.id }).ok, true);
  assert.equal(isSolidTile(game.grid, tx, ty), true);
  const ctx = Math.floor(c.x / TS), cty = Math.floor(c.y / TS);
  assert.ok(!door.tiles.some(([x, y]) => x === ctx && y === cty), '문 타일 밖으로 밀려남');
  const [ax, ay] = [door.x, door.y - 2], [bx, by] = [door.x, door.y + 2];
  assert.equal(hasLineOfSight(game.grid, ax * TS, ay * TS, bx * TS, by * TS), false);
  assert.deepEqual(game.buildSnapshot(c2).doorsClosed, [door.id], '그 문 하나만');
  assert.equal(game.buildSnapshot(m2).doorReadyMs[door.id], -1, '다른 마피아도 같은 상태를 본다');
  assert.equal(game.requestSabotage(m2.id, { kind: 'doors', doorId: door.id }).reason, 'active', '마피아팀 공유');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', doorId: other.id }).ok, true, '다른 문은 따로');
  clock.advance(SABOTAGE.DOOR_CLOSE_MS - SABOTAGE.ACTION_GAP_MS);
  assert.equal(isSolidTile(game.grid, tx, ty), false);
  assert.equal(game.requestSabotage(m.id, { kind: 'doors', doorId: door.id }).reason, 'cooldown');
  clock.advance(SABOTAGE.DOOR_COOLDOWN_MS - 100);
  assert.equal(game.requestSabotage(m2.id, { kind: 'doors', doorId: door.id }).reason, 'cooldown');
  clock.advance(SABOTAGE.ACTION_GAP_MS);
  assert.equal(game.requestSabotage(m2.id, { kind: 'doors', doorId: door.id }).ok, true);
});

test('위기 공용 쿨타임: 마피아 여러 명이 같은 쿨타임을 쓴다', () => {
  const { game, clock, list: [m, c], last } = playing({ roles: ['mafia', 'citizen', 'citizen', 'mafia', 'citizen', 'citizen'] });
  const m2 = game.playerList()[3];
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, true);
  assert.equal(game.requestSabotage(m2.id, { kind: 'power' }).reason, 'active');
  assert.equal(solveFix(game, clock, c, 'oxygen', last).ok, true);
  assert.equal(game.buildSnapshot(m).sabotageReadyMs, game.buildSnapshot(m2).sabotageReadyMs);
  assert.equal(game.requestSabotage(m2.id, { kind: 'power' }).reason, 'cooldown');
});

test('첫 사보타주 대기(sabotageInitialCooldown) 설정 · 기본 사보타주 쿨타임 60초', () => {
  assert.equal(DEFAULT_SETTINGS.sabotageCooldown, 60);
  const { game, clock, list: [m] } = playing({ settings: { sabotageInitialCooldown: 5 } });
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).reason, 'cooldown');
  clock.advance(5000);
  assert.equal(game.requestSabotage(m.id, { kind: 'power' }).ok, true);
  const z = playing({ settings: { sabotageInitialCooldown: 0 } });
  assert.equal(z.game.requestSabotage(z.list[0].id, { kind: 'power' }).ok, true);
});
