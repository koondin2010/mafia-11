// solar — 패널 각도(사막 기지). 하늘의 해를 향해 패널마다 돌린다. 패널 위치가 달라 맞는 각도도 다르다.
// params { count: 3~4, tolerance: 6~9 } · 퍼즐 { sun:{x,y}, panels:[{x,y}], start:[각도], tolerance } · 답 { angles:[도] }
// 각도 = 패널 중심 → 해 방향(도, atan2 — 0 = 오른쪽, -90 = 위). 좌표는 0~100
import { MISSION } from '../../../shared/constants.js';

export const solarTarget = (sun, p) => (Math.atan2(sun.y - p.y, sun.x - p.x) * 180) / Math.PI;
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

export default {
  id: 'solar',
  generate(params, rand) {
    const n = params.count;
    const sun = { x: 15 + rand(71), y: 8 + rand(8) };
    const panels = Array.from({ length: n }, (_, i) => ({ x: Math.round(((i + 0.5) / n) * 100), y: 72 + rand(10) }));
    const start = panels.map((p) => Math.round(solarTarget(sun, p) + (rand(2) ? 1 : -1) * (45 + rand(60))));
    return { publicPuzzle: { sun, panels, start, tolerance: params.tolerance }, secret: { sun, panels, tol: params.tolerance } };
  },
  minMs(params) { return MISSION.MIN_MS.solarPer * params.count; },
  check(secret, answer) {
    const a = answer?.angles;
    return Array.isArray(a) && a.length === secret.panels.length
      && a.every((v, i) => typeof v === 'number' && Number.isFinite(v) && angDiff(v, solarTarget(secret.sun, secret.panels[i])) <= secret.tol);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
