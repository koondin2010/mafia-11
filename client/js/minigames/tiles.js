// tiles — 압력판 길(고대 사원 함정 회랑). 바닥 돌판마다 문양이 있다. 오른쪽 열쇠 문양 판만 밟아
// 맨 아래 줄에서 맨 위 줄까지 이어서 건넌다(상하좌우 이웃만). 다른 문양을 밟으면 화살 함정 → 처음부터.
// 마지막 판을 다시 누르면 한 칸 되돌림. 위 줄에 닿으면 { path }.
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, label, reduced } from './stage.js';
import { drawGlyph, stoneSlab } from './templeGlyphs.js';

const W = 460, H = 340;

export default {
  id: 'tiles',
  mount(container, puzzle, api) {
    const { cols, rows, key, grid } = puzzle;
    const S = Math.min(48, Math.floor(250 / rows)), G = 6;
    const gx = 40, gy = (H - (rows * S + (rows - 1) * G)) / 2;
    const rect = (i) => ({ x: gx + (i % cols) * (S + G), y: gy + Math.floor(i / cols) * (S + G), w: S, h: S });
    let path = [], sent = false, trapAt = -1e9, trapCell = -1;
    const minMs = MISSION.MIN_MS.tilesPer * rows;
    const adj = (a, b) => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) === 1;
    const stage = makeStage(container, {
      w: W, h: H, label: '압력판 길', hint: '열쇠 문양 판만 밟아 아래에서 위까지 건너세요',
      down(p) {
        if (sent) return;
        for (let i = 0; i < cols * rows; i++) {
          const r = rect(i);
          if (p.x < r.x || p.x > r.x + r.w || p.y < r.y || p.y > r.y + r.h) continue;
          if (path.at(-1) === i) { path.pop(); sfx('stoneTap', { i: 0 }); return; }
          const ok = path.length ? adj(path.at(-1), i) && !path.includes(i) : Math.floor(i / cols) === rows - 1;
          if (!ok) { stage.shake(); sfx('deny'); return; }
          if (grid[i] !== key) { trapAt = performance.now(); trapCell = i; path = []; sfx('trap'); stage.shake(); return; }
          path.push(i); sfx('stoneTap', { i: path.length });
          if (Math.floor(i / cols) === 0) {
            sent = true; stage.done(); setTimeout(() => sfx('stoneGlow'), 160);
            const send = path.slice();
            setTimeout(() => api.submit({ path: send }), Math.max(450, minMs - api.elapsed() + 80));
          }
          return;
        }
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        // 회랑 바닥
        ctx.fillStyle = c.mgStoneDark; ctx.fillRect(gx - 10, gy - 10, cols * (S + G) - G + 20, rows * (S + G) - G + 20);
        for (let i = 0; i < cols * rows; i++) {
          const r = rect(i);
          const on = path.includes(i);
          const sink = on ? 3 : 0;
          stoneSlab(ctx, r.x, r.y + sink, r.w, r.h - 4, c, { lit: on, depth: 4 - sink });
          drawGlyph(ctx, grid[i], r.x + r.w / 2, r.y + sink + (r.h - 4) / 2, S * 0.56, on ? c.mgGoldDark : c.mgCarve, { carvedColor: on ? null : alpha(c.mgStoneLight, 0.9) });
        }
        // 지나온 길 금빛 선
        if (path.length > 1) {
          ctx.strokeStyle = alpha(c.mgGold, 0.7); ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath();
          path.forEach((i, k) => { const r = rect(i); const x = r.x + r.w / 2, y = r.y + r.h / 2; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.stroke(); ctx.lineCap = 'butt';
        }
        // 함정: 벽에서 화살이 휙
        const tk = (now - trapAt) / 420;
        if (trapCell >= 0 && tk < 1) {
          const r = rect(trapCell);
          const y = r.y + r.h / 2;
          const x = reduced() ? r.x + r.w / 2 : gx - 10 + tk * (r.x + r.w / 2 - gx + 40);
          ctx.strokeStyle = c.mgWood; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = alpha(c.mafia, 0.25 * (1 - tk)); ctx.fillRect(r.x, r.y, r.w, r.h);
        }
        // 위·아래 표시
        label(ctx, '출구', gx + (cols * (S + G) - G) / 2, gy - 22, { size: 12, color: c.mgGold });
        label(ctx, '입구', gx + (cols * (S + G) - G) / 2, gy + rows * (S + G) - G + 22, { size: 12, color: c.text2 });
        // 오른쪽: 열쇠 문양
        const kx = gx + cols * (S + G) + 60;
        label(ctx, '밟을 문양', kx + 40, gy + 10, { size: 12, color: c.text2 });
        stoneSlab(ctx, kx, gy + 26, 80, 80, c, { lit: true, depth: 5 });
        drawGlyph(ctx, key, kx + 40, gy + 66, 50, c.mgGoldDark);
        label(ctx, '다른 판은 함정', kx + 40, gy + 132, { size: 12, color: c.mafia });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; path = []; stage.undone(); stage.shake(); } };
  },
};
