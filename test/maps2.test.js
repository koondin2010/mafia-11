// 외계 온실 · 사막 기지: 새 미니게임 12종 판정 · 맵별 위기 · 바깥 공기(산소통) · 바깥 미션 배정
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, SABOTAGE, AIR, crisesOfMap } from '../shared/constants.js';
import { allSteps, isOutdoorMission, themeOf, getMission } from '../shared/theme.js';
import { Game } from '../server/game.js';
import { getMap } from '../server/map/index.js';
import { getMissionType } from '../server/missions/index.js';
import { pickMissions } from '../server/systems/missions.js';
import { solveNewPuzzle } from '../tools/minigameSolve.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';
import { BOULDER, boulderTotalMs, pointOnTrack } from '../shared/boulder.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const NEW_TYPES = ['water', 'prune', 'bloom', 'seeds', 'nutrient', 'pipes', 'solar', 'signal', 'rover', 'balance', 'fuses', 'crank', 'drill', 'stars', 'crystal', 'plasma', 'relay', 'specimen', 'glyphs', 'rings', 'brush', 'dials', 'scanner', 'tiles'];

/** 맵의 단계·위기에서 그 유형의 params를 전부 모은다 */
function paramsOf(type) {
  const out = [];
  for (const id of ['greenhouse', 'desert', 'canyon', 'temple']) for (const s of allSteps(id)) if (s.type === type) out.push(s.params);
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
  for (const id of ['ship', 'greenhouse', 'desert', 'canyon']) {
    const kinds = crisesOfMap(id);
    assert.equal(kinds.length, 2, id);
    assert.equal(kinds.filter((k) => SABOTAGE.CRISES[k].blackout && !SABOTAGE.CRISES[k].timed).length, 1, `${id}: 시야 줄이는 정전형`);
    assert.deepEqual([...getMap(id).crises].sort(), [...kinds].sort());
  }
  // 고대 사원: 위기는 정전형 하나뿐 — 고유 사보타주는 재앙이 아니라 돌 굴리기
  assert.deepEqual(crisesOfMap('temple'), ['tp_dark']);
  assert.ok(getMap('temple').boulders.length >= 3, '돌 길');
  const { game, clock, list: [m] } = playing('greenhouse');
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'oxygen' }).ok, false, '우주선 위기는 온실에서 못 씀');
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.requestSabotage(m.id, { kind: 'gh_spores' }).ok, true);
});

function playing(mapId, { n = 6 } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, map: mapId, emergencyInitialCooldown: 0 }, clock, rand: seededRand(5), log: quietLog(),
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

test('온실: 포자 폭발 = 제한 시간 위기 · 아무도 느려지지 않는다(10.24)', () => {
  const { game, clock, list: [m, c] } = playing('greenhouse');
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'gh_spores' }).ok, true);
  clock.advance(100);
  const s = game.buildSnapshot(c);
  assert.ok(!(s.self.speedMul < 1), `speedMul ${s.self.speedMul}`);
  assert.ok(!(game.buildSnapshot(m).self.speedMul < 1));
  assert.ok(s.sabotage.leftMs > 0, '포자는 제한 시간 있음');
});

test('온실: 조명 차단 = 시민 시야 축소, 마피아는 그대로', () => {
  const { game, clock, list: [m, c] } = playing('greenhouse');
  assert.equal(dimOf(game, c), 1);
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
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
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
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

/** 에어록 작업 하나를 끝낸다(지점으로 옮겨 시작 → 최소 시간 뒤 정답 제출) */
function doAirlock(game, clock, p, side, lockId = 'ds_lock') {
  const obj = game.map.objects.find((o) => o.type === 'airlock' && o.side === side && o.airlockId === lockId);
  [p.x, p.y] = [obj.x * TS, obj.y * TS];
  assert.equal(game.startMission(p.id, { missionId: obj.id }).ok, true, `에어록 ${side} 시작`);
  const pz = p.missionSession;
  const answer = pz.type === 'tank' ? { angle: pz.secret.notch } : { held: true };
  clock.advance(getMissionType(pz.type).minMs(pz.params) + 10);
  const r = game.submitMission(p.id, { answer });
  assert.equal(r.ok, true, `에어록 ${side} 제출 ${r.reason}`);
}
const passTransit = (clock) => { for (let t = 0; t <= AIR.TRANSIT_MS + 100; t += 50) clock.advance(50); };

test('사막: 걸어서는 못 나간다 · 산소 장비실 에어록(산소통 끼우기) → 해치 통과 → 바깥 + 산소통 100초', () => {
  const { game, clock, list: [, c, d] } = playing('desert');
  const map = game.map;
  assert.equal(map.airlocks.length, 2);
  const hub = map.rooms.find((r) => r.id === 'ds_hub');
  // 관제 센터 동쪽 벽 아래쪽은 벽(정문 없음)
  assert.equal(map.tiles[(hub.y + 11) * map.width + hub.x + hub.w], 1);
  // 아무 미션도 없어도 누구나(마피아 포함) 쓸 수 있고, 너무 빠르면·틀리면 실패
  const obj = map.objects.find((o) => o.type === 'airlock' && o.side === 'out' && o.airlockId === 'ds_lock');
  assert.equal(obj.roomId, 'ds_suit');
  [c.x, c.y] = [obj.x * TS, obj.y * TS];
  assert.equal(game.startMission(c.id, { missionId: obj.id }).ok, true);
  assert.equal(c.missionSession.type, 'tank');
  assert.equal(game.submitMission(c.id, { answer: { angle: (c.missionSession.secret.notch + 1) % 6 } }).reason, 'wrong');
  assert.equal(game.submitMission(c.id, { answer: { angle: c.missionSession.secret.notch } }).reason, 'tooFast');
  clock.advance(AIR.SUFFOCATE_MS);
  assert.equal(game.submitMission(c.id, { answer: { angle: c.missionSession.secret.notch } }).ok, true);
  // 통과 중: 입력 무시 · 해치 안에 들어간 순간 다른 사람에게 안 보임
  assert.ok(c.transit);
  [d.x, d.y] = [obj.x * TS - 2 * TS, obj.y * TS];
  clock.advance(AIR.TRANSIT_SWAP_MS - 60);
  assert.equal(game.buildSnapshot(d).others.some((o) => o.id === c.id), false, '해치 안');
  assert.equal(game.buildSnapshot(c).self.transit.side, 'out');
  passTransit(clock);
  const s = game.buildSnapshot(c);
  assert.equal(c.transit, null);
  assert.equal(s.self.outdoor, true);
  const out = map.airlocks[0].outside;
  assert.ok(Math.hypot(c.x / TS - out.x, c.y / TS - out.y) < 0.05, '바깥 해치 앞');
  assert.ok(s.self.air > AIR.TANK_MS - 1500 && s.self.air <= AIR.TANK_MS, `air ${s.self.air}`);
  // 들어가기: 바깥 해치 앞 짧은 작업 → 산소 장비실로
  doAirlock(game, clock, c, 'in');
  passTransit(clock);
  const s2 = game.buildSnapshot(c);
  assert.equal(s2.self.outdoor, undefined);
  assert.equal(s2.self.air, undefined);
  assert.equal(c.roomId, 'ds_suit');
  // 상부로 나가서 하부 해치로 들어와도 된다
  doAirlock(game, clock, c, 'out', 'ds_lock');
  passTransit(clock);
  doAirlock(game, clock, c, 'in', 'ds_lock2');
  passTransit(clock);
  assert.equal(game.buildSnapshot(c).self.outdoor, undefined);
  assert.equal(c.roomId, 'ds_suit2');
});

test('사막: 바깥에서 산소통이 다 떨어지면 점점 느려지다 3초 뒤 시체 없이 죽고 모래 더미(장식)만 남음', () => {
  const { game, clock, list: [, c, d] } = playing('desert');
  doAirlock(game, clock, c, 'out');
  passTransit(clock);
  const dig = game.map.rooms.find((r) => r.id === 'ds_dig');
  [c.x, c.y] = center(dig);
  [d.x, d.y] = [c.x + TS * 2, c.y];
  d.air = AIR.TANK_MS * 10; // 구경꾼은 넉넉하게(같은 시야)
  for (let t = 0; t < AIR.TANK_MS; t += 1000) clock.advance(1000);
  let s = game.buildSnapshot(c);
  assert.equal(s.self.air, 0);
  assert.equal(c.alive, true);
  clock.advance(1500);
  s = game.buildSnapshot(c);
  assert.ok(s.self.suffocate >= 1400, '질식 중');
  assert.ok(s.self.speedMul < 0.7 && s.self.speedMul > AIR.SUFFOCATE_MIN_SPEED, `speedMul ${s.self.speedMul}`);
  clock.advance(AIR.SUFFOCATE_MS);
  assert.equal(c.alive, false);
  assert.equal(game.bodies.length, 0, '시체 없음');
  assert.equal(game.sandPiles.length, 1);
  const sd = game.buildSnapshot(d);
  assert.equal(sd.sandPiles?.length, 1, '보이는 사람에게 모래 더미');
  assert.equal(sd.bodies.length, 0);
  assert.equal(game.report(d.id).ok, false, '모래 더미는 신고 대상이 아님');
});

test('사막: 들어가는 작업 중이어도 시간이 다 되면 질식 · 체험 봇·유령은 해당 없음', () => {
  const { game, clock, list: [, c] } = playing('desert');
  doAirlock(game, clock, c, 'out');
  passTransit(clock);
  c.air = 500;
  const obj = game.map.objects.find((o) => o.type === 'airlock' && o.side === 'in');
  assert.equal(game.startMission(c.id, { missionId: obj.id }).ok, true);
  clock.advance(600 + AIR.SUFFOCATE_MS + 100);
  assert.equal(c.alive, false);
  assert.equal(c.missionSession, null);
  // 유령은 산소통이 없다
  const s = game.buildSnapshot(c);
  assert.equal(s.self.air, undefined);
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
  const need = Math.min(min, Math.max(1, Math.floor(game.settings.missionsPerPlayer / 2)));
  for (const p of game.playerList()) {
    if (p.roleId !== 'citizen') continue;
    assert.ok(p.missions.filter((x) => isOutdoorMission(x.missionId)).length >= need);
  }
  assert.equal(getMap('ship').hasOutdoor, false);
});

test('맵 설정: 온실·사막을 고르면 그 맵으로 시작 · 미션은 그 맵 것만', () => {
  for (const id of ['greenhouse', 'desert', 'canyon']) {
    const { game } = playing(id);
    assert.equal(game.map.id, id);
    const prefix = { greenhouse: 'gh_', desert: 'ds_', canyon: 'cn_' }[id];
    for (const p of game.playerList()) for (const x of p.missions) assert.ok(x.missionId.startsWith(prefix), x.missionId);
  }
});

test('미션 배정: 연계(단계 2개 이상) 미션은 정확히 floor(n/2)개', () => {
  for (const mapId of ['ship', 'greenhouse', 'desert', 'canyon']) {
    const pool = themeOf(mapId).missions;
    for (const n of [2, 3, 4, 6]) {
      for (let seed = 1; seed <= 20; seed++) {
        const ids = pickMissions(n, seededRand(seed), pool, { minOutdoor: themeOf(mapId).minOutdoor ?? 0 });
        assert.equal(ids.length, n);
        assert.equal(new Set(ids).size, n);
        assert.equal(ids.filter((id) => getMission(id).steps.length > 1).length, Math.floor(n / 2), `${mapId} n=${n} seed=${seed}`);
      }
    }
  }
});

/* ───────── 협곡 기지: 협곡 타일 · 케이블카 ───────── */
const passRide = (clock, ms) => { for (let t = 0; t <= ms + 100; t += 50) clock.advance(50); };

test('협곡: 협곡 칸은 못 지나가도 건너편이 보인다 · 메사(허브)는 케이블 또는 남쪽 아랫길로 · 북쪽 터널로 양쪽이 이어짐', async () => {
  const { hasLineOfSight, isSolidTile } = await import('../shared/physics.js');
  const { game } = playing('canyon');
  const map = game.map;
  const at = (x, y) => map.tiles[y * map.width + x];
  assert.equal(at(64, 45), 5, '협곡');
  assert.equal(isSolidTile(game.grid, 64, 45), true);
  // 서쪽 승강장 끝에서 메사가 보인다(협곡 위로 시야가 열림)
  assert.equal(hasLineOfSight(game.grid, 58.5 * TS, 45.5 * TS, 69.5 * TS, 45.5 * TS), true);
  assert.equal(map.cables.length, 2);
  // 메사 둘레는 남쪽 계단(x 71~73, 가운데보다 왼편)만 빼고 협곡
  const hub = map.rooms.find((r) => r.id === 'cn_hub');
  for (let x = hub.x - 1; x <= hub.x + hub.w; x++) {
    assert.equal(at(x, hub.y - 1), 5);
    assert.equal(at(x, hub.y + hub.h), x >= 71 && x <= 73 ? 3 : 5, `메사 남쪽 ${x}`);
  }
  // 아랫길은 곧은 T자가 아니다: 메사 바로 아래 가운데 줄과 옛 일자 길 자리는 협곡, 바닥 길(행 78~80)로 돌아간다
  for (const [x, y] of [[75, 52], [70, 73], [85, 73]]) assert.equal(at(x, y), 5, `협곡 ${x},${y}`);
  for (const [x, y] of [[63, 76], [70, 79], [81, 72], [76, 60]]) assert.equal(at(x, y), 3, `아랫길 ${x},${y}`);
  // 케이블 없이(지진) 걸어서 양쪽 승강장 → 메사 관제소까지 갈 수 있다
  const walk = (i) => { const t = map.tiles[i]; return t === 2 || t === 3; };
  const seen = new Uint8Array(map.width * map.height);
  const start = 53 + 45 * map.width; // 서쪽 승강장
  const q = [start]; seen[start] = 1;
  while (q.length) {
    const i = q.pop(), x = i % map.width, y = (i - x) / map.width;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = nx + ny * map.width;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || seen[j] || !walk(j)) continue;
      seen[j] = 1; q.push(j);
    }
  }
  assert.equal(seen[70 + 45 * map.width], 1, '걸어서 메사 관제소(긴급 테이블 옆)');
  assert.equal(seen[96 + 45 * map.width], 1, '걸어서 동쪽 승강장');
  // 터널은 협곡 위(바위 속)를 가로지른다
  for (let x = 60; x < 90; x++) assert.equal(at(x, 8), 3, `터널 ${x}`);
});

test('협곡: 케이블카 — 승강 지점에서 E면 미니게임 없이 건너감 · 타는 동안 킬·신고·이동 불가 · 다른 사람에겐 곤돌라로 보임', async () => {
  const { cableRideMs } = await import('../shared/constants.js');
  const { game, clock, list: [m, c, d] } = playing('canyon');
  const map = game.map;
  const cw = map.cables.find((x) => x.id === 'cw');
  const objB = map.objects.find((o) => o.id === 'cable:cw:b'); // 메사 쪽
  assert.equal(objB.roomId, 'cn_hub');
  [c.x, c.y] = [objB.x * TS + 10, objB.y * TS];
  assert.equal(game.startMission(c.id, { missionId: 'cable:cw:b' }).ok, true);
  assert.equal(c.missionSession, null, '퍼즐 없음');
  assert.equal(c.transit.kind, 'cable');
  assert.equal(game.startMission(c.id, { missionId: 'cable:cw:b' }).reason, 'busy');
  // 가운데쯤: 협곡 위
  clock.advance(cableRideMs(cw) / 2);
  assert.ok(c.x / TS < objB.x - 2 && c.x / TS > cw.a.x + 2, `협곡 위 ${c.x / TS}`);
  // 마피아가 바로 옆이어도 못 죽인다
  [m.x, m.y] = [c.x + 20, c.y];
  m.cooldowns.kill = 0;
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).reason, 'noTarget');
  // 다른 사람에게는 곤돌라와 함께 보인다
  [d.x, d.y] = [c.x - 2 * TS, c.y];
  assert.equal(game.buildSnapshot(d).others.find((o) => o.id === c.id)?.cable, true);
  assert.equal(game.buildSnapshot(c).self.transit.kind, 'cable');
  passRide(clock, cableRideMs(cw));
  assert.equal(c.transit, null);
  assert.ok(Math.hypot(c.x / TS - cw.a.x, c.y / TS - cw.a.y) < 0.05, '서쪽 승강 지점');
  assert.equal(c.roomId, 'cn_cable_w');
  // 멀면 못 탄다
  [c.x, c.y] = [cw.a.x * TS + 4 * TS, cw.a.y * TS];
  assert.equal(game.startMission(c.id, { missionId: 'cable:cw:a' }).reason, 'range');
});

test('협곡: 지진(제한 시간) 중엔 케이블을 새로 못 탐 · 일식은 시민 시야만 줄임', () => {
  const { game, clock, list: [m, c] } = playing('canyon');
  assert.equal(SABOTAGE.CRISES.cn_quake.timed, true);
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  assert.equal(game.requestSabotage(m.id, { kind: 'cn_quake' }).ok, true);
  const obj = game.map.objects.find((o) => o.id === 'cable:ce:a');
  [c.x, c.y] = [obj.x * TS, obj.y * TS];
  assert.equal(game.startMission(c.id, { missionId: obj.id }).reason, 'cableDown');
  // 수정 동굴에서 고치면 다시 탈 수 있다
  const fix = game.map.objects.find((o) => o.type === 'fix' && o.kind === 'cn_quake');
  [c.x, c.y] = [fix.x * TS, fix.y * TS];
  assert.equal(game.startMission(c.id, { missionId: 'sabotage:cn_quake' }).ok, true);
  const shades = c.missionSession.secret.shades;
  clock.advance(getMissionType('crystal').minMs({ count: 6 }) + 10);
  const order = shades.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  assert.equal(game.submitMission(c.id, { answer: { order } }).ok, true);
  [c.x, c.y] = [obj.x * TS, obj.y * TS];
  clock.advance(1000);
  assert.equal(game.startMission(c.id, { missionId: obj.id }).ok, true);
});

/* ───────── 맵 무작위 ───────── */
test('맵 무작위: 최근에 한 맵일수록 덜 나온다 · 모든 맵이 나올 수 있다', async () => {
  const { pickRandomMap } = await import('../server/lobby.js');
  const { MAP_IDS } = await import('../shared/theme.js');
  const rand = seededRand(7);
  const count = Object.fromEntries(MAP_IDS.map((id) => [id, 0]));
  const last = MAP_IDS[0];
  for (let i = 0; i < 3000; i++) count[pickRandomMap([last], rand)] += 1;
  for (const id of MAP_IDS) assert.ok(count[id] > 0, id);
  for (const id of MAP_IDS.slice(1)) assert.ok(count[last] < count[id] / 3, `직전 맵(${last})이 ${id}보다 훨씬 적게`);
});

test('맵 무작위: 시작하면 실제 맵으로 바뀌고 대기실로 돌아오면 다시 무작위', async () => {
  const { Lobby } = await import('../server/lobby.js');
  const { setupRoom } = await import('./_helpers.js');
  const { MAP_IDS } = await import('../shared/theme.js');
  const { lobby, host, room, clock } = setupRoom(Lobby, 4, { rand: seededRand(3) });
  lobby.handle(host, { t: 'setSettings', settings: { map: 'random' } });
  assert.equal(room.settings.map, 'random');
  lobby.handle(host, { t: 'startGame' });
  assert.ok(MAP_IDS.includes(room.settings.map), room.settings.map);
  assert.equal(room.game.map.id ?? room.settings.map, room.settings.map);
  clock.advance(START);
  lobby.handle(host, { t: 'backToLobby' });
  assert.equal(room.settings.map, 'random');
  assert.equal(room.mapHistory.length, 1);
});

test('사원: 돌 굴리기 — 돌문이 열린 뒤 길을 따라 굴러와 치이면 시체 없이 가루(신고 불가) · 길 밖은 안전 · 쿨타임', () => {
  const { game, clock, list: [m, c, d, e] } = playing('temple');
  const track = game.map.boulders.find((b) => b.id === 'north');
  assert.equal(game.requestSabotage(c.id, { kind: 'boulder', trackId: 'north' }).ok, false, '시민은 못 굴림');
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  // c = 회랑 한가운데(길 위) · d = 회랑 옆 방(길 밖, 구경꾼) · e = 회랑 끝 가장자리(길 위, 벽에 붙어도 치임)
  [c.x, c.y] = [90 * TS, 22.5 * TS];
  [e.x, e.y] = [60.5 * TS, 21 * TS + WORLD.PLAYER_RADIUS + 1];
  const hub = game.map.rooms.find((r) => r.id === 'tp_hub');
  [d.x, d.y] = center(hub);
  assert.equal(game.requestSabotage(m.id, { kind: 'boulder', trackId: 'nope' }).ok, false, '없는 길');
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.requestSabotage(m.id, { kind: 'boulder', trackId: 'north' }).ok, true);
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.requestSabotage(m.id, { kind: 'boulder', trackId: 'west' }).reason, 'active', '한 번에 돌 하나');
  const s0 = game.buildSnapshot(d);
  assert.equal(s0.rolling?.[0]?.track, 'north', '모두에게 굴러가는 돌이 보인다');
  assert.equal(s0.boulderReadyMs, undefined, '시민은 쿨타임을 모른다');
  assert.equal(game.buildSnapshot(m).boulderReadyMs, -1);
  clock.advance(BOULDER.WARN_MS - 50);
  assert.equal(c.alive, true, '돌문이 열리는 동안은 아직');
  // 돌은 동쪽 끝(127)에서 서쪽으로 — c 지점(127 - 90 = 37타일)까지 굴러가는 시간 + 여유
  for (let t = 0; t < ((127 - 90) / BOULDER.SPEED_TILES) * 1000 + 300; t += 50) clock.advance(50);
  assert.equal(c.alive, false, '치이면 죽는다');
  assert.equal(e.alive, true, '아직 안 온 곳은 살아 있다');
  for (let t = 0; t < ((90 - 60) / BOULDER.SPEED_TILES) * 1000 + 300; t += 50) clock.advance(50);
  assert.equal(e.alive, false, '가장자리에 붙어도 3칸 회랑은 피할 곳이 없다');
  assert.equal(d.alive, true, '길 밖은 안전');
  assert.equal(game.bodies.length, 0, '시체 없음');
  assert.equal(game.sandPiles.length, 2, '가루 더미');
  assert.equal(game.report(d.id).ok, false, '가루는 신고 못 함');
  clock.advance(boulderTotalMs(track));
  assert.equal(game.buildSnapshot(d).rolling, undefined, '돌은 부서져 사라짐');
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  const r = game.requestSabotage(m.id, { kind: 'boulder', trackId: 'west' });
  assert.equal(r.reason, 'cooldown');
  assert.ok(r.remainingMs > 10_000, '돌이 부서진 뒤부터 공용 쿨타임');
});

test('사원: 돌 길은 3칸 회랑·방 바닥 위 · 벤트 안·유령은 안 치임 · 회의가 열리면 돌은 사라짐', () => {
  const { game, clock, list: [m, c, d] } = playing('temple');
  for (const b of game.map.boulders) {
    assert.ok(b.length > 30, `${b.id} 길이`);
    for (let s = 0; s <= b.length; s += 1) {
      const pt = pointOnTrack(b, s);
      const t = game.map.tiles[Math.floor(pt.y) * game.map.width + Math.floor(pt.x)];
      assert.ok(t === 2 || t === 3, `${b.id} ${s}`);
    }
  }
  clock.advance(DEFAULT_SETTINGS.sabotageInitialCooldown * 1000);
  const vent = game.map.vents[0];
  [m.x, m.y] = [vent.x * TS, vent.y * TS];
  [c.x, c.y] = [118 * TS, 22.5 * TS];
  c.vent = vent.id; // 벤트 안
  [d.x, d.y] = [116 * TS, 22.5 * TS];
  assert.equal(game.requestSabotage(m.id, { kind: 'boulder', trackId: 'north' }).ok, true);
  for (let t = 0; t < BOULDER.WARN_MS + 2500; t += 50) clock.advance(50);
  assert.equal(c.alive, true, '벤트 안은 안전');
  assert.equal(d.alive, false);
  assert.equal(game.buildSnapshot(m).rolling?.length, 1);
  const hub = game.map.rooms.find((r) => r.id === 'tp_hub');
  c.vent = null;
  [c.x, c.y] = center(hub);
  clock.advance(SABOTAGE.ACTION_GAP_MS + 1);
  assert.equal(game.report(c.id).ok, false, '가루는 신고 불가');
  [c.x, c.y] = [game.map.emergency.x * TS, (game.map.emergency.y + 2.6) * TS];
  assert.equal(game.emergencyButton(c.id).ok, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
  assert.equal(game.boulders.active, null, '회의가 열리면 굴러가던 돌은 사라진다');
});
