// calibrate — 바늘 맞추기. 바늘이 0~100을 왕복하고(삼각파), 초록 구간 안에 들어왔을 때 눌러야 한다. 구간 n개를 차례로.
// 퍼즐 { zones: [{c, w}], periodMs, phase } — 바늘 위치는 needleAt(t, periodMs, phase)로 서버·클라가 같은 식을 쓴다.
// 답 { taps: [ms, ...] } (미니게임을 연 뒤 흐른 시간, 오름차순) — 서버가 그 시각의 바늘 위치를 다시 계산해 구간 안인지 본다.
import { MISSION } from '../../../shared/constants.js';
import { needleAt } from '../../../shared/needle.js';

export { needleAt };

export default {
  id: 'calibrate',
  generate(params, rand) {
    const n = params.count, w = params.width;
    const zones = Array.from({ length: n }, () => ({ c: 15 + rand(71), w }));
    const phase = rand(1000) / 1000;
    return { publicPuzzle: { zones, periodMs: params.periodMs, phase }, secret: { zones, periodMs: params.periodMs, phase } };
  },
  minMs(params) {
    return MISSION.MIN_MS.calibratePer * params.count;
  },
  check(secret, answer) {
    const taps = answer?.taps;
    if (!Array.isArray(taps) || taps.length !== secret.zones.length) return false;
    let prev = -1;
    for (let i = 0; i < taps.length; i++) {
      const t = taps[i];
      if (typeof t !== 'number' || !Number.isFinite(t) || t <= prev || t > MISSION.SESSION_TIMEOUT_MS) return false;
      prev = t;
      const z = secret.zones[i];
      const v = needleAt(t, secret.periodMs, secret.phase);
      if (Math.abs(v - z.c) > z.w / 2 + 1.5) return false; // 1.5 = 프레임 오차 여유
    }
    return true;
  },
  /** 클라 시각은 서버보다 늦게 시작하므로 마지막 탭이 서버 경과 시간보다 클 수 없다(미래 시각 위조 방지) */
  plausible(answer, elapsedMs) {
    const taps = answer?.taps;
    return !Array.isArray(taps) || !taps.length || taps[taps.length - 1] <= elapsedMs + 200;
  },
  verify(secret, answer, elapsedMs, params) {
    return this.plausible(answer, elapsedMs) && this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
