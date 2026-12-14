// seeds — 씨앗 분류(외계 온실). 쟁반의 씨앗(모양 3종)을 같은 모양 서랍으로 옮긴다.
// params { count: 6~8 } · 퍼즐 { kinds:[0~2], bins: [서랍 모양 0~2 — 섞인 순서] } · 답 { put: [서랍 번호…] } (씨앗마다)
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'seeds',
  generate(params, rand) {
    const kinds = Array.from({ length: params.count }, () => rand(3));
    for (let k = 0; k < 3; k++) if (!kinds.includes(k)) kinds[rand(params.count)] = k; // 세 모양이 다 나오게(작은 판은 덮어쓸 수 있음)
    const bins = [0, 1, 2];
    for (let i = 2; i > 0; i--) { const j = rand(i + 1); [bins[i], bins[j]] = [bins[j], bins[i]]; }
    return { publicPuzzle: { kinds, bins }, secret: { kinds, bins } };
  },
  minMs(params) { return MISSION.MIN_MS.seedsPer * params.count; },
  check(secret, answer) {
    const p = answer?.put;
    return Array.isArray(p) && p.length === secret.kinds.length && p.every((b, i) => Number.isInteger(b) && secret.bins[b] === secret.kinds[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
