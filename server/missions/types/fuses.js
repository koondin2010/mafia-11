// fuses — 퓨즈 교체(사막 기지, 벽 퓨즈함). 끊어진 퓨즈 칸에 같은 숫자(암페어)의 새 퓨즈를 끌어 넣는다.
// params { slots: 5~8, blown: 2~3 } · 퍼즐 { amps:[칸마다], blown:[칸 번호], tray:[새 퓨즈 암페어 — 정답 + 미끼 2개, 섞임] }
// 답 { fill: [[칸, 쟁반 번호]…] } — 끊어진 칸마다 정확히 하나, 쟁반 퓨즈는 한 번만, 암페어가 같아야
import { MISSION } from '../../../shared/constants.js';

const AMPS = [5, 10, 15, 20, 25, 30];

export default {
  id: 'fuses',
  generate(params, rand) {
    const amps = Array.from({ length: params.slots }, () => AMPS[rand(AMPS.length)]);
    const blownSet = new Set();
    while (blownSet.size < params.blown) blownSet.add(rand(params.slots));
    const blown = [...blownSet].sort((a, b) => a - b);
    const tray = blown.map((i) => amps[i]);
    while (tray.length < params.blown + 2) { const a = AMPS[rand(AMPS.length)]; if (!blown.some((i) => amps[i] === a)) tray.push(a); }
    for (let i = tray.length - 1; i > 0; i--) { const j = rand(i + 1); [tray[i], tray[j]] = [tray[j], tray[i]]; }
    return { publicPuzzle: { amps, blown, tray }, secret: { amps, blown, tray } };
  },
  minMs(params) { return MISSION.MIN_MS.fusesPer * params.blown; },
  check(secret, answer) {
    const f = answer?.fill;
    if (!Array.isArray(f) || f.length !== secret.blown.length) return false;
    const slots = new Set(), used = new Set();
    for (const pair of f) {
      if (!Array.isArray(pair) || pair.length !== 2) return false;
      const [slot, t] = pair;
      if (!secret.blown.includes(slot) || slots.has(slot) || !Number.isInteger(t) || t < 0 || t >= secret.tray.length || used.has(t)) return false;
      if (secret.tray[t] !== secret.amps[slot]) return false;
      slots.add(slot); used.add(t);
    }
    return true;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
