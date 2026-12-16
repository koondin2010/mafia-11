// `npm run validate-map` — 모든 맵을 빌드·검증하고 결과를 출력한다.
import { buildMap } from '../server/map/buildMap.js';
import { validateMap } from '../server/map/validateMap.js';
import shipLayout from '../server/map/shipLayout.js';
import greenhouseLayout from '../server/map/greenhouseLayout.js';
import desertLayout from '../server/map/desertLayout.js';
import canyonLayout from '../server/map/canyonLayout.js';
import templeLayout from '../server/map/templeLayout.js';
import { SETTINGS_SCHEMA } from '../shared/constants.js';

let failed = false;
for (const layout of [shipLayout, greenhouseLayout, desertLayout, canyonLayout, templeLayout]) {
  const map = buildMap(layout, { maxPlayers: SETTINGS_SCHEMA.maxPlayers.max });
  const r = validateMap(map);
  console.log(`\n[${layout.id}] ${layout.width}×${layout.height} 타일 · 방 ${map.rooms.length} · 복도 ${map.corridors.length} · 오브젝트 ${map.objects.length} · 스폰 ${map.spawns.length}`);
  if (r.ok) console.log('  ✓ 검증 통과 (도달 가능성 / 벽 위 오브젝트 / 허브 중앙 / 통로 폭 / 장소 / 미션 단계 지점 / 벤트)');
  else { failed = true; console.log('  ✗ 검증 실패'); r.errors.forEach((e) => console.log(`    - ${e}`)); }
  console.log('  허브에서 각 방 중심까지 (기본 속도):');
  for (const t of [...r.stats.travel].sort((a, b) => b.seconds - a.seconds)) {
    console.log(`    ${t.name.padEnd(8, '　')} ${String(t.tiles).padStart(5)}타일  ${String(t.seconds).padStart(4)}초`);
  }
}
process.exit(failed ? 1 : 0);
