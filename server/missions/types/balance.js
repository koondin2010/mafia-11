// balance — 저울 맞추기(사막 기지). 무게 추(숫자)를 왼쪽·오른쪽 접시에 모두 나눠 올려 수평(합이 같게)을 맞춘다.
// params { weights: 5~6 } · 퍼즐 { weights:[1~12] } · 답 { sides:['L'|'R'…] } — 아무 나눔이든 합이 같으면 통과
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'balance',
  generate(params, rand) {
    const n = params.weights;
    let weights;
    for (;;) {
      weights = Array.from({ length: n - 1 }, () => 1 + rand(9));
      let diff = 0;
      weights.forEach((w) => { diff += rand(2) ? w : -w; });
      const last = Math.abs(diff);
      if (last >= 1 && last <= 12) { weights.push(last); break; }
    }
    for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [weights[i], weights[j]] = [weights[j], weights[i]]; }
    return { publicPuzzle: { weights }, secret: { weights } };
  },
  minMs(params) { return MISSION.MIN_MS.balancePer * params.weights; },
  check(secret, answer) {
    const s = answer?.sides;
    if (!Array.isArray(s) || s.length !== secret.weights.length || !s.every((v) => v === 'L' || v === 'R')) return false;
    let d = 0;
    s.forEach((v, i) => { d += v === 'L' ? secret.weights[i] : -secret.weights[i]; });
    return d === 0;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
