// 새 맵(외계 온실·사막 기지) 미니게임 풀이 — 봇(botClient)과 테스트가 같이 쓴다. 공개 퍼즐만 본다.
import { openings, DIRS, traceFlow } from '../shared/pipes.js';
import { MISSION } from '../shared/constants.js';

const solarTarget = (sun, p) => (Math.atan2(sun.y - p.y, sun.x - p.x) * 180) / Math.PI;

/** 배관: 왼쪽 입구에서 깊이 우선으로 회전을 골라 오른쪽 출구까지 */
export function solvePipes(pz) {
  const { cols, rows, tiles, startRow, endRow } = pz;
  const rots = pz.rots.slice();
  const used = new Set();
  const go = (x, y, from) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
    const i = y * cols + x;
    if (used.has(i)) return false;
    used.add(i);
    for (let r = 0; r < 4; r++) {
      const op = openings(tiles[i].kind, r);
      if (!op.includes(from)) continue;
      rots[i] = r;
      const out = op[0] === from ? op[1] : op[0];
      if (out === 1 && x === cols - 1) { if (y === endRow) return true; continue; }
      if (go(x + DIRS[out][0], y + DIRS[out][1], (out + 2) % 4)) return true;
    }
    used.delete(i);
    return false;
  };
  go(0, startRow, 3);
  return traceFlow(cols, rows, tiles, rots, startRow, endRow).ok ? rots : null;
}

export function solveRover(pz) {
  const { cols, rows, start, goal } = pz;
  const rocks = new Set(pz.rocks);
  const prev = new Map([[start, -1]]);
  const q = [start];
  while (q.length) {
    const c = q.shift();
    if (c === goal) break;
    const x = c % cols, y = Math.floor(c / cols);
    for (const [nx, ny] of [[x + 1, y], [x, y + 1], [x, y - 1], [x - 1, y]]) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (rocks.has(n) || prev.has(n)) continue;
      prev.set(n, c); q.push(n);
    }
  }
  if (!prev.has(goal)) return null;
  const path = [];
  for (let c = goal; c !== -1; c = prev.get(c)) path.push(c);
  return path.reverse();
}

export function solveBalance(weights) {
  const n = weights.length;
  for (let m = 0; m < 1 << n; m++) {
    let d = 0;
    for (let i = 0; i < n; i++) d += (m >> i) & 1 ? weights[i] : -weights[i];
    if (d === 0) return weights.map((_, i) => ((m >> i) & 1 ? 'L' : 'R'));
  }
  return null;
}

/** @returns {{answer, waitMs} | null} */
export function solveNewPuzzle(type, pz) {
  const M = MISSION.MIN_MS;
  switch (type) {
    case 'water': return { answer: { levels: pz.targets.slice() }, waitMs: M.waterPer * pz.pots + 300 };
    case 'prune': return { answer: { cut: pz.leaves.map((l, i) => (l.bad ? i : -1)).filter((i) => i >= 0) }, waitMs: M.prunePer * pz.leaves.length + 300 };
    case 'bloom': return { answer: { order: pz.order.slice() }, waitMs: M.bloomPer * pz.order.length + 300 };
    case 'seeds': return { answer: { put: pz.kinds.map((k) => pz.bins.indexOf(k)) }, waitMs: M.seedsPer * pz.kinds.length + 300 };
    case 'nutrient': return { answer: { values: pz.target.slice() }, waitMs: M.nutrient + 300 };
    case 'pipes': { const rots = solvePipes(pz); return rots && { answer: { rots }, waitMs: M.pipesPer * pz.cols * pz.rows + 300 }; }
    case 'solar': return { answer: { angles: pz.panels.map((p) => solarTarget(pz.sun, p)) }, waitMs: M.solarPer * pz.panels.length + 300 };
    case 'signal': return { answer: { freq: pz.target.freq, amp: pz.target.amp }, waitMs: M.signal + 300 };
    case 'rover': { const path = solveRover(pz); return path && { answer: { path }, waitMs: M.roverPer * pz.cols * pz.rows + 300 }; }
    case 'balance': { const sides = solveBalance(pz.weights); return sides && { answer: { sides }, waitMs: M.balancePer * pz.weights.length + 300 }; }
    case 'fuses': {
      const used = new Set();
      const fill = pz.blown.map((slot) => { const t = pz.tray.findIndex((a, j) => a === pz.amps[slot] && !used.has(j)); used.add(t); return [slot, t]; });
      return { answer: { fill }, waitMs: M.fusesPer * pz.blown.length + 300 };
    }
    case 'crank': return { answer: { turns: pz.turns }, waitMs: M.crankPer * pz.turns + 300 };
    case 'tank': return { answer: { angle: pz.notch }, waitMs: M.tank + 300 };
    default: return null;
  }
}
