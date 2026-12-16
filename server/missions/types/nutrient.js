// nutrient — 빛·양액 배합(외계 온실). 세 가지(빨강·초록·파랑 빛 / 양액)를 섞어 견본 색을 만든다. 일치도 막대가 같이 보인다.
// params { tolerance: 10~14 } · 퍼즐 { target:[r,g,b 0~100], start:[…], tolerance } · 답 { values:[r,g,b] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'nutrient',
  generate(params, rand) {
    const target = [0, 0, 0].map(() => 15 + rand(71));
    const start = target.map((t) => (t > 50 ? 5 + rand(15) : 80 + rand(15)));
    return { publicPuzzle: { target, start, tolerance: params.tolerance }, secret: { target, tol: params.tolerance } };
  },
  minMs() { return MISSION.MIN_MS.nutrient; },
  check(secret, answer) {
    const v = answer?.values;
    return Array.isArray(v) && v.length === 3 && v.every((x, i) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x - secret.target[i]) <= secret.tol);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
