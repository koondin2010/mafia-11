// tank — 산소통 끼우기(사막 기지 산소 장비실 에어록 전용). 등짐 소켓에는 돌기(notch)가 하나 있고,
// 산소통 끝의 홈을 그 각도로 돌려 맞춘 뒤 밀어 끼우고 밸브를 연다. 각도가 틀리면 안 들어간다.
// params { notches: 6 } · 퍼즐 { notches, notch, start } · 답 { angle } (= notch)
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'tank',
  generate(params, rand) {
    const n = params.notches ?? 6;
    const notch = rand(n);
    const start = (notch + 1 + rand(n - 1)) % n; // 처음엔 항상 어긋나 있다
    return { publicPuzzle: { notches: n, notch, start }, secret: { notch } };
  },
  minMs() { return MISSION.MIN_MS.tank; },
  check(secret, answer) { return answer?.angle === secret.notch; },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
