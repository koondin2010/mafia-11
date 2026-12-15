// plasma — 플라즈마 균형(협곡 기지). 나란히 이어진 탱크 사이 펌프를 눌러 한 칸씩 옆으로 옮겨 모든 탱크 높이를 같게 한다.
// params { tanks: 3~4 } · 퍼즐 { levels:[0~cap], cap } · 답 { moves:[[from,to]…] } — 옆 탱크로만, 서버가 그대로 다시 해 본다
import { MISSION } from '../../../shared/constants.js';

const CAP = 10;
const MAX_MOVES = 80;

export function runPlasma(levels, moves, cap = CAP) {
  const lv = levels.slice();
  for (const m of moves) {
    if (!Array.isArray(m) || m.length !== 2) return null;
    const [a, b] = m;
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= lv.length || b >= lv.length || Math.abs(a - b) !== 1) return null;
    if (lv[a] <= 0 || lv[b] >= cap) return null;
    lv[a]--; lv[b]++;
  }
  return lv;
}

export default {
  id: 'plasma',
  generate(params, rand) {
    const n = params.tanks;
    const t = 3 + rand(3);
    let levels;
    do {
      levels = Array(n).fill(t);
      for (let k = 0; k < 14; k++) {
        const a = rand(n), b = a + (rand(2) ? 1 : -1);
        if (b < 0 || b >= n || levels[a] <= 0 || levels[b] >= CAP) continue;
        levels[a]--; levels[b]++;
      }
    } while (levels.reduce((s, v) => s + Math.abs(v - t), 0) < 6);
    return { publicPuzzle: { levels, cap: CAP }, secret: { levels: levels.slice(), cap: CAP } };
  },
  minMs() { return MISSION.MIN_MS.plasma; },
  check(secret, answer) {
    const m = answer?.moves;
    if (!Array.isArray(m) || m.length > MAX_MOVES) return false;
    const lv = runPlasma(secret.levels, m, secret.cap);
    return !!lv && lv.every((v) => v === lv[0]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
