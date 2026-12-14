// water — 물 주기(외계 온실). 화분(수로)마다 표시선이 있고, 물뿌리개를 누르고 있다가 표시선 근처에서 뗀다.
// params { pots: 3~4, tolerance: 5~8 } · 퍼즐 { pots, targets[20~90], tolerance } · 답 { levels: [0~100] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'water',
  generate(params, rand) {
    const targets = Array.from({ length: params.pots }, () => 30 + rand(56));
    return { publicPuzzle: { pots: params.pots, targets, tolerance: params.tolerance }, secret: { targets, tol: params.tolerance } };
  },
  minMs(params) { return MISSION.MIN_MS.waterPer * params.pots; },
  check(secret, answer) {
    const v = answer?.levels;
    return Array.isArray(v) && v.length === secret.targets.length
      && v.every((x, i) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x - secret.targets[i]) <= secret.tol);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
