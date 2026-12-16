// dials — 돌 다이얼 자물쇠(고대 사원). 문 위에 새겨진 열쇠 문양을 보고, 다이얼마다 ▲▼로 돌려 같은 문양을 창에 맞춘다.
// params { count: 3~4 } · 퍼즐 { target:[문양 0~5], start:[문양 0~5] } · 답 { values:[문양…] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'dials',
  generate(params, rand) {
    const target = Array.from({ length: params.count }, () => rand(6));
    const start = target.map((t) => (t + 1 + rand(5)) % 6);
    return { publicPuzzle: { target, start }, secret: { target } };
  },
  minMs(params) { return MISSION.MIN_MS.dialsPer * params.count; },
  check(secret, answer) {
    const v = answer?.values;
    return Array.isArray(v) && v.length === secret.target.length && v.every((x, i) => x === secret.target[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
