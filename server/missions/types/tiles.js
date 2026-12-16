// tiles — 압력판 길(고대 사원 함정 회랑). 바닥 돌판마다 문양이 새겨져 있다. 열쇠 문양 판만 밟아 아래 줄에서 맨 위 줄까지 건넌다(상하좌우로 이어서).
// params { cols: 4, rows: 5 } · 퍼즐 { cols, rows, key, grid:[문양 0~4] } · 답 { path:[칸 번호…] } — 아래 줄 → 위 줄, 이웃 칸, 전부 열쇠 문양
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'tiles',
  generate(params, rand) {
    const { cols, rows } = params;
    const key = rand(5);
    const grid = Array.from({ length: cols * rows }, () => { let v; do v = rand(5); while (v === key); return v; });
    // 아래 → 위로 구불구불한 안전한 길 하나 + 막다른 열쇠 판 몇 개
    let x = rand(cols);
    for (let y = rows - 1; y >= 0; y--) {
      grid[y * cols + x] = key;
      if (y > 0 && rand(2)) { const nx = Math.max(0, Math.min(cols - 1, x + (rand(2) ? 1 : -1))); grid[y * cols + nx] = key; x = nx; }
    }
    for (let i = 0; i < 2; i++) grid[rand(cols * rows)] = key;
    return { publicPuzzle: { cols, rows, key, grid }, secret: { cols, rows, key, grid } };
  },
  minMs(params) { return MISSION.MIN_MS.tilesPer * params.rows; },
  check(secret, answer) {
    const p = answer?.path;
    const { cols, rows, key, grid } = secret;
    if (!Array.isArray(p) || p.length < rows || p.length > cols * rows) return false;
    if (!p.every((v) => Number.isInteger(v) && v >= 0 && v < cols * rows && grid[v] === key)) return false;
    if (Math.floor(p[0] / cols) !== rows - 1 || Math.floor(p.at(-1) / cols) !== 0) return false;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i];
      if (Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) !== 1) return false;
    }
    return true;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
