// bloom — 꽃 순서(외계 온실). 꽃이 하나씩 피었다 지는 순서를 보고 그대로 누른다.
// params { flowers: 5~6, length: 4~5 } · 퍼즐 { flowers, order:[꽃 번호…] } · 답 { order } (같은 순서)
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'bloom',
  generate(params, rand) {
    const order = [];
    while (order.length < params.length) {
      const f = rand(params.flowers);
      if (f !== order[order.length - 1]) order.push(f); // 같은 꽃이 연달아 피지 않게
    }
    return { publicPuzzle: { flowers: params.flowers, order }, secret: { order } };
  },
  minMs(params) { return MISSION.MIN_MS.bloomPer * params.length; },
  check(secret, answer) {
    const o = answer?.order;
    return Array.isArray(o) && o.length === secret.order.length && o.every((v, i) => v === secret.order[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
