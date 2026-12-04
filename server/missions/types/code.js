// code — 숫자 코드 입력. 코드는 화면에 보여 줘야 하므로 퍼즐에 포함된다(hideAfterMs면 클라가 잠시 뒤 가린다).
// 서버가 지키는 것: 정답 일치 + 최소 시간(0.8초 + 글자당 150ms) + 거리. 오답이면 같은 세션에서 다시 시도(코드 유지).
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'code',
  generate(params, rand) {
    let code = String(1 + rand(9)); // 첫 자리는 0이 아니게
    while (code.length < params.length) code += String(rand(10));
    return { publicPuzzle: { length: params.length, code, hideAfterMs: params.hideAfterMs ?? null }, secret: { code } };
  },
  minMs(params) {
    return MISSION.MIN_MS.codeBase + MISSION.MIN_MS.codePerChar * params.length;
  },
  check(secret, answer) {
    return typeof answer?.code === 'string' && answer.code === secret.code;
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
