// 새 맵(외계 온실·사막 기지) 미니게임 풀이 — 봇(botClient)과 테스트가 같이 쓴다. 공개 퍼즐만 본다.
import { openings, DIRS, traceFlow } from '../shared/pipes.js';
import { MISSION } from '../shared/constants.js';
import { pressRelay } from '../server/missions/types/relay.js';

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

/** 플라즈마: 왼쪽부터 넘치는 만큼 오른쪽으로, 모자라면 오른쪽에서 끌어온다(한 칸씩) */
export function solvePlasma(levels, cap = 10) {
  const lv = levels.slice();
  const n = lv.length, t = lv.reduce((a, b) => a + b, 0) / n;
  const moves = [];
  for (let guard = 0; guard < 200 && lv.some((v) => v !== t); guard++) {
    for (let i = 0; i < n - 1; i++) {
      const pre = lv.slice(0, i + 1).reduce((a, b) => a + b, 0) - t * (i + 1);
      if (pre > 0 && lv[i] > 0 && lv[i + 1] < cap) { lv[i]--; lv[i + 1]++; moves.push([i, i + 1]); }
      else if (pre < 0 && lv[i + 1] > 0 && lv[i] < cap) { lv[i + 1]--; lv[i]++; moves.push([i + 1, i]); }
    }
  }
  return lv.every((v) => v === t) ? moves : null;
}

/** 중계기: 칸 수가 적어서(3×3) 누를 칸 조합을 전부 본다 */
export function solveRelay(size, on) {
  const n = size * size;
  for (let m = 0; m < 1 << n; m++) {
    const s = on.slice();
    const presses = [];
    for (let i = 0; i < n; i++) if ((m >> i) & 1) { pressRelay(s, size, i); presses.push(i); }
    if (s.every((v) => v === 1)) return presses;
  }
  return null;
}

/** 표본: 같은 것끼리 세어 혼자 다른 것 */
export function oddSpecimen(items) {
  const sig = items.map((it) => `${it.b}${it.e}${it.s}${it.t}`);
  return sig.findIndex((s) => sig.filter((x) => x === s).length === 1);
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
    case 'drill': return { answer: { depths: pz.targets.map((t) => (t.lo + t.hi) / 2) }, waitMs: M.drillPer * pz.targets.length + 300 };
    case 'stars': return { answer: { edges: pz.target.map((e) => e.slice()) }, waitMs: M.starsPer * pz.target.length + 300 };
    case 'crystal': return { answer: { order: pz.shades.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]) }, waitMs: M.crystalPer * pz.shades.length + 300 };
    case 'plasma': { const moves = solvePlasma(pz.levels, pz.cap); return moves && { answer: { moves }, waitMs: M.plasma + 300 }; }
    case 'relay': { const presses = solveRelay(pz.size, pz.on); return presses && { answer: { presses }, waitMs: M.relay + 300 }; }
    case 'specimen': return { answer: { picks: pz.rounds.map(oddSpecimen) }, waitMs: M.specimenPer * pz.rounds.length + 300 };
    // 고대 사원
    case 'glyphs': return { answer: { seq: pz.target.slice() }, waitMs: M.glyphsPer * pz.target.length + 300 };
    case 'rings': return { answer: { turns: solveRings(pz.start) }, waitMs: M.ringsPer * pz.start.length + 300 };
    case 'brush': return { answer: { cleared: pz.art.slice() }, waitMs: M.brush + 300 };
    case 'dials': return { answer: { values: pz.target.slice() }, waitMs: M.dialsPer * pz.target.length + 300 };
    case 'scanner': return { answer: { found: pz.spots.slice() }, waitMs: M.scannerPer * pz.spots.length + 300 };
    case 'tiles': { const path = solveTiles(pz); return path && { answer: { path }, waitMs: M.tilesPer * pz.rows + 300 }; }
    default: return null;
  }
}

/** 해시계 원반: 바깥부터 차례로 맞춘다(바깥 원반 한 칸 = 바로 안쪽도 한 칸) */
export function solveRings(start) {
  const turns = [];
  for (let i = 0; i < start.length; i++) turns.push((8 - ((start[i] + (i > 0 ? turns[i - 1] : 0)) % 8)) % 8);
  return turns;
}

/** 압력판 길: 아래 줄 열쇠 판에서 위 줄까지 너비 우선 */
export function solveTiles({ cols, rows, key, grid }) {
  const prev = new Map();
  const q = [];
  for (let x = 0; x < cols; x++) { const i = (rows - 1) * cols + x; if (grid[i] === key) { prev.set(i, -1); q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (Math.floor(i / cols) === 0) { const path = []; for (let k = i; k >= 0; k = prev.get(k)) path.unshift(k); return path; }
    const x = i % cols, y = Math.floor(i / cols);
    for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (grid[j] !== key || prev.has(j)) continue;
      prev.set(j, i); q.push(j);
    }
  }
  return null;
}
