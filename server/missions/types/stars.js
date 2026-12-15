// stars — 별자리 잇기(협곡 기지 신호탑·관측소·격납고). 왼쪽 견본과 똑같은 선을 오른쪽 점들 사이에 긋는다.
// params { nodes: 6~7, edges: 5~6 } · 퍼즐 { nodes:[[x,y]] (0~1), target:[[a,b]] } · 답 { edges:[[a,b]…] } — 순서·방향 무관, 같은 선 집합이면 통과
import { MISSION } from '../../../shared/constants.js';

const key = ([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export default {
  id: 'stars',
  generate(params, rand) {
    const n = params.nodes;
    // 4×3 칸 중 n칸을 골라 칸 안에서 흔든다 — 점끼리 너무 붙지 않게
    const cells = Array.from({ length: 12 }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) { const j = rand(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const nodes = cells.slice(0, n).map((c) => {
      const cx = c % 4, cy = Math.floor(c / 4);
      return [+((cx + 0.25 + rand(50) / 100) / 4).toFixed(3), +((cy + 0.25 + rand(50) / 100) / 3).toFixed(3)];
    });
    // 이어진 나무(n-1) + 남는 만큼 고리 선
    const edges = new Map();
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    for (let i = 1; i < n && edges.size < params.edges; i++) {
      const e = [order[i], order[rand(i)]];
      edges.set(key(e), e[0] < e[1] ? e : [e[1], e[0]]);
    }
    for (let guard = 0; edges.size < params.edges && guard < 200; guard++) {
      const a = rand(n), b = rand(n);
      if (a === b || edges.has(key([a, b]))) continue;
      edges.set(key([a, b]), a < b ? [a, b] : [b, a]);
    }
    const target = [...edges.values()];
    return { publicPuzzle: { nodes, target }, secret: { n, target: target.map(key).sort() } };
  },
  minMs(params) { return MISSION.MIN_MS.starsPer * params.edges; },
  check(secret, answer) {
    const e = answer?.edges;
    if (!Array.isArray(e) || e.length !== secret.target.length) return false;
    if (!e.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isInteger(v) && v >= 0 && v < secret.n) && p[0] !== p[1])) return false;
    const got = [...new Set(e.map(key))].sort();
    return got.length === secret.target.length && got.every((k, i) => k === secret.target[i]);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
