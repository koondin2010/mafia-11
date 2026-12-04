import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, MISSIONS, MINIGAME_TYPES, EMERGENCY_LOCATION_ID, missionsAt, themeSummary } from '../shared/theme.js';

test('우주선 장소 15곳, 중앙 허브 포함, id 중복 없음', () => {
  assert.equal(LOCATIONS.length, 15);
  assert.equal(new Set(LOCATIONS.map((l) => l.id)).size, 15);
  assert.ok(LOCATIONS.some((l) => l.id === EMERGENCY_LOCATION_ID && l.id === 'hub'));
});

test('미션 12개 이상, 장소/유형 참조가 올바르고 장소당 1~3개', () => {
  assert.ok(MISSIONS.length >= 12 && MISSIONS.length <= 20);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.ok(LOCATIONS.some((l) => l.id === m.locationId), m.id);
    assert.ok(MINIGAME_TYPES[m.type], m.id);
  }
  for (const l of LOCATIONS) {
    const n = missionsAt(l.id).length;
    assert.ok(n >= 1 && n <= 3, `${l.id}: ${n}`);
  }
});

test('학교 관련 용어 없음', () => {
  const text = JSON.stringify({ LOCATIONS, MISSIONS, MINIGAME_TYPES }) + themeSummary();
  assert.equal(/학교|교실|급식|교무|체육관|운동장|도서관|school/i.test(text), false);
});
