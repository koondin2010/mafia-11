// drill — 시추 코어(협곡 기지). 드릴을 누르고 있으면 내려가고, 표시된 지층(띠) 안에서 떼면 시료 하나. samples번.
// params { samples: 2~3, band: 9~13 } · 퍼즐 { targets:[{lo,hi}] } (깊이 0~100) · 답 { depths:[n…] }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'drill',
  generate(params, rand) {
    const band = params.band ?? 11;
    const targets = Array.from({ length: params.samples }, () => {
      const lo = 18 + rand(Math.max(1, 78 - band));
      return { lo, hi: lo + band };
    });
    return { publicPuzzle: { targets }, secret: { targets } };
  },
  minMs(params) { return MISSION.MIN_MS.drillPer * params.samples; },
  check(secret, answer) {
    const d = answer?.depths;
    if (!Array.isArray(d) || d.length !== secret.targets.length) return false;
    return d.every((v, i) => typeof v === 'number' && Number.isFinite(v) && v >= secret.targets[i].lo && v <= secret.targets[i].hi);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
