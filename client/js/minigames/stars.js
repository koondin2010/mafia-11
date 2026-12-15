// stars — 별자리 잇기(협곡 기지 신호탑 · 관측소 · 드론 격납고). 왼쪽 견본과 똑같이 오른쪽 점과 점을 잇는다.
// 점을 누르고 다른 점에서 떼거나(끌기), 점 두 개를 차례로 누르면 선이 생기고, 있는 선을 다시 이으면 지워진다. 견본과 같아지면 { edges }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, label, dist } from './stage.js';

const W = 540, H = 300;
const SAMPLE = { x: 20, y: 46, w: 150, h: 120 };
const BOARD = { x: 196, y: 26, w: 324, h: 254 };
const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export default {
  id: 'stars',
  mount(container, puzzle, api) {
    const nodes = puzzle.nodes;
    const target = new Set(puzzle.target.map(([a, b]) => key(a, b)));
    const edges = new Map(); // key → [a,b]
    let sel = -1, drag = null, sent = false, flash = 0;
    const pos = (i, box, pad = 18) => ({ x: box.x + pad + nodes[i][0] * (box.w - pad * 2), y: box.y + pad + nodes[i][1] * (box.h - pad * 2) });
    const hit = (p) => { let best = -1, bd = 26; nodes.forEach((_, i) => { const d = dist(p, pos(i, BOARD)); if (d < bd) { bd = d; best = i; } }); return best; };
    const toggle = (a, b) => {
      if (a < 0 || b < 0 || a === b) return;
      const k = key(a, b);
      if (edges.has(k)) { edges.delete(k); sfx('switchOff'); } else { edges.set(k, [a, b]); sfx('starLink'); }
      if (edges.size === target.size && [...edges.keys()].every((x) => target.has(x))) {
        sent = true; flash = performance.now(); stage.done();
        setTimeout(() => api.submit({ edges: [...edges.values()] }), 350);
      }
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '별자리 잇기', hint: '견본처럼 점과 점을 이으세요 · 같은 선을 다시 이으면 지워져요',
      down(p) {
        if (sent) return;
        const i = hit(p);
        if (i < 0) { sel = -1; return; }
        if (sel >= 0 && sel !== i) { toggle(sel, i); sel = -1; return; }
        sel = i; drag = { ...p };
        sfx('servo');
      },
      move(p, e, dragging) { if (dragging && drag) drag = { ...p }; },
      up(p) {
        if (!drag) return;
        drag = null;
        const i = hit(p);
        if (i >= 0 && sel >= 0 && i !== sel) { toggle(sel, i); sel = -1; }
      },
      draw(ctx, t) {
        const c = C();
        // 견본(관측 기록지)
        label(ctx, '견본', SAMPLE.x + SAMPLE.w / 2, SAMPLE.y - 14, { size: 12, color: c.text2 });
        rr(ctx, SAMPLE.x, SAMPLE.y, SAMPLE.w, SAMPLE.h, 6); ctx.fillStyle = c.mgNight; ctx.fill(); ctx.strokeStyle = c.mgNightLine; ctx.lineWidth = 1; ctx.stroke();
        ctx.strokeStyle = c.mgStar; ctx.lineWidth = 1.5;
        for (const [a, b] of puzzle.target) { const p = pos(a, SAMPLE, 12), q = pos(b, SAMPLE, 12); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        nodes.forEach((_, i) => { const p = pos(i, SAMPLE, 12); ctx.fillStyle = c.mgStar; ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill(); });
        label(ctx, `선 ${edges.size} / ${target.size}`, SAMPLE.x + SAMPLE.w / 2, SAMPLE.y + SAMPLE.h + 22, { size: 12, color: c.text3 });
        // 하늘판
        rr(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 6); ctx.fillStyle = c.mgNight; ctx.fill(); ctx.strokeStyle = c.mgNightLine; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = alpha(c.mgStar, 0.25);
        for (let k = 0; k < 40; k++) ctx.fillRect(BOARD.x + 6 + ((k * 97) % (BOARD.w - 12)), BOARD.y + 6 + ((k * 61) % (BOARD.h - 12)), 1, 1);
        // 이은 선
        const done = sent ? Math.min(1, (performance.now() - flash) / 300) : 0;
        for (const [a, b] of edges.values()) {
          const p = pos(a, BOARD), q = pos(b, BOARD);
          ctx.strokeStyle = done ? c.ok : c.mgNightLine; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        if (drag && sel >= 0) { const p = pos(sel, BOARD); ctx.strokeStyle = alpha(c.mgStar, 0.6); ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(drag.x, drag.y); ctx.stroke(); ctx.setLineDash([]); }
        // 별(점)
        nodes.forEach((_, i) => {
          const p = pos(i, BOARD);
          const tw = 0.85 + 0.15 * Math.sin(t / 500 + i * 1.7);
          if (i === sel) { ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.stroke(); }
          ctx.fillStyle = c.mgStar;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 - Math.PI / 2; const r = (k % 2 ? 3 : 8) * tw; ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
          ctx.closePath(); ctx.fill();
        });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
