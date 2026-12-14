// pipes — 배관 돌리기(외계 온실 관개 · 포자 위기 환기 덕트). 조각을 누르면 90°씩 돈다. 왼쪽 입구에서 오른쪽 출구까지 이으면 { rots }.
// 물이 닿은 조각까지는 파랗게 차오른다(shared/pipes.js traceFlow — 서버 판정과 같은 식).
import { sfx } from '../sound.js';
import { traceFlow, openings, DIRS } from '/shared/pipes.js';
import { makeStage, C, rr, alpha, reduced } from './stage.js';

export default {
  id: 'pipes',
  mount(container, puzzle, api) {
    const { cols, rows, tiles, startRow, endRow } = puzzle;
    const rots = puzzle.rots.slice();
    const S = 56, PAD = 34;
    const W = cols * S + PAD * 2, H = rows * S + 24;
    const anim = rots.map(() => 0); // 시각 회전(부드럽게)
    let sent = false, flowAt = 0;
    const cellAt = (p) => {
      const x = Math.floor((p.x - PAD) / S), y = Math.floor((p.y - 12) / S);
      return x >= 0 && y >= 0 && x < cols && y < rows ? y * cols + x : -1;
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '배관 돌리기', hint: '조각을 눌러 돌려 왼쪽 입구에서 오른쪽 출구까지 이으세요',
      down(p) {
        if (sent) return;
        const i = cellAt(p);
        if (i < 0) return;
        rots[i] = (rots[i] + 1) % 4; anim[i] -= 1; sfx('pipeTurn');
        if (traceFlow(cols, rows, tiles, rots, startRow, endRow).ok) {
          sent = true; flowAt = performance.now(); sfx('flow'); stage.done();
          setTimeout(() => api.submit({ rots: rots.slice() }), 350);
        }
      },
      draw(ctx) {
        const c = C();
        const fl = traceFlow(cols, rows, tiles, rots, startRow, endRow);
        const wet = new Set(fl.cells);
        rr(ctx, PAD - 6, 6, cols * S + 12, rows * S + 12, 6); ctx.fillStyle = c.bg0; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1; ctx.stroke();
        // 입구·출구 관
        const port = (x0, x1, row, on) => {
          const y = 12 + row * S + S / 2;
          ctx.fillStyle = c.mgMetalDark; ctx.fillRect(Math.min(x0, x1), y - 9, Math.abs(x1 - x0), 18);
          ctx.fillStyle = on ? c.mgWater : c.bg2; ctx.fillRect(Math.min(x0, x1), y - 5, Math.abs(x1 - x0), 10);
        };
        port(0, PAD, startRow, true);
        port(PAD + cols * S, W, endRow, fl.ok);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          anim[i] += (0 - anim[i]) * (reduced() ? 1 : 0.3);
          const cx = PAD + x * S + S / 2, cy = 12 + y * S + S / 2;
          rr(ctx, cx - S / 2 + 3, cy - S / 2 + 3, S - 6, S - 6, 5); ctx.fillStyle = c.bg2; ctx.fill();
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(anim[i] * Math.PI / 2);
          ctx.translate(-cx, -cy);
          const op = openings(tiles[i].kind, rots[i]);
          const on = wet.has(i);
          for (const [w, col] of [[18, c.mgMetalDark], [14, c.mgMetal], [8, on ? c.mgWater : c.bg0]]) {
            ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'butt';
            ctx.beginPath();
            if (tiles[i].kind === 'I') { const [dx, dy] = DIRS[op[0]]; ctx.moveTo(cx + dx * S / 2, cy + dy * S / 2); ctx.lineTo(cx - dx * S / 2, cy - dy * S / 2); }
            else {
              const [ax, ay] = DIRS[op[0]], [bx, by] = DIRS[op[1]];
              ctx.moveTo(cx + ax * S / 2, cy + ay * S / 2); ctx.quadraticCurveTo(cx, cy, cx + bx * S / 2, cy + by * S / 2);
            }
            ctx.stroke();
          }
          // 이음 고리
          ctx.fillStyle = c.mgMetalDark;
          for (const d of op) { const [dx, dy] = DIRS[d]; ctx.fillRect(cx + dx * (S / 2 - 4) - (dy ? 11 : 2), cy + dy * (S / 2 - 4) - (dx ? 11 : 2), dy ? 22 : 4, dx ? 22 : 4); }
          ctx.restore();
          if (on && sent) { ctx.fillStyle = alpha(c.mgWater, 0.12 + 0.1 * Math.sin((performance.now() - flowAt) / 120 - i)); rr(ctx, cx - S / 2 + 3, cy - S / 2 + 3, S - 6, S - 6, 5); ctx.fill(); }
        }
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); } };
  },
};
