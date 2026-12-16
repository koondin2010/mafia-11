// scanner — 유물 탐지기(고대 사원 발굴 본부). 땅 격자를 눌러 탐지하면 가장 가까운 유물까지의 신호(막대 0~3)가 뜬다. 묻힌 유물을 모두 찾는다.
// params { cols: 6, rows: 4, finds: 2 } · 퍼즐 { cols, rows, spots:[칸 번호] } · 답 { found:[칸 번호…] } — 같은 집합
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'scanner',
  generate(params, rand) {
    const { cols, rows, finds } = params;
    const spots = new Set();
    while (spots.size < finds) spots.add(rand(cols * rows));
    const list = [...spots].sort((a, b) => a - b);
    return { publicPuzzle: { cols, rows, spots: list }, secret: { spots: list } };
  },
  minMs(params) { return MISSION.MIN_MS.scannerPer * params.finds; },
  check(secret, answer) {
    const f = answer?.found;
    if (!Array.isArray(f) || f.length !== secret.spots.length) return false;
    const got = [...new Set(f)].sort((a, b) => a - b);
    return got.length === secret.spots.length && got.every((v, i) => v === secret.spots[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
