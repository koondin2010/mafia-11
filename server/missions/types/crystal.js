// crystal — 수정 정렬(협곡 기지). 빛나는 정도가 다른 수정을 어두운 것부터 밝은 것 순서로 받침대에 놓는다(두 개를 눌러 자리 바꾸기).
// params { count: 5~6 } · 퍼즐 { shades:[0~100] } (지금 놓인 순서) · 답 { order:[지금 자리 번호…] } — 왼쪽부터 어두운 순
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'crystal',
  generate(params, rand) {
    const n = params.count;
    const vals = [];
    let v = 8 + rand(6);
    for (let i = 0; i < n; i++) { vals.push(v); v += 12 + rand(4); }
    let shades;
    do {
      shades = vals.slice();
      for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [shades[i], shades[j]] = [shades[j], shades[i]]; }
    } while (shades.every((s, i) => i === 0 || s > shades[i - 1]));
    return { publicPuzzle: { shades }, secret: { shades } };
  },
  minMs(params) { return MISSION.MIN_MS.crystalPer * params.count; },
  check(secret, answer) {
    const o = answer?.order;
    const n = secret.shades.length;
    if (!Array.isArray(o) || o.length !== n || new Set(o).size !== n || !o.every((i) => Number.isInteger(i) && i >= 0 && i < n)) return false;
    return o.every((idx, k) => k === 0 || secret.shades[idx] > secret.shades[o[k - 1]]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
