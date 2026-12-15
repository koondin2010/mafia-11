// relay — 중계기 재부팅(협곡 기지). 격자 버튼을 누르면 그 칸과 위아래·양옆이 함께 바뀐다. 전부 켜면 통과.
// params { size: 3, presses: 3~4 } · 퍼즐 { size, on:[0|1] } · 답 { presses:[칸 번호…] } — 서버가 그대로 다시 해 본다
import { MISSION } from '../../../shared/constants.js';

export function pressRelay(on, size, i) {
  const x = i % size, y = Math.floor(i / size);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
    on[ny * size + nx] ^= 1;
  }
}

export default {
  id: 'relay',
  generate(params, rand) {
    const size = params.size;
    let on;
    do {
      on = Array(size * size).fill(1);
      const picked = new Set();
      while (picked.size < params.presses) picked.add(rand(size * size));
      for (const i of picked) pressRelay(on, size, i);
    } while (on.every((v) => v === 1));
    return { publicPuzzle: { size, on }, secret: { size, on: on.slice() } };
  },
  minMs() { return MISSION.MIN_MS.relay; },
  check(secret, answer) {
    const p = answer?.presses;
    const n = secret.size * secret.size;
    if (!Array.isArray(p) || p.length > 40 || !p.every((i) => Number.isInteger(i) && i >= 0 && i < n)) return false;
    const on = secret.on.slice();
    for (const i of p) pressRelay(on, secret.size, i);
    return on.every((v) => v === 1);
  },
  verify(secret, answer, elapsedMs, params) { return this.check(secret, answer) && elapsedMs >= this.minMs(params); },
};
