// 시야 필터링 — 스냅샷에 넣을 다른 플레이어를 서버가 결정한다(보안의 핵심).
// 조건: 수신자 시야 반경 안 + 타일 DDA 직선이 벽에 막히지 않음.
import { WORLD } from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/physics.js';

/** 직업의 visionSetting 속성 → 설정값(타일). 직업 ID로 분기하지 않는다. */
export function visionRadiusTiles(role, settings) {
  return settings[role.visionSetting];
}

// 직선 시야 판정은 클라(킬 대상 표시)와 같은 함수를 쓰도록 shared/physics.js에 있다.
export { hasLineOfSight };

export function canSee(grid, viewer, target, radiusTiles) {
  const r = radiusTiles * WORLD.TILE;
  const dx = target.x - viewer.x, dy = target.y - viewer.y;
  if (dx * dx + dy * dy > r * r) return false;
  return hasLineOfSight(grid, viewer.x, viewer.y, target.x, target.y);
}
