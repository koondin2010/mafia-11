import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, MISSIONS, MINIGAME_TYPES, EMERGENCY_LOCATION_ID, missionsAt, themeSummary, allSteps, MAP_IDS, missionsOf, locationsOf, isOutdoorMission, themeOf } from '../shared/theme.js';

test('우주선 장소 15곳, 중앙 허브 포함, id 중복 없음', () => {
  assert.equal(LOCATIONS.length, 15);
  assert.equal(new Set(LOCATIONS.map((l) => l.id)).size, 15);
  assert.ok(LOCATIONS.some((l) => l.id === EMERGENCY_LOCATION_ID && l.id === 'hub'));
});

test('미션: 단계 구조 · 장소/유형/params 범위 · 장소당 1~3개 · 단계 합계 25 이상', () => {
  assert.ok(MISSIONS.length >= 12 && MISSIONS.length <= 26);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.ok(m.name && m.desc && m.steps.length >= 1, m.id);
    for (const s of m.steps) {
      assert.ok(LOCATIONS.some((l) => l.id === s.roomId), `${m.id}: ${s.roomId}`);
      assert.ok(MINIGAME_TYPES[s.type], m.id);
      if (s.type === 'hold') assert.ok(s.params.durationMs >= 6000 && s.params.durationMs <= 12000, m.id);
      if (s.type === 'wires') assert.ok(s.params.count >= 5 && s.params.count <= 6, m.id);
      if (s.type === 'switches') assert.ok(s.params.count >= 6 && s.params.count <= 8, m.id);
      if (s.type === 'levers') assert.ok(s.params.count >= 3 && s.params.count <= 4 && s.params.tolerance >= 4 && s.params.tolerance <= 7, m.id);
      if (s.type === 'calibrate') assert.ok(s.params.count === 3 && s.params.width >= 10 && s.params.width <= 14 && s.params.periodMs >= 1400 && s.params.periodMs <= 1900, m.id);
      if (s.type === 'oxygen') assert.equal(s.roomId, 'oxygen', '산소 재가압은 산소 생성실 전용');
    }
  }
  const multi = MISSIONS.filter((m) => m.steps.length >= 2);
  assert.ok(multi.length >= 3);
  for (const m of multi) assert.equal(new Set(m.steps.map((s) => s.roomId)).size, m.steps.length, `${m.id}: 단계마다 다른 방`);
  assert.ok(allSteps().length >= 25);
  // 미니게임이 골고루: 유형마다 어느 맵에선가 하나 이상, 숫자 입력(code)은 없다
  const every = MAP_IDS.flatMap((id) => allSteps(id));
  for (const t of Object.keys(MINIGAME_TYPES)) if (!MINIGAME_TYPES[t].airlock) assert.ok(every.some((s) => s.type === t), t); // 에어록 전용(tank)은 미션이 아님
  assert.equal(MINIGAME_TYPES.code, undefined);
  for (const l of LOCATIONS) {
    const n = missionsAt(l.id).length;
    assert.ok(n >= 1 && n <= 3, `${l.id}: ${n}`);
  }
});

test('학교 관련 용어 없음', () => {
  const text = JSON.stringify({ LOCATIONS, MISSIONS, MINIGAME_TYPES }) + themeSummary();
  assert.equal(/학교|교실|급식|교무|체육관|운동장|도서관|school/i.test(text), false);
});

test('맵 여러 개: 장소·미션 id가 모든 맵에서 겹치지 않음 · 단계 방은 자기 맵 장소', () => {
  assert.deepEqual([...MAP_IDS].sort(), ['canyon', 'desert', 'greenhouse', 'ship', 'temple']);
  const locIds = MAP_IDS.flatMap((id) => locationsOf(id).map((l) => l.id));
  assert.equal(new Set(locIds).size, locIds.length);
  const misIds = MAP_IDS.flatMap((id) => missionsOf(id).map((m) => m.id));
  assert.equal(new Set(misIds).size, misIds.length);
  for (const id of MAP_IDS) {
    const locs = new Set(locationsOf(id).map((l) => l.id));
    for (const m of missionsOf(id)) for (const s of m.steps) {
      assert.ok(locs.has(s.roomId), `${id}/${m.id}: ${s.roomId}`);
      assert.ok(MINIGAME_TYPES[s.type], `${id}/${m.id}: ${s.type}`);
    }
    assert.ok(allSteps(id).length >= 18, `${id}: 단계 ${allSteps(id).length}`);
  }
});

test('맵마다 미니게임 구성이 대부분 다름 (겹치는 유형 몇 개뿐)', () => {
  const typesOf = (id) => new Set(allSteps(id).map((s) => s.type));
  const ship = typesOf('ship');
  for (const id of ['greenhouse', 'desert', 'canyon', 'temple']) {
    const own = typesOf(id);
    const shared = [...own].filter((t) => ship.has(t));
    assert.ok(shared.length <= 3, `${id}: 우주선과 겹침 ${shared}`);
    assert.ok(own.size - shared.length >= 6, `${id}: 고유 유형 ${own.size - shared.length}`);
  }
});

test('사막: 바깥 미션이 충분하고 minOutdoor 설정', () => {
  assert.ok(themeOf('desert').minOutdoor >= 1);
  assert.ok(missionsOf('desert').filter((m) => isOutdoorMission(m.id)).length >= 6);
  assert.equal(missionsOf('ship').some((m) => isOutdoorMission(m.id)), false);
});
