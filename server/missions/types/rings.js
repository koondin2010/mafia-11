// rings — 해시계 원반(고대 사원). 겹친 돌 원반(바깥 → 안)을 눌러 한 칸(45°)씩 돌려, 모든 원반의 금빛 홈을 맨 위 태양 표시에 맞춘다.
// 바깥 원반을 돌리면 바로 안쪽 원반도 같이 한 칸 돈다(맨 안쪽은 혼자). params { rings: 3 } · 퍼즐 { start:[칸 0~7] } · 답 { turns:[원반별 누른 횟수] }
import { MISSION } from '../../../shared/constants.js';

export const ringsAfter = (start, turns) => start.map((s, i) => (s + turns[i] + (i > 0 ? turns[i - 1] : 0)) % 8);

export default {
  id: 'rings',
  generate(params, rand) {
    let start;
    do start = Array.from({ length: params.rings }, () => rand(8)); while (start.every((v) => v === 0));
    return { publicPuzzle: { start }, secret: { start } };
  },
  minMs(params) { return MISSION.MIN_MS.ringsPer * params.rings; },
  check(secret, answer) {
    const t = answer?.turns;
    if (!Array.isArray(t) || t.length !== secret.start.length || !t.every((v) => Number.isInteger(v) && v >= 0 && v < 400)) return false;
    return ringsAfter(secret.start, t).every((v) => v === 0);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
