// 4단계: 미션 배정 · 타입 verify · 세션 검증 · 진행도 · 승패 · 정보 노출
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C, MISSION } from '../shared/constants.js';
import { MISSIONS, getMission } from '../shared/theme.js';
import { Game } from '../server/game.js';
import { Lobby } from '../server/lobby.js';
import { getMissionType } from '../server/missions/index.js';
import { pickMissions, cancelAllMissionSessions, snapshotProgressForMeeting } from '../server/systems/missions.js';
import { applyInput } from '../server/systems/movement.js';
import { fakeClock, quietLog, seededRand, setupRoom, answerFor, answerWaitMs } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(7), log: quietLog(),
  });
  const inbox = new Map(); // playerId → private 메시지들
  const snaps = new Map();
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(JSON.parse(JSON.stringify(msg))); });
  game.on('snapshot', ({ playerId, msg }) => snaps.set(playerId, msg));
  game.start();
  const list = game.playerList();
  const want = roles ?? ['mafia', ...Array(n - 1).fill('citizen')];
  list.forEach((p, i) => { p.roleId = want[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, t) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.t === t);
  return { game, clock, list, inbox, snaps, last };
}

const station = (game, missionId, stepIndex) => game.map.objects.find((o) => o.stationId === `${missionId}:${stepIndex}`);
const goTo = (game, p, missionId, stepIndex) => { const s = station(game, missionId, stepIndex); p.x = s.x * TS; p.y = s.y * TS; };

/** p의 미션 entry 현재 단계를 끝낸다 */
function solveStep(ctx, p, entry) {
  const { game, clock, last } = ctx;
  goTo(game, p, entry.missionId, entry.stepIndex);
  const r = game.startMission(p.id, { missionId: entry.missionId });
  assert.equal(r.ok, true, `${entry.missionId} 시작: ${r.reason}`);
  const pz = last(p.id, S2C.MISSION_PUZZLE);
  const step = getMission(entry.missionId).steps[entry.stepIndex];
  const answer = answerFor(pz.type, pz.puzzle);
  clock.advance(answerWaitMs(answer, getMissionType(step.type).minMs(step.params)));
  return game.submitMission(p.id, { answer });
}

function solveAll(ctx, p) {
  for (const e of p.missions) while (e.stepIndex < getMission(e.missionId).steps.length && ctx.game.phase === PHASE.PLAYING) {
    const r = solveStep(ctx, p, e);
    assert.equal(r.ok, true, r.reason);
  }
}

/* ───────── 배정 ───────── */

test('배정: 개수 · 중복 없음 · 방 쏠림 ≤2 · 진짜/가짜 구분 · 목록 payload 모양 동일', () => {
  const ctx = playing({ n: 7, settings: { missionsPerPlayer: 6 } });
  const [m, ...cs] = ctx.list;
  for (const p of ctx.list) {
    assert.equal(p.missions.length, 6);
    assert.equal(new Set(p.missions.map((e) => e.missionId)).size, 6);
    const rooms = new Map();
    for (const e of p.missions) { const r = getMission(e.missionId).steps[0].roomId; rooms.set(r, (rooms.get(r) ?? 0) + 1); }
    assert.ok(Math.max(...rooms.values()) <= 2);
  }
  assert.ok(m.missions.every((e) => e.fake));
  assert.ok(cs.every((p) => p.missions.every((e) => !e.fake)));
  const total = cs.reduce((a, p) => a + p.missions.reduce((b, e) => b + getMission(e.missionId).steps.length, 0), 0);
  assert.deepEqual(ctx.game.missionStats, { done: 0, total });
  // 클라로 간 목록: 마피아와 시민의 항목 필드 구성이 같고, fake 같은 구분 정보가 없다
  const ml = ctx.last(m.id, S2C.MISSION_ASSIGNED).list, cl = ctx.last(cs[0].id, S2C.MISSION_ASSIGNED).list;
  assert.deepEqual(Object.keys(ml[0]).sort(), Object.keys(cl[0]).sort());
  assert.equal(JSON.stringify(ml).includes('fake'), false);
  assert.equal(JSON.stringify(cl).includes('fake'), false);
});

test('배정: 풀보다 많이 요구하면 풀 크기로 보정', () => {
  const picked = pickMissions(99, seededRand(1));
  assert.equal(picked.length, MISSIONS.length);
  assert.equal(new Set(picked).size, MISSIONS.length);
});

/* ───────── 타입 verify ───────── */

test('타입 verify: hold / wires(판 1·2) / switches / levers / calibrate / oxygen — 정답 통과, 오답 거부, 너무 빠르면 거부', () => {
  const rand = seededRand(3);
  const hold = getMissionType('hold');
  const hp = { durationMs: 5000 };
  const h = hold.generate(hp, rand);
  assert.equal(hold.verify(h.secret, { held: true }, 4600, hp), true);
  assert.equal(hold.verify(h.secret, { held: false }, 6000, hp), false);
  assert.equal(hold.verify(h.secret, { held: true }, 4400, hp), false, '90% 미만');

  const wires = getMissionType('wires');
  const wp = { count: 5 };
  const w = wires.generate(wp, rand);
  assert.equal('answer' in w.publicPuzzle, false);
  const good = { pairs: Array.from({ length: 5 }, (_, i) => [i, w.publicPuzzle.right.indexOf(i)]) };
  assert.equal(wires.verify(w.secret, good, 1600, wp), true);
  const bad = { pairs: good.pairs.map(([l, r], i, a) => (i < 2 ? [l, a[1 - i][1]] : [l, r])) };
  assert.equal(wires.verify(w.secret, bad, 1600, wp), false);
  assert.equal(wires.verify(w.secret, { pairs: [[0, 0]] }, 1600, wp), false);
  assert.equal(wires.verify(w.secret, good, 1400, wp), false, '1.5초 미만');

  const two = wires.generate({ count: 6, panels: 2 }, rand);
  assert.equal(two.publicPuzzle.boards.length, 2);
  const twoGood = answerFor('wires', two.publicPuzzle);
  assert.equal(wires.verify(two.secret, twoGood, 3100, { count: 6, panels: 2 }), true);
  assert.equal(wires.verify(two.secret, { pairs: twoGood.boards[0] }, 3100, { count: 6, panels: 2 }), false, '판 하나만');
  assert.equal(wires.verify(two.secret, twoGood, 2000, { count: 6, panels: 2 }), false, '판 둘이면 3초');

  const sw = getMissionType('switches');
  const sp = { count: 7 };
  const swp = sw.generate(sp, rand);
  assert.ok(swp.publicPuzzle.target.some(Boolean));
  assert.ok(swp.publicPuzzle.start.filter((v, i) => v !== swp.publicPuzzle.target[i]).length >= 3, '절반 이상 손대야 한다');
  assert.equal(sw.verify(swp.secret, { on: swp.publicPuzzle.target }, 5000, sp), true);
  assert.equal(sw.verify(swp.secret, { on: swp.publicPuzzle.start }, 5000, sp), false);
  assert.equal(sw.verify(swp.secret, { on: swp.publicPuzzle.target }, 1000, sp), false, '너무 빠름');

  const lv = getMissionType('levers');
  const lp = { count: 4, tolerance: 5 };
  const lvp = lv.generate(lp, rand);
  const near = lvp.publicPuzzle.targets.map((t, i) => t + (i % 2 ? 5 : -5));
  assert.equal(lv.verify(lvp.secret, { values: near }, 5000, lp), true, '허용 오차 경계');
  assert.equal(lv.verify(lvp.secret, { values: lvp.publicPuzzle.targets.map((t) => t + 6) }, 5000, lp), false);
  assert.equal(lv.verify(lvp.secret, { values: lvp.publicPuzzle.targets.map(() => NaN) }, 5000, lp), false);
  assert.equal(lv.verify(lvp.secret, { values: lvp.publicPuzzle.targets }, 1000, lp), false, '너무 빠름');

  const cal = getMissionType('calibrate');
  const cp = { count: 3, width: 12, periodMs: 1700 };
  const calp = cal.generate(cp, rand);
  const taps = answerFor('calibrate', calp.publicPuzzle);
  assert.equal(cal.verify(calp.secret, taps, taps.taps[2] + 10, cp), true);
  assert.equal(cal.verify(calp.secret, taps, taps.taps[2] - 500, cp), false, '미래 시각 탭은 거부');
  assert.equal(cal.verify(calp.secret, { taps: taps.taps.map((t) => t + 425) }, 9000, cp), false, '바늘이 구간 밖일 때');
  assert.equal(cal.verify(calp.secret, { taps: [taps.taps[1], taps.taps[0], taps.taps[2]] }, 9000, cp), false, '순서');

  const ox = getMissionType('oxygen');
  const op = { slots: 6, clogged: 2, band: [68, 84] };
  const oxp = ox.generate(op, rand);
  assert.equal(oxp.publicPuzzle.clogged.length, 2);
  assert.equal(ox.verify(oxp.secret, { removed: oxp.publicPuzzle.clogged, pressure: 75 }, 5000, op), true);
  assert.equal(ox.verify(oxp.secret, { removed: oxp.publicPuzzle.clogged, pressure: 90 }, 5000, op), false, '압력 초과');
  assert.equal(ox.verify(oxp.secret, { removed: [0, 1, 2, 3, 4, 5], pressure: 75 }, 5000, op), false, '다 뽑기');
  assert.equal(ox.verify(oxp.secret, { removed: oxp.publicPuzzle.clogged, pressure: 75 }, 1000, op), false, '너무 빠름');
});

/* ───────── 세션 검증 ───────── */

test('세션: 목록에 없는 미션 · 거리 밖 · 이미 진행 중 · 레이트리밋', () => {
  const ctx = playing();
  const { game } = ctx;
  const c = ctx.list[1];
  const mine = new Set(c.missions.map((e) => e.missionId));
  const other = MISSIONS.find((m) => !mine.has(m.id));
  goTo(game, c, other.id, 0);
  assert.equal(game.startMission(c.id, { missionId: other.id }).reason, 'notAssigned');
  const e = c.missions[0];
  goTo(game, c, e.missionId, 0);
  c.x += 3 * TS;
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).reason, 'range');
  goTo(game, c, e.missionId, 0);
  ctx.clock.advance(1000);
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).ok, true);
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).reason, 'busy');
  game.cancelMission(c.id);
  ctx.clock.advance(1000);
  for (let i = 0; i < 3; i++) game.startMission(c.id, { missionId: 'nope' });
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).reason, 'rate', '초당 3회 초과');
});

test('세션: 다단계는 순서대로만 — 이전 단계가 안 끝나면 다음 지점에서 시작 불가', () => {
  const ctx = playing({ settings: { missionsPerPlayer: 8 } });
  const { game } = ctx;
  const c = ctx.list.slice(1).find((p) => p.missions.some((e) => getMission(e.missionId).steps.length > 1));
  assert.ok(c, '다단계 미션을 가진 시민');
  const e = c.missions.find((x) => getMission(x.missionId).steps.length > 1);
  goTo(game, c, e.missionId, 1);
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).ok, false);
  const r = solveStep(ctx, c, e);
  assert.equal(r.ok, true);
  assert.equal(r.missionDone, false);
  ctx.clock.advance(1000);
  goTo(game, c, e.missionId, 1);
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).ok, true, '이제 다음 단계 가능');
  // 목록 갱신에 다음 단계 지점이 나온다
  const upd = ctx.last(c.id, S2C.MISSION_LIST_UPDATE).list.find((x) => x.missionId === e.missionId);
  assert.equal(upd.stationId, `${e.missionId}:1`);
});

test('세션: 살아있으면 벽 너머 거부, 유령은 허용', () => {
  const ctx = playing();
  const { game } = ctx;
  const c = ctx.list[1];
  const e = c.missions[0];
  const s = station(game, e.missionId, 0);
  // 지점 바로 옆 칸을 시야 차단(벽)으로 만들고 그 너머(1.2타일)에 선다
  const tx = Math.floor(s.x) + 1, ty = Math.floor(s.y);
  const idx = ty * game.grid.width + tx;
  const was = game.grid.opaque[idx];
  game.grid.opaque[idx] = 1;
  c.x = (s.x + 1.2) * TS; c.y = s.y * TS;
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).reason, 'blocked');
  c.alive = false; c.ghost = true;
  ctx.clock.advance(1000);
  assert.equal(game.startMission(c.id, { missionId: e.missionId }).ok, true);
  game.grid.opaque[idx] = was;
});

test('세션: 진행 중엔 이동 입력 무시 · 타임아웃 취소 · 킬당하면 취소 · cancelAllMissionSessions', () => {
  const ctx = playing();
  const { game, clock } = ctx;
  const [m, c, c2, c3] = ctx.list;
  goTo(game, c, c.missions[0].missionId, 0);
  assert.equal(game.startMission(c.id, { missionId: c.missions[0].missionId }).ok, true);
  const before = { x: c.x, y: c.y };
  for (let i = 1; i <= 20; i++) applyInput(c, { seq: 500 + i, dx: 1, dy: 0 });
  clock.advance(500);
  assert.deepEqual({ x: c.x, y: c.y }, before);
  assert.equal(c.lastSeq, 520, '버린 입력도 ack');
  // 다른 사람 스냅샷: busy
  c2.x = c.x + TS; c2.y = c.y;
  clock.advance(100);
  assert.equal(ctx.snaps.get(c2.id).others.find((o) => o.id === c.id)?.busy, true);
  // 타임아웃
  clock.advance(MISSION.SESSION_TIMEOUT_MS);
  assert.equal(c.missionSession, null);
  assert.equal(ctx.last(c.id, S2C.MISSION_RESULT).reason, 'timeout');
  // 킬당하면 취소
  goTo(game, c, c.missions[0].missionId, 0);
  game.startMission(c.id, { missionId: c.missions[0].missionId });
  clock.advance(game.settings.killInitialCooldown * 1000);
  m.x = c.x + TS; m.y = c.y;
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  assert.equal(c.missionSession, null);
  assert.equal(ctx.last(c.id, S2C.MISSION_RESULT).reason, 'died');
  // 전원 취소
  goTo(game, c3, c3.missions[0].missionId, 0);
  clock.advance(1000);
  game.startMission(c3.id, { missionId: c3.missions[0].missionId });
  assert.ok(c3.missionSession);
  cancelAllMissionSessions(game);
  assert.equal(c3.missionSession, null);
});

/* ───────── 진행도 · 승패 ───────── */

test('진행도: 진짜만 done 증가, 가짜는 목록만 · 유령 시민 완료도 반영 · 진행도 스냅샷', () => {
  const ctx = playing();
  const { game, clock } = ctx;
  const [m, c] = ctx.list;
  const r = solveStep(ctx, m, m.missions[0]);
  assert.equal(r.ok, true);
  assert.equal(m.missions[0].doneSteps, 1, '가짜도 목록은 체크');
  assert.equal(game.missionStats.done, 0, '가짜는 진행도 무영향');
  c.alive = false; c.ghost = true;
  clock.advance(1000);
  assert.equal(solveStep(ctx, c, c.missions[0]).ok, true);
  assert.equal(game.missionStats.done, 1, '유령 시민 완료 반영');
  clock.advance(100);
  assert.deepEqual(ctx.snaps.get(m.id).progress, game.missionStats);
});

test('진행도: missionBarMode — hidden이면 없음, meeting이면 저장값 고정', () => {
  const h = playing({ settings: { missionBarMode: 'hidden' } });
  h.clock.advance(100);
  assert.equal('progress' in h.snaps.get('p1'), false);
  const mm = playing({ settings: { missionBarMode: 'meeting' } });
  const c = mm.list[1];
  assert.equal(solveStep(mm, c, c.missions[0]).ok, true);
  mm.clock.advance(100);
  assert.equal(mm.snaps.get('p2').progress.done, 0, '회의 전까지 고정');
  snapshotProgressForMeeting(mm.game);
  mm.clock.advance(100);
  assert.equal(mm.snaps.get('p2').progress.done, 1);
});

test('오답·너무 빠른 제출·거리 이탈', () => {
  const ctx = playing();
  const { game, clock, last } = ctx;
  const c = ctx.list[1];
  const e = c.missions.find((x) => getMission(x.missionId).steps[0].type !== 'hold') ?? c.missions[0];
  goTo(game, c, e.missionId, 0);
  game.startMission(c.id, { missionId: e.missionId });
  const pz = last(c.id, S2C.MISSION_PUZZLE);
  assert.equal(game.submitMission(c.id, { answer: answerFor(pz.type, pz.puzzle) }).reason, pz.type === 'calibrate' ? 'wrong' : 'tooFast');
  clock.advance(10_000);
  assert.equal(game.submitMission(c.id, { answer: { pairs: [], held: false, on: [], values: [], taps: [], removed: [] } }).reason, 'wrong');
  assert.ok(c.missionSession, '오답이면 세션 유지');
  c.x += 3 * TS;
  assert.equal(game.submitMission(c.id, { answer: answerFor(pz.type, pz.puzzle) }).reason, 'range');
  assert.equal(game.missionStats.done, 0);
});

test('승패: 미션 100% → 시민 승리 GAME_OVER · 총 0이면 승리 아님', () => {
  const ctx = playing({ n: 4, settings: { missionsPerPlayer: 2 } });
  const [, ...cs] = ctx.list;
  for (const c of cs) { if (ctx.game.phase === PHASE.PLAYING) solveAll(ctx, c); }
  assert.equal(ctx.game.phase, PHASE.GAME_OVER);
  assert.deepEqual(ctx.game.result, { winner: 'citizen', reason: 'missionsComplete' });
  assert.equal(ctx.game.missionStats.done, ctx.game.missionStats.total);

  // 시민이 모두 미션 없는 직업이면(총 0) 미션 승리가 아니다
  const z = playing({ n: 4, roles: ['mafia', 'mafia', 'mafia', 'mafia'] });
  assert.equal(z.game.missionStats.total, 0);
  assert.equal(z.game.evaluateWin().reason === 'missionsComplete', false);
});

test('퇴장: 미완료 진짜 단계만 total에서 빠지고 완료분은 유지 → 남은 사람이 끝내면 승리', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 5, { clock, rand: seededRand(11) });
  lobby.handle(host, { t: 'setSettings', settings: { missionsPerPlayer: 2 } });
  for (const c of clients.slice(1)) lobby.handle(c, { t: 'setReady', ready: true });
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const inbox = new Map();
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  const ctx = { game, clock, last: (id, t) => [...(inbox.get(id) ?? [])].reverse().find((x) => x.t === t) };
  const cs = game.playerList().filter((p) => p.roleId !== 'mafia');
  const [leaver, ...stay] = cs;
  assert.equal(solveStep(ctx, leaver, leaver.missions[0]).ok, true);
  const leaverSteps = leaver.missions.reduce((a, e) => a + getMission(e.missionId).steps.length, 0);
  const before = { ...game.missionStats };
  lobby.handle(clients.find((c) => c.id === leaver.id), { t: 'leaveRoom' });
  assert.equal(game.missionStats.done, before.done, '완료분 유지');
  assert.equal(game.missionStats.total, before.total - (leaverSteps - 1), '미완료분만 제거');
  for (const c of stay) if (game.phase === PHASE.PLAYING) solveAll(ctx, c);
  assert.equal(game.result?.winner, 'citizen');
});

/* ───────── 정보 노출 ───────── */

test('누출: 스냅샷·메시지에 타인의 미션/가짜 여부/secret 없음, busy는 진짜·가짜 동일', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 6, { clock, rand: seededRand(4) });
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const m = game.playerList().find((p) => p.roleId === 'mafia');
  const c = game.playerList().find((p) => p.roleId === 'citizen');
  const watcher = game.playerList().find((p) => p.roleId === 'citizen' && p.id !== c.id);
  const mc = clients.find((x) => x.id === m.id), cc = clients.find((x) => x.id === c.id), wc = clients.find((x) => x.id === watcher.id);
  // 둘 다 미션을 시작하고, 관찰자는 둘 다 보이는 곳에
  goTo(game, m, m.missions[0].missionId, 0);
  goTo(game, c, c.missions[0].missionId, 0);
  lobby.handle(mc, { t: 'missionStart', missionId: m.missions[0].missionId });
  lobby.handle(cc, { t: 'missionStart', missionId: c.missions[0].missionId });
  watcher.x = m.x + TS; watcher.y = m.y;
  wc.clear();
  clock.advance(100);
  const busyM = wc.last('snap').others.find((o) => o.id === m.id);
  assert.equal(busyM?.busy, true);
  watcher.x = c.x + TS; watcher.y = c.y;
  clock.advance(100);
  const busyC = wc.last('snap').others.find((o) => o.id === c.id);
  assert.deepEqual(Object.keys(busyM).sort(), Object.keys(busyC).sort(), 'busy 항목 모양 동일');
  // 퍼즐 payload에 secret/answer 없음
  for (const cl of [mc, cc]) {
    const pz = cl.last('missionPuzzle');
    assert.ok(pz);
    assert.equal(JSON.stringify(pz).includes('secret'), false);
    assert.equal(JSON.stringify(pz).includes('answer'), false);
  }
  // 관찰자가 받은 모든 메시지에 남의 목록·가짜 여부·미션 id 없음
  const all = JSON.stringify(wc.msgs);
  for (const bad of ['fake', 'missions', 'missionId', m.missions[0].missionId]) {
    if (watcher.missions.some((e) => e.missionId === bad)) continue; // 우연히 같은 미션이 내 목록에도 있는 경우 제외
    assert.equal(all.includes(bad), false, bad);
  }
});
