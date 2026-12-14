// pipes — 배관 돌리기(외계 온실 관개 · 포자 위기 환기 덕트). 조각을 눌러 돌려 왼쪽 입구에서 오른쪽 출구까지 길을 잇는다.
// params { cols: 4~5, rows: 3~4 } · 퍼즐 { cols, rows, tiles:[{kind:'I'|'L'}], rots:[0~3 시작 회전], startRow, endRow } · 답 { rots:[0~3] }
// 판정은 정답 비교가 아니라 물길 시뮬레이션(shared/pipes.js traceFlow) — 다른 길로 이어도 통과
import { MISSION } from '../../../shared/constants.js';
import { traceFlow, DIRS } from '../../../shared/pipes.js';

function shapeFor(a, b) { // 두 열림 방향 → { kind, rot }
  const s = [a, b].sort((x, y) => x - y);
  if (s[0] === 1 && s[1] === 3) return { kind: 'I', rot: 0 };
  if (s[0] === 0 && s[1] === 2) return { kind: 'I', rot: 1 };
  if (s[0] === 0 && s[1] === 1) return { kind: 'L', rot: 0 };
  if (s[0] === 1 && s[1] === 2) return { kind: 'L', rot: 1 };
  if (s[0] === 2 && s[1] === 3) return { kind: 'L', rot: 2 };
  return { kind: 'L', rot: 3 }; // 0·3
}

export default {
  id: 'pipes',
  generate(params, rand) {
    const { cols, rows } = params;
    const startRow = rand(rows);
    const tiles = Array.from({ length: cols * rows }, () => ({ kind: rand(2) ? 'L' : 'I' }));
    const solved = Array.from({ length: cols * rows }, () => rand(4));
    // 열마다 목표 행으로 세로 이동 후 오른쪽 — 막히지 않는 길
    let y = startRow, from = 3;
    for (let x = 0; x < cols; x++) {
      const target = rand(rows);
      const dir = target > y ? 2 : 0;
      while (y !== target) {
        const sh = shapeFor(from, dir);
        tiles[y * cols + x] = { kind: sh.kind }; solved[y * cols + x] = sh.rot;
        y += DIRS[dir][1]; from = (dir + 2) % 4;
      }
      const sh = shapeFor(from, 1);
      tiles[y * cols + x] = { kind: sh.kind }; solved[y * cols + x] = sh.rot;
      from = 3;
    }
    const endRow = y;
    // 시작 회전: 섞되 처음부터 이어진 판은 안 된다
    const rots = solved.map((r) => (r + 1 + rand(3)) % 4);
    if (traceFlow(cols, rows, tiles, rots, startRow, endRow).ok) rots[startRow * cols] = (rots[startRow * cols] + 1) % 4;
    return { publicPuzzle: { cols, rows, tiles, rots, startRow, endRow }, secret: { cols, rows, tiles, startRow, endRow } };
  },
  minMs(params) { return MISSION.MIN_MS.pipesPer * params.cols * params.rows; },
  check(secret, answer) {
    const r = answer?.rots;
    if (!Array.isArray(r) || r.length !== secret.tiles.length || !r.every((v) => Number.isInteger(v) && v >= 0 && v < 4)) return false;
    return traceFlow(secret.cols, secret.rows, secret.tiles, r, secret.startRow, secret.endRow).ok;
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
