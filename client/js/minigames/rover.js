// rover — 탐사 로버 경로(사막 기지 차고·광산). 로버에서 시작해 바위를 피해 깃발까지 칸을 잇는다(끌거나 칸을 차례로 누름).
// 지나온 칸으로 되돌아가면 경로가 줄어든다. 깃발에 닿으면 로버가 길을 따라 달린 뒤 { path }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, reduced } from './stage.js';

export default {
  id: 'rover',
  mount(container, puzzle, api) {
    const { cols, rows, start, goal } = puzzle;
    const rocks = new Set(puzzle.rocks);
    const S = 52, PAD = 10;
    const W = cols * S + PAD * 2, H = rows * S + PAD * 2;
    const path = [start];
    let sent = false, driveAt = 0, drawing = false;
    const xy = (i) => ({ x: PAD + (i % cols) * S + S / 2, y: PAD + Math.floor(i / cols) * S + S / 2 });
    const cellAt = (p) => {
      const x = Math.floor((p.x - PAD) / S), y = Math.floor((p.y - PAD) / S);
      return x >= 0 && y >= 0 && x < cols && y < rows ? y * cols + x : -1;
    };
    const adj = (a, b) => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) === 1;
    const extend = (i) => {
      if (sent || i < 0) return;
      const end = path[path.length - 1];
      if (i === end) return;
      const back = path.indexOf(i);
      if (back >= 0) { path.length = back + 1; sfx('unselect'); return; }
      if (!adj(end, i)) return;
      if (rocks.has(i)) { sfx('wireBad'); stage.shake(); return; }
      path.push(i); sfx('roverStep');
      if (i === goal) { sent = true; driveAt = performance.now(); drawing = false; setTimeout(() => { stage.done(); api.submit({ path: path.slice() }); }, reduced() ? 50 : path.length * 90); }
    };
    // 바위·모래 무늬(칸마다 고정)
    const speck = Array.from({ length: cols * rows }, (_, i) => ((i * 9301 + 49297) % 233280) / 233280);
    const stage = makeStage(container, {
      w: W, h: H, label: '로버 경로', hint: '로버에서 깃발까지 바위를 피해 길을 그리세요',
      down(p) { const i = cellAt(p); drawing = true; if (i === start) { path.length = 1; return; } extend(i); },
      move(p, e, dragging) { if (dragging && drawing) extend(cellAt(p)); },
      up() { drawing = false; },
      draw(ctx, t) {
        const c = C();
        rr(ctx, 0, 0, W, H, 6); ctx.fillStyle = c.mgSandDark; ctx.fill();
        for (let i = 0; i < cols * rows; i++) {
          const { x, y } = xy(i);
          ctx.fillStyle = mix(c.mgSand, c.mgSandLight, speck[i] * 0.5); ctx.fillRect(x - S / 2 + 1, y - S / 2 + 1, S - 2, S - 2);
          ctx.strokeStyle = alpha(c.mgSandDark, 0.35); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x - 16, y + 6 + speck[i] * 8); ctx.quadraticCurveTo(x, y + speck[i] * 6, x + 16, y + 8); ctx.stroke(); // 모래 물결
          if (rocks.has(i)) {
            ctx.fillStyle = alpha(c.mgRockDark, 0.4); ctx.beginPath(); ctx.ellipse(x + 3, y + 14, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = c.mgRock; ctx.beginPath(); ctx.moveTo(x - 17, y + 12); ctx.lineTo(x - 12, y - 8); ctx.lineTo(x + 2, y - 15 + speck[i] * 4); ctx.lineTo(x + 15, y - 4); ctx.lineTo(x + 17, y + 12); ctx.closePath(); ctx.fill();
            ctx.fillStyle = c.mgRockDark; ctx.beginPath(); ctx.moveTo(x + 2, y - 15 + speck[i] * 4); ctx.lineTo(x + 15, y - 4); ctx.lineTo(x + 17, y + 12); ctx.lineTo(x + 4, y + 12); ctx.closePath(); ctx.fill();
          }
        }
        // 경로(바퀴 자국)
        if (path.length > 1) {
          ctx.strokeStyle = alpha(c.accent, 0.85); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); path.forEach((i, k) => { const q = xy(i); k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
          ctx.strokeStyle = alpha(c.bg0, 0.4); ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
          ctx.beginPath(); path.forEach((i, k) => { const q = xy(i); k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke(); ctx.setLineDash([]);
        }
        // 깃발
        const g = xy(goal);
        ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.x - 6, g.y + 16); ctx.lineTo(g.x - 6, g.y - 18); ctx.stroke();
        ctx.fillStyle = c.mafia; ctx.beginPath(); ctx.moveTo(g.x - 6, g.y - 18); ctx.lineTo(g.x + 14 + Math.sin(t / 200) * 2, g.y - 12); ctx.lineTo(g.x - 6, g.y - 6); ctx.fill();
        // 로버: 그리는 중엔 경로 끝, 다 그리면 경로를 따라 달림
        let rp = xy(path[path.length - 1]), dir = 0;
        if (sent && !reduced()) {
          const k = Math.min(path.length - 1, (performance.now() - driveAt) / 90);
          const a = Math.floor(k), f = k - a, A = xy(path[a]), B = xy(path[Math.min(path.length - 1, a + 1)]);
          rp = { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f }; dir = Math.atan2(B.y - A.y, B.x - A.x);
        } else if (path.length > 1) { const A = xy(path[path.length - 2]); dir = Math.atan2(rp.y - A.y, rp.x - A.x); }
        ctx.save(); ctx.translate(rp.x, rp.y); ctx.rotate(dir);
        ctx.fillStyle = c.mgRockDark; for (const [wx, wy] of [[-11, -12], [11, -12], [-11, 12], [11, 12]]) { rr(ctx, wx - 6, wy - 4, 12, 8, 3); ctx.fill(); }
        rr(ctx, -14, -10, 28, 20, 4); ctx.fillStyle = c.mgMetal; ctx.fill(); ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = c.mgPanel; ctx.fillRect(-10, -7, 12, 14);
        ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(9, 0, 3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; path.length = 1; stage.undone(); } };
  },
};
