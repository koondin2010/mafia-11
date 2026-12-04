// 맵 레지스트리. 새 맵 = 레이아웃 파일 1개 + LAYOUTS에 한 줄.
import { buildMap, serializeMap } from './buildMap.js';
import { validateMap } from './validateMap.js';
import { SETTINGS_SCHEMA } from '../../shared/constants.js';
import shipLayout from './shipLayout.js';

const LAYOUTS = [shipLayout];

const maps = new Map();
const serialized = new Map();

/** 모든 맵을 빌드하고 검증. 실패하면 이유를 담아 에러를 던진다(부팅 중단). */
export function loadMaps() {
  if (maps.size) return maps;
  for (const layout of LAYOUTS) {
    const map = buildMap(layout, { maxPlayers: SETTINGS_SCHEMA.maxPlayers.max });
    const result = validateMap(map);
    if (!result.ok) {
      throw new Error(`[map] '${layout.id}' 맵 검증 실패:\n  - ${result.errors.join('\n  - ')}`);
    }
    map.stats = result.stats;
    maps.set(map.id, map);
    serialized.set(map.id, serializeMap(map));
  }
  return maps;
}

export function getMap(id) {
  loadMaps();
  const m = maps.get(id);
  if (!m) throw new Error(`[map] 등록되지 않은 맵: ${id}`);
  return m;
}

export function getSerializedMap(id) {
  loadMaps();
  return serialized.get(id) ?? null;
}

export function listMapIds() {
  loadMaps();
  return [...maps.keys()];
}
