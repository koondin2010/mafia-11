// hold — 누르고 있기. 퍼즐에 비밀이 없다: 서버는 "충분히 오래 걸렸는지"만 본다(설정 시간의 90% 이상).
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'hold',
  /** @returns {{ publicPuzzle: object, secret: object }} */
  generate(params) {
    return { publicPuzzle: { durationMs: params.durationMs }, secret: { durationMs: params.durationMs } };
  },
  minMs(params) {
    return Math.round(params.durationMs * MISSION.MIN_MS.holdRatio);
  },
  /** 정답 여부만. 최소 시간은 세션 처리부가 minMs로 따로 본다 */
  check(_secret, answer) {
    return answer?.held === true;
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
