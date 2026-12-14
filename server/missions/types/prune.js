// prune — 가지치기(외계 온실). 덩굴의 잎 중 시든 잎(bad)만 골라 자른다. 싱싱한 잎을 자르면 틀림.
// params { leaves: 8~12, bad: 3~5 } · 퍼즐 { leaves:[{x,y,a,s,bad}] } · 답 { cut: [잎 번호] } (= 시든 잎 전부, 순서 무관)
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'prune',
  generate(params, rand) {
    const n = params.leaves;
    const badSet = new Set();
    while (badSet.size < Math.min(params.bad, n - 1)) badSet.add(rand(n));
    // 줄기 따라 좌우로 번갈아 붙은 잎(0~100 좌표, 각도·크기)
    const leaves = Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n;
      const side = i % 2 ? 1 : -1;
      return { x: 50 + side * (14 + rand(16)), y: 92 - t * 84, a: side * (20 + rand(40)), s: 0.85 + rand(30) / 100, bad: badSet.has(i) };
    });
    return { publicPuzzle: { leaves }, secret: { bad: [...badSet].sort((a, b) => a - b) } };
  },
  minMs(params) { return MISSION.MIN_MS.prunePer * params.leaves; },
  check(secret, answer) {
    const c = answer?.cut;
    if (!Array.isArray(c) || c.length !== secret.bad.length) return false;
    const got = [...new Set(c)].sort((a, b) => a - b);
    return got.length === secret.bad.length && got.every((v, i) => v === secret.bad[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
