// brush — 유물 털기(고대 사원 발굴). 흙에 묻힌 유물 위를 붓으로 문질러(끌기) 유물이 묻힌 칸을 모두 드러낸다.
// params { cols: 8, rows: 5, size: 5~7 } · 퍼즐 { cols, rows, art:[칸 번호], kind } · 답 { cleared:[칸 번호…] } — 유물 칸을 전부 포함
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'brush',
  generate(params, rand) {
    const { cols, rows, size } = params;
    const start = (1 + rand(rows - 2)) * cols + 1 + rand(cols - 2);
    const art = new Set([start]);
    for (let guard = 0; art.size < size && guard < 300; guard++) {
      const cur = [...art][rand(art.size)];
      const x = cur % cols, y = Math.floor(cur / cols);
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][rand(4)];
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      art.add(ny * cols + nx);
    }
    const list = [...art].sort((a, b) => a - b);
    return { publicPuzzle: { cols, rows, art: list, kind: rand(3) }, secret: { cols, rows, art: list } };
  },
  minMs() { return MISSION.MIN_MS.brush; },
  check(secret, answer) {
    const c = answer?.cleared;
    if (!Array.isArray(c) || c.length > secret.cols * secret.rows) return false;
    const got = new Set(c.filter((v) => Number.isInteger(v)));
    return secret.art.every((v) => got.has(v));
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
