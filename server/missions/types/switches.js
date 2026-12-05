// switches — 벽 배전반의 스위치 맞추기. 위쪽 표시등(목표 무늬)과 같도록 아래 토글을 켜고 끈다.
// params { count: 6~8 } · 퍼즐 { count, target[bool], start[bool] } · 답 { on: [bool] } === target
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'switches',
  generate(params, rand) {
    const n = params.count;
    const target = Array.from({ length: n }, () => rand(2) === 1);
    if (target.every((v) => !v)) target[rand(n)] = true; // 전부 꺼진 목표는 없다
    const start = Array.from({ length: n }, () => rand(2) === 1);
    // 처음부터 같은 칸이 너무 많으면 몇 개를 뒤집어 최소 절반은 손대게 한다
    let same = start.filter((v, i) => v === target[i]).length;
    for (let i = 0; i < n && same > Math.floor(n / 2); i++) if (start[i] === target[i]) { start[i] = !start[i]; same--; }
    return { publicPuzzle: { count: n, target, start }, secret: { target } };
  },
  minMs(params) {
    return MISSION.MIN_MS.switchesBase + MISSION.MIN_MS.switchesPer * params.count;
  },
  check(secret, answer) {
    const on = answer?.on;
    return Array.isArray(on) && on.length === secret.target.length && on.every((v, i) => v === secret.target[i]);
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
