// crank — 손잡이 돌리기(사막 기지 펌프·환기창 · 모래폭풍 위기 방풍 셔터). 손잡이를 원을 그리며 돌려 바퀴 수를 채운다.
// 비밀이 없는 손재주형(hold와 같다): 서버는 바퀴 수와 최소 시간(바퀴당 crankPer)만 본다.
// params { turns: 3~5 } · 퍼즐 { turns } · 답 { turns } (≥ params.turns)
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'crank',
  generate(params) { return { publicPuzzle: { turns: params.turns }, secret: { turns: params.turns } }; },
  minMs(params) { return MISSION.MIN_MS.crankPer * params.turns; },
  check(secret, answer) {
    const t = answer?.turns;
    return typeof t === 'number' && Number.isFinite(t) && t >= secret.turns && t <= secret.turns * 4;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
