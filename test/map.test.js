import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, T, roomIdAt, serializeMap } from '../server/map/buildMap.js';
import { validateMap } from '../server/map/validateMap.js';
import { getMap } from '../server/map/index.js';
import shipLayout from '../server/map/shipLayout.js';
import { LOCATIONS, allSteps } from '../shared/theme.js';
import { WORLD } from '../shared/constants.js';

const clone = () => JSON.parse(JSON.stringify(shipLayout));

test('우주선 맵: 100×64, 검증 통과', () => {
  const map = getMap('ship');
  assert.equal(map.width, 100);
  assert.equal(map.height, 64);
  const r = validateMap(map);
  assert.deepEqual(r.errors, []);
});

test('⑤⑥ 장소 15곳 전부 + 미션 단계 지점이 단계마다 그 방에 하나씩', () => {
  const map = getMap('ship');
  assert.deepEqual(map.rooms.map((r) => r.id).sort(), LOCATIONS.map((l) => l.id).sort());
  for (const st of allSteps()) {
    const found = map.objects.filter((o) => o.stationId === st.stationId);
    assert.equal(found.length, 1, st.stationId);
    assert.equal(found[0].roomId, st.roomId, st.stationId);
  }
  const ser = serializeMap(map);
  assert.equal(ser.stations.length, allSteps().length);
  assert.deepEqual(Object.keys(ser.stations[0]).sort(), ['missionId', 'roomId', 'stationId', 'stepIndex', 'type', 'wall', 'x', 'y']);
  // 벽걸이 유형(배선·배전반)은 대부분 벽에 붙어 있다
  assert.ok(ser.stations.filter((s) => s.wall).length >= 8);
  for (const s of ser.stations) if (s.wall) assert.ok(['wires', 'switches'].includes(s.type), s.stationId);
  assert.ok(map.objects.some((o) => o.id === 'emergency' && o.type === 'emergency' && o.roomId === 'hub'));
});

test('③ 허브와 긴급 버튼이 정중앙 (50,32)', () => {
  const map = getMap('ship');
  const hub = map.rooms.find((r) => r.id === 'hub');
  assert.equal(hub.x + hub.w / 2, 50);
  assert.equal(hub.y + hub.h / 2, 32);
  assert.deepEqual(map.emergency, { x: 50, y: 32 });
  assert.equal(roomIdAt(map, 50, 27), 'hub');
});

test('② 스폰은 허브 안 통과 가능한 바닥, 긴급 버튼 둘레 원형', () => {
  const map = getMap('ship');
  for (const s of map.spawns) {
    const t = map.tiles[Math.floor(s.y) * map.width + Math.floor(s.x)];
    assert.ok(t === T.ROOM || t === T.HALL);
    assert.equal(roomIdAt(map, Math.floor(s.x), Math.floor(s.y)), 'hub');
    assert.ok(Math.abs(Math.hypot(s.x - 50, s.y - 32) - WORLD.SPAWN_RADIUS_TILES) < 0.02);
  }
});

test('① 막힌 방이 있으면 검증 실패', () => {
  const l = clone();
  l.corridors = l.corridors.filter((c) => c.id !== 'lounge-bridge'); // 라운지의 유일한 입구 제거
  const r = validateMap(buildMap(l));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('관측 라운지')));
});

test('② 미션 지점이 소품 위면 검증 실패', () => {
  const l = clone();
  const reactor = l.rooms.find((r) => r.id === 'reactor');
  reactor.stations['reactor_coolant:0'] = [6, 5]; // 반응로 코어(소품) 위
  const r = validateMap(buildMap(l));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.startsWith('②')));
});

test('⑥ 미션 단계 지점이 빠지거나 다른 방에 있으면 실패', () => {
  const l = clone();
  delete l.rooms.find((r) => r.id === 'engine').stations['fuel_transfer:1'];
  const r1 = validateMap(buildMap(l));
  assert.ok(r1.errors.some((e) => e.startsWith('⑥') && e.includes('fuel_transfer:1')));
  const l2 = clone();
  l2.rooms.find((r) => r.id === 'oxygen').stations['fuel_pressure:0'] = [6, 6];
  const r2 = validateMap(buildMap(l2));
  assert.equal(r2.ok, false);
});

test('③ 허브가 중앙이 아니면 실패', () => {
  const l = clone();
  l.rooms.find((r) => r.id === 'hub').rect.x -= 4;
  assert.ok(validateMap(buildMap(l)).errors.some((e) => e.startsWith('③')));
});

test('④ 폭 2짜리 복도는 실패', () => {
  const l = clone();
  const c = l.corridors.find((x) => x.id === 'engine-fuel');
  c.w = 2;
  assert.ok(validateMap(buildMap(l)).errors.some((e) => e.startsWith('④')));
});

test('⑤ 장소가 빠지면 실패', () => {
  const l = clone();
  l.rooms = l.rooms.filter((r) => r.id !== 'airlock');
  l.corridors = l.corridors.filter((c) => c.id !== 'medbay-airlock');
  assert.ok(validateMap(buildMap(l)).errors.some((e) => e.startsWith('⑤')));
});

test('선체: 바닥이 선체 밖으로 나가면 실패, 선체 안 빈 곳은 벽', () => {
  const map = getMap('ship');
  assert.ok(Array.isArray(map.hull) && map.hull.length >= 3);
  assert.equal(map.tiles[22 * 100 + 36], T.WALL); // (36,22) 방 사이 선체 철판
  assert.equal(map.tiles[1 * 100 + 50], T.VOID); // (50,1) 선체 밖 우주
  const l = clone();
  l.hull = l.hull.map(([x, y]) => [x * 0.9, y]); // 선체를 줄여 함교가 밖으로 삐져나가게
  assert.ok(validateMap(buildMap(l)).errors.some((e) => e.includes('선체 밖')));
});

test('직렬화: 타일/방 룩업 문자열 길이 = 타일 수, 스폰은 보내지 않음', () => {
  const s = serializeMap(getMap('ship'));
  assert.equal(s.tiles.length, 100 * 64);
  assert.equal(s.roomGrid.length, 100 * 64);
  assert.equal(s.spawns, undefined);
  assert.equal(JSON.stringify(s).includes('학교'), false);
});
