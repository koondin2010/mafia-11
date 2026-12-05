// levers — 압력 레버 정렬. 레버마다 초록 눈금(목표)이 있고, 레버를 끌어 눈금 안에 맞춘다.
// params { count: 3~4, tolerance: 4~7 } · 퍼즐 { count, targets[0~100], tolerance, start[0~100] } · 답 { values: [0~100] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'levers',
  generate(params, rand) {
    const n = params.count, tol = params.tolerance;
    const targets = Array.from({ length: n }, () => 15 + rand(71)); // 15~85
    const start = targets.map((t) => (t > 50 ? 4 + rand(14) : 82 + rand(14))); // 목표 반대편에서 시작
    return { publicPuzzle: { count: n, targets, tolerance: tol, start }, secret: { targets, tol } };
  },
  minMs(params) {
    return MISSION.MIN_MS.leversPer * params.count;
  },
  check(secret, answer) {
    const v = answer?.values;
    return Array.isArray(v) && v.length === secret.targets.length
      && v.every((x, i) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x - secret.targets[i]) <= secret.tol);
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
