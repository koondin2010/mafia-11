// glyphs — 석판 해독(고대 사원). 벽 석판에 새겨진 문양 줄을 보고, 아래 문양 돌을 같은 순서로 누른다(기억 아님 — 석판은 계속 보인다).
// params { length: 4~5 } · 퍼즐 { target:[문양 0~7], pad:[문양 8개 순서] } · 답 { seq:[문양…] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'glyphs',
  generate(params, rand) {
    const target = Array.from({ length: params.length }, () => rand(8));
    const pad = Array.from({ length: 8 }, (_, i) => i);
    for (let i = pad.length - 1; i > 0; i--) { const j = rand(i + 1); [pad[i], pad[j]] = [pad[j], pad[i]]; }
    return { publicPuzzle: { target, pad }, secret: { target } };
  },
  minMs(params) { return MISSION.MIN_MS.glyphsPer * params.length; },
  check(secret, answer) {
    const s = answer?.seq;
    return Array.isArray(s) && s.length === secret.target.length && s.every((v, i) => v === secret.target[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
