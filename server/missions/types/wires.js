// wires — 배선 연결. 왼쪽 단자 i(순서 고정)는 색/기호 i, 오른쪽은 서버가 섞은 순서.
// 답: pairs [[leftIdx, rightIdx], ...] — 모든 왼쪽이 같은 색/기호의 오른쪽과 1:1로 이어져야 한다.
import { MISSION } from '../../../shared/constants.js';

function shuffled(n, rand) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  // 하나도 안 섞인 경우(전부 제자리)는 한 칸 돌린다
  if (a.every((v, i) => v === i)) a.push(a.shift());
  return a;
}

export default {
  id: 'wires',
  generate(params, rand) {
    const n = params.count;
    const right = shuffled(n, rand); // right[j] = 오른쪽 j번 단자의 색/기호 번호
    const answer = Array.from({ length: n }, (_, i) => right.indexOf(i)); // 왼쪽 i → 오른쪽 위치
    return { publicPuzzle: { count: n, right }, secret: { answer } };
  },
  minMs() {
    return MISSION.MIN_MS.wires;
  },
  check(secret, answer) {
    const pairs = answer?.pairs;
    const n = secret.answer.length;
    if (!Array.isArray(pairs) || pairs.length !== n) return false;
    const seenL = new Set(), seenR = new Set();
    for (const pr of pairs) {
      if (!Array.isArray(pr) || pr.length !== 2) return false;
      const [l, r] = pr;
      if (!Number.isInteger(l) || !Number.isInteger(r) || l < 0 || l >= n || r < 0 || r >= n) return false;
      if (seenL.has(l) || seenR.has(r)) return false;
      seenL.add(l); seenR.add(r);
      if (secret.answer[l] !== r) return false;
    }
    return true;
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
