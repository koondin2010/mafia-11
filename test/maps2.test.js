// 외계 온실 · 사막 기지: 새 미니게임 12종 판정 · 맵별 위기 · 바깥 공기(산소통) · 바깥 미션 배정
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, SABOTAGE, AIR, crisesOfMap } from '../shared/constants.js';
import { allSteps, isOutdoorMission, themeOf, getMission } from '../shared/theme.js';
import { Game } from '../server/game.js';
import { getMap } from '../server/map/index.js';
import { isOutdoorTile } from '../server/map/buildMap.js';
import { getMissionType } from '../server/missions/index.js';
import { pickMissions } from '../server/systems/missions.js';
import { solveNewPuzzle } from '../tools/minigameSolve.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const NEW_TYPES = ['water', 'prune', 'bloom', 'seeds', 'nutrient', 'pipes', 'solar', 'signal', 'rover', 'balance', 'fuses', 'crank'];

/** 맵의 단계·위기에서 그 유형의 params를 전부 모은다 */
function paramsOf(type) {
  const out = [];
  for (const id of ['greenhouse', 'desert']) for (const s of allSteps(id)) if (s.type === type) out.push(s.params);
  for (const c of Object.values(SABOTAGE.CRISES)) if (c.type === type) out.push(c.params);
  return out;
}

for (const type of NEW_TYPES) {
  test(`미니게임 ${type}: 풀이 통과 · 너무 빠르면 실패 · 엉뚱한 답 실패 · 공개 퍼즐에 비밀 없음`, () => {
    const mt = getMissionType(type);
    assert.ok(mt, type);
    const list = paramsOf(type);
    assert.ok(list.length >= 1, `${type}: 쓰는 곳 없음`);
    for (const params of list) {
      for (let seed = 1; seed <= 40; seed++) {
        const rand = seededRand(seed * 7 + type.length);
        const { publicPuzzle, secret } = mt.generate(params, rand);
        const sol = solveNewPuzzle(type, JSON.parse(JSON.stringify(publicPuzzle)));
        assert.ok(sol, `${type} seed ${seed}: 풀 수 없는 퍼즐`);
        assert.equal(mt.verify(secret, sol.answer, mt.minMs(params) + 1, params), true, `${type} seed ${seed}`);
        assert.equal(mt.verify(secret, sol.answer, Math.max(0, mt.minMs(params) - 50), params), false, '너무 빠름');
        assert.equal(mt.check(secret, {}), false);
        assert.equal(mt.check(secret, null), false);
      }
    }
  });
}

test('미니게임: 이미 풀린 상태로 시작하지 않음 (배관·물·영양제·신호·태양판)', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const r = seededRand(seed);
    const pipes = getMissionType('pipes').generate({ cols: 5, rows: 4 }, r);
    assert.equal(getMissionType('pipes').check(pipes.secret, { rots: pipes.publicPuzzle.rots }), false);
    const w = getMissionType('water').generate({ pots: 3, tolerance: 6 }, r);
    assert.equal(getMissionType('water').check(w.secret, { levels: w.publicPuzzle.pots ? Array(w.publicPuzzle.pots).fill(0) : [] }), false);
    const n = getMissionType('nutrient').generate({ tolerance: 7 }, r);
    assert.equal(getMissionType('nutrient').check(n.secret, { values: n.publicPuzzle.start }), false);
    const sg = getMissionType('signal').generate({ tolerance: 6 }, r);
    assert.equal(getMissionType('signal').check(sg.secret, sg.publicPuzzle.start), false);
    const so = getMissionType('solar').generate({ count: 3, tolerance: 7 }, r);
    assert.equal(getMissionType('solar').check(so.secret, { angles: so.publicPuzzle.start }), false);
  }
});

test('미니게임: 꼼수 답 거부 (배관 길이 다름 · 로버 바위 통과/순간이동 · 저울 쏠림 · 퓨즈 틀린 암페어 · 크랭크 과다)', () => {
  const r = seededRand(3);
  const p = getMissionType('pipes').generate({ cols: 5, rows: 4 }, r);
  assert.equal(getMissionType('pipes').check(p.secret, { rots: [0, 1] }), false);
  assert.equal(getMissionType('pipes').check(p.secret, { rots: p.publicPuzzle.rots.map(() => 9) }), false);

  const rv = getMissionType('rover').generate({ cols: 6, rows: 5 }, r);
  const pz = rv.publicPuzzle;
  assert.equal(getMissionType('rover').check(rv.secret, { path: [pz.start, pz.goal] }), pz.goal === pz.start + 1 || pz.goal === pz.start - 1 || Math.abs(pz.goal - pz.start) === pz.cols);
  if (pz.rocks.length) {
    const good = solveNewPuzzle('rover', pz).answer.path;
    assert.equal(getMissionType('rover').check(rv.secret, { path: [...good.slice(0, -1), pz.rocks[0], good.at(-1)] }), false);
  }

  const b = getMissionType('balance').generate({ weights: 6 }, r);
  assert.equal(getMissionType('balance').check(b.secret, { sides: b.publicPuzzle.weights.map(() => 'L') }), false);

  const f = getMissionType('fuses').generate({ slots: 8, blown: 3 }, r);
  const fz = f.publicPuzzle;
  const wrongIdx = fz.tray.findIndex((a) => !fz.blown.some((s) => fz.amps[s] === a));
  if (wrongIdx >= 0) {
    const ok = solveNewPuzzle('fuses', fz).answer.fill;
    ok[0] = [ok[0][0], wrongIdx];
    assert.equal(getMissionType('fuses').check(f.secret, { fill: ok }), false);
  }

  const c = getMissionType('crank').generate({ turns: 4 }, r);
  assert.equal(getMissionType('crank').check(c.secret, { turns: 3 }), false);
  assert.equal(getMissionType('crank').check(c.secret, { turns: 99 }), false);
});

test('맵별 위기: 맵마다 정확히 2개 · 정전형 1 + 고유 1 · 남의 맵 위기는 거부', () => {
  for (const id of ['ship', 'greenhouse', 'desert']) {
    const kinds = crisesOfMap(id);
    assert.equal(kinds.length, 2, id);
    assert.equal(kinds.filter((k) => SABOTAGE.CRISES[k].blackout && !SABOTAGE.CRISES[k].timed).length, 1, `${id}: 시야 줄이는 정전형`);
    assert.deepEqual([...getMap(id).crises].sort(), [...kinds].sort());
  }
  const { game, clock, list: [m] } = playing('greenhouse');
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, false, '우주선 위기는 온실에서 못 씀');
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.requestSabotage(m.id, { kind: 'gh_spores' }).ok, true);
});

function playing(mapId, { n = 6 } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, map: mapId, emergencyInitialCooldown: 0 }, clock, rand: seededRand(5), log: quietLog(),
  });
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = i === 0 ? 'mafia' : 'citizen'; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  return { game, clock, list };
}

const dimOf = (game, p) => game.buildSnapshot(p).blackout ?? 1;
const center = (room) => [(room.x + room.w / 2) * TS, (room.y + room.h / 2) * TS];

test('온실: 포자 폭발 = 산 사람 이동 느려짐(클라 예측용 speedMul) · 고치면 풀림', () => {
  const { game, clock, list: [m, c] } = playing('greenhouse');
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'gh_spores' }).ok, true);
  clock.advance(100);
  const s = game.buildSnapshot(c);
  assert.ok(s.self.speedMul > 0 && s.self.speedMul < 1, `speedMul ${s.self.speedMul}`);
  assert.ok(s.sabotage.leftMs > 0, '포자는 제한 시간 있음');
});

test('온실: 조명 차단 = 시민 시야 축소, 마피아는 그대로', () => {
  const { game, clock, list: [m, c] } = playing('greenhouse');
  assert.equal(dimOf(game, c), 1);
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'gh_lights' }).ok, true);
  clock.advance(100);
  assert.ok(dimOf(game, c) < 1);
  assert.equal(dimOf(game, m), 1);
});

test('사막: 기지 정전은 기지 안에서만 · 모래폭풍은 바깥에서만 시야를 줄인다', () => {
  const { game, clock, list: [m, a, b] } = playing('desert');
  const map = game.map;
  const inRoom = map.rooms.find((r) => r.id === 'ds_mess');
  const outRoom = map.rooms.find((r) => r.id === 'ds_dig');
  assert.equal(!!outRoom.outdoor, true);
  [a.x, a.y] = center(inRoom); [b.x, b.y] = center(outRoom);
  clock.advance(100);
  clock.advance(SABOTAGE.INITIAL_MS);
  assert.equal(game.requestSabotage(m.id, { kind: 'ds_blackout' }).ok, true);
  clock.advance(100);
  assert.ok(dimOf(game, a) < 1, '기지 안 = 어두움');
  assert.equal(dimOf(game, b), 1, '바깥 = 그대로');
  game.sabotage.crisis = null; // 위기 하나 끝난 셈 치고 폭풍
  game.sabotage.readyAt = 0;
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.requestSabotage(m.id, { kind: 'ds_storm' }).ok, true);
  clock.advance(100);
  assert.equal(dimOf(game, a), 1, '폭풍 = 기지 안은 그대로');
  assert.ok(dimOf(game, b) < 1, '폭풍 = 바깥은 어두움');
});

test('사막: 바깥 칸 · 산소통이 바깥에서 줄고 안에서 다시 참 · 바닥나면 느려지고 시야 줄지만 죽지 않음', () => {
  const { game, clock, list: [, c] } = playing('desert');
  const map = game.map;
  const hub = map.rooms.find((r) => r.id === 'ds_hub');
  const dig = map.rooms.find((r) => r.id === 'ds_dig');
  assert.equal(isOutdoorTile(map, hub.x + 3, hub.y + 3), false);
  assert.equal(isOutdoorTile(map, dig.x + 3, dig.y + 3), true);
  [c.x, c.y] = center(dig);
  clock.advance(10_000);
  let s = game.buildSnapshot(c);
  assert.equal(s.self.outdoor, true);
  assert.ok(s.self.air < AIR.MAX_MS - 8000 && s.self.air > AIR.MAX_MS - 12000, `air ${s.self.air}`);
  clock.advance(AIR.MAX_MS);
  s = game.buildSnapshot(c);
  assert.equal(s.self.air, 0);
  assert.equal(c.alive, true);
  assert.equal(s.self.speedMul, AIR.EMPTY_SPEED);
  assert.equal(s.blackout, AIR.EMPTY_VISION);
  [c.x, c.y] = center(hub);
  clock.advance(AIR.MAX_MS / AIR.REFILL_RATE + 500);
  s = game.buildSnapshot(c);
  assert.equal(s.self.air, AIR.MAX_MS);
  assert.equal(s.self.outdoor, undefined);
  assert.equal(s.self.speedMul, undefined);
});

test('사막: 사람마다 바깥 미션이 최소 minOutdoor개 (서로 다른 곳) · 우주선은 바깥 없음', () => {
  const pool = themeOf('desert').missions;
  const min = themeOf('desert').minOutdoor;
  for (let seed = 1; seed <= 50; seed++) {
    const ids = pickMissions(4, seededRand(seed), pool, { minOutdoor: min });
    const outs = ids.filter((id) => isOutdoorMission(id));
    assert.ok(outs.length >= min, `seed ${seed}: ${ids}`);
    assert.equal(new Set(outs.slice(0, min).map((id) => getMission(id).steps[0].roomId)).size, min);
  }
  const { game } = playing('desert');
  for (const p of game.playerList()) {
    if (p.roleId !== 'citizen') continue;
    assert.ok(p.missions.filter((x) => isOutdoorMission(x.missionId)).length >= min);
  }
  assert.equal(getMap('ship').hasOutdoor, false);
});

test('맵 설정: 온실·사막을 고르면 그 맵으로 시작 · 미션은 그 맵 것만', () => {
  for (const id of ['greenhouse', 'desert']) {
    const { game } = playing(id);
    assert.equal(game.map.id, id);
    const prefix = id === 'greenhouse' ? 'gh_' : 'ds_';
    for (const p of game.playerList()) for (const x of p.missions) assert.ok(x.missionId.startsWith(prefix), x.missionId);
  }
});
