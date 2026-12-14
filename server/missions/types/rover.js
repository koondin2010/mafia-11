// rover — 경로 그리기(사막 기지 탐사차·채굴 드론). 바위를 피해 출발 칸에서 깃발 칸까지 이웃 칸을 이어 그린다.
// params { cols: 6, rows: 4~5 } · 퍼즐 { cols, rows, rocks:[칸 번호], start, goal } · 답 { path:[칸 번호…] } (출발 → 깃발, 상하좌우 이웃, 바위·중복 없음)
import { MISSION } from '../../../shared/constants.js';

function reachable(cols, rows, rocks, start, goal) {
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const c = q.shift();
    if (c === goal) return true;
    const x = c % cols, y = Math.floor(c / cols);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (rocks.has(n) || seen.has(n)) continue;
      seen.add(n); q.push(n);
    }
  }
  return false;
}

export default {
  id: 'rover',
  generate(params, rand) {
    const { cols, rows } = params;
    const start = rand(rows) * cols, goal = rand(rows) * cols + cols - 1;
    let rocks;
    for (let tries = 0; tries < 50; tries++) {
      rocks = new Set();
      const want = Math.round(cols * rows * 0.3);
      while (rocks.size < want) { const c = rand(cols * rows); if (c !== start && c !== goal) rocks.add(c); }
      if (reachable(cols, rows, rocks, start, goal)) break;
      rocks = new Set();
    }
    return { publicPuzzle: { cols, rows, rocks: [...rocks].sort((a, b) => a - b), start, goal }, secret: { cols, rows, rocks: [...rocks], start, goal } };
  },
  minMs(params) { return MISSION.MIN_MS.roverPer * params.cols * params.rows; },
  check(secret, answer) {
    const p = answer?.path;
    const { cols, rows, start, goal } = secret;
    if (!Array.isArray(p) || p.length < 2 || p.length > cols * rows || p[0] !== start || p[p.length - 1] !== goal) return false;
    const rocks = new Set(secret.rocks);
    const seen = new Set();
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (!Number.isInteger(c) || c < 0 || c >= cols * rows || rocks.has(c) || seen.has(c)) return false;
      seen.add(c);
      if (i) {
        const a = p[i - 1];
        const d = Math.abs((a % cols) - (c % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(c / cols));
        if (d !== 1) return false;
      }
    }
    return true;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
