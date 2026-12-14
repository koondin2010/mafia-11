// signal — 주파수 맞추기(사막 기지). 손잡이 두 개(주파수·세기)로 내 파형을 견본 파형에 겹친다.
// params { tolerance: 5~8 } · 퍼즐 { target:{freq,amp}(0~100), start:{freq,amp}, tolerance } · 답 { freq, amp }
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'signal',
  generate(params, rand) {
    const target = { freq: 15 + rand(71), amp: 25 + rand(61) };
    const start = { freq: target.freq > 50 ? 5 + rand(15) : 80 + rand(15), amp: target.amp > 55 ? 10 + rand(15) : 80 + rand(15) };
    return { publicPuzzle: { target, start, tolerance: params.tolerance }, secret: { target, tol: params.tolerance } };
  },
  minMs() { return MISSION.MIN_MS.signal; },
  check(secret, answer) {
    const ok = (v, t) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v - t) <= secret.tol;
    return ok(answer?.freq, secret.target.freq) && ok(answer?.amp, secret.target.amp);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
