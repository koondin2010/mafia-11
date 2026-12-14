// 배관 돌리기(pipes) — 서버 판정·클라 물길 표시·봇이 같은 식을 쓴다.
// 조각: 'I'(직선) rot 0 = 좌우, 1 = 위아래 / 'L'(꺾임) rot 0 = 위·오른쪽, 1 = 오른쪽·아래, 2 = 아래·왼쪽, 3 = 왼쪽·위
// 방향 0 = 위, 1 = 오른쪽, 2 = 아래, 3 = 왼쪽
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** 조각이 열린 방향 목록 */
export function openings(kind, rot) {
  if (kind === 'I') return (rot & 1) ? [0, 2] : [1, 3];
  const r = ((rot % 4) + 4) % 4;
  return [r, (r + 1) % 4];
}

/**
 * 왼쪽 startRow로 들어온 물을 따라간다. 반환 { ok, cells:[인덱스…] } — ok = 오른쪽 endRow 밖으로 나감
 * tiles[i] = { kind }, rots[i] = 회전(0~3)
 */
export function traceFlow(cols, rows, tiles, rots, startRow, endRow) {
  let x = 0, y = startRow, from = 3; // 왼쪽에서 들어옴
  const cells = [];
  const seen = new Set();
  for (let step = 0; step < cols * rows + 1; step++) {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return { ok: false, cells };
    const i = y * cols + x;
    if (seen.has(i)) return { ok: false, cells };
    seen.add(i);
    const op = openings(tiles[i].kind, rots[i]);
    if (!op.includes(from)) return { ok: false, cells };
    cells.push(i);
    const out = op[0] === from ? op[1] : op[0];
    if (out === 1 && x === cols - 1) return { ok: y === endRow, cells };
    x += DIRS[out][0]; y += DIRS[out][1];
    from = (out + 2) % 4;
  }
  return { ok: false, cells };
}

/** 같은 열림을 만드는 회전값들 중 하나라도 맞으면 된다 — 정답 회전(직선은 0·2, 1·3이 같다) */
export function sameShape(kind, a, b) {
  return kind === 'I' ? (a & 1) === (b & 1) : ((a % 4) + 4) % 4 === ((b % 4) + 4) % 4;
}
