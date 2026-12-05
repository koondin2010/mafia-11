import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, MISSIONS, MINIGAME_TYPES, EMERGENCY_LOCATION_ID, missionsAt, themeSummary, allSteps } from '../shared/theme.js';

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
  // 미니게임이 골고루: 유형마다 하나 이상, 숫자 입력(code)은 없다
  for (const t of Object.keys(MINIGAME_TYPES)) assert.ok(allSteps().some((s) => s.type === t), t);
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
