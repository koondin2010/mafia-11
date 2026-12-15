// specimen — 표본 판별(협곡 기지 연구실·의무실·식당). 외계 생물 표본 중 딱 하나만 다르다(몸 모양·눈 수·점 수·촉수 수 중 하나). 그것을 고른다. rounds번.
// params { rounds: 2~3, count: 6 } · 퍼즐 { rounds:[[{b,e,s,t}…]] } · 답 { picks:[번호…] }
import { MISSION } from '../../../shared/constants.js';

const RANGE = { b: [0, 2], e: [1, 3], s: [0, 3], t: [2, 4] };
const KEYS = Object.keys(RANGE);
const pick = (rand, [lo, hi]) => lo + rand(hi - lo + 1);

export default {
  id: 'specimen',
  generate(params, rand) {
    const rounds = [], odd = [];
    for (let r = 0; r < params.rounds; r++) {
      const base = Object.fromEntries(KEYS.map((k) => [k, pick(rand, RANGE[k])]));
      const items = Array.from({ length: params.count }, () => ({ ...base }));
      const o = rand(params.count);
      const k = KEYS[rand(KEYS.length)];
      let v;
      do v = pick(rand, RANGE[k]); while (v === base[k]);
      items[o][k] = v;
      rounds.push(items);
      odd.push(o);
    }
    return { publicPuzzle: { rounds }, secret: { odd } };
  },
  minMs(params) { return MISSION.MIN_MS.specimenPer * params.rounds; },
  check(secret, answer) {
    const p = answer?.picks;
    return Array.isArray(p) && p.length === secret.odd.length && p.every((v, i) => v === secret.odd[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
