// balance — 광석 저울(사막 기지 식당 배급 · 광산 · 발굴지). 아래 받침대의 광석(숫자 = 무게)을 눌러 왼쪽 접시 → 오른쪽 접시 → 받침대 순으로 옮긴다.
// 광석을 전부 올리고 저울이 수평이면 { sides: ['L'|'R'…] }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, reduced } from './stage.js';

const W = 480, H = 290;
const PX = { L: 120, R: 360 };

export default {
  id: 'balance',
  mount(container, puzzle, api) {
    const w = puzzle.weights;
    const side = w.map(() => null); // null = 받침대
    const total = w.reduce((a, b) => a + b, 0);
    let tilt = 0, sent = false;
    const pos = () => {
      const out = [];
      const slots = { L: 0, R: 0, T: 0 };
      const beam = (s) => (s === 'L' ? 1 : -1) * tilt * 132;
      w.forEach((_, i) => {
        const s = side[i];
        if (!s) { out.push({ x: 60 + slots.T++ * 72, y: 258 }); return; }
        const k = slots[s]++;
        out.push({ x: PX[s] - 42 + (k % 3) * 42, y: 128 + beam(s) - Math.floor(k / 3) * 30 });
      });
      return out;
    };
    const diff = () => w.reduce((a, x, i) => a + (side[i] === 'L' ? x : side[i] === 'R' ? -x : 0), 0);
    const stage = makeStage(container, {
      w: W, h: H, label: '광석 저울', hint: '광석을 눌러 왼쪽 → 오른쪽 → 받침대로 옮겨 수평을 맞추세요',
      down(p) {
        if (sent) return;
        const ps = pos();
        let best = -1, bd = 26;
        ps.forEach((q, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = i; } });
        if (best < 0) return;
        side[best] = side[best] === null ? 'L' : side[best] === 'L' ? 'R' : null;
        sfx('scaleTip');
        if (side.every((s) => s) && diff() === 0) { sent = true; stage.done(); setTimeout(() => api.submit({ sides: side.slice() }), 300); }
      },
      draw(ctx, t) {
        const c = C();
        const d = diff();
        const want = Math.max(-1, Math.min(1, d / Math.max(6, total / 3))) * 0.18; // 양수 = 왼쪽이 무거워 내려감
        tilt += (want - tilt) * (reduced() ? 1 : 0.12);
        // 받침대
        rr(ctx, 20, 240, W - 40, 40, 6); ctx.fillStyle = c.mgWoodDark; ctx.fill();
        ctx.fillStyle = c.mgWood; ctx.fillRect(24, 240, W - 48, 4);
        // 기둥 + 들보
        ctx.fillStyle = c.mgMetalDark; ctx.fillRect(W / 2 - 6, 60, 12, 160);
        rr(ctx, W / 2 - 40, 212, 80, 14, 4); ctx.fillStyle = c.mgMetal; ctx.fill();
        ctx.save(); ctx.translate(W / 2, 64); ctx.rotate(-tilt);
        rr(ctx, -140, -5, 280, 10, 4); ctx.fillStyle = c.mgMetal; ctx.fill(); ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
        ctx.fillStyle = c.mgMetalDark; ctx.beginPath(); ctx.arc(W / 2, 64, 8, 0, Math.PI * 2); ctx.fill();
        // 바늘
        ctx.strokeStyle = d === 0 && side.every((s) => s) ? c.ok : c.accent; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(W / 2, 64); ctx.lineTo(W / 2 + Math.sin(tilt) * 40, 64 - Math.cos(tilt) * 40); ctx.stroke();
        // 접시
        for (const s of ['L', 'R']) {
          const ax = W / 2 + (s === 'L' ? -1 : 1) * 132 * Math.cos(tilt), ay = 64 + (s === 'L' ? 1 : -1) * 132 * Math.sin(tilt);
          const py = 150 + (s === 'L' ? 1 : -1) * tilt * 132;
          ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(PX[s] - 56, py - 6); ctx.moveTo(ax, ay); ctx.lineTo(PX[s] + 56, py - 6); ctx.stroke();
          ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.ellipse(PX[s], py, 64, 10, 0, 0, Math.PI); ctx.fill();
          ctx.fillStyle = mix(c.mgMetal, c.text1, 0.2); ctx.fillRect(PX[s] - 64, py - 2, 128, 3);
        }
        // 광석
        pos().forEach((q, i) => {
          const r = 18 + Math.min(10, w[i]) * 1.2;
          ctx.fillStyle = alpha(c.bg0, 0.3); ctx.beginPath(); ctx.ellipse(q.x, q.y + r * 0.6, r * 0.8, 3, 0, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(q.x, q.y);
          ctx.beginPath();
          for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const rr2 = r * (0.78 + ((i * 7 + k * 3) % 5) * 0.05); k ? ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2 * 0.8) : ctx.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2 * 0.8); }
          ctx.closePath(); ctx.fillStyle = mix(c.mgOre, c.mgRock, (i % 3) * 0.25); ctx.fill(); ctx.strokeStyle = c.mgRockDark; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = alpha(c.text1, 0.25); ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.25, r * 0.18, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          label(ctx, String(w[i]), q.x, q.y + 1, { size: 13, weight: 700, color: c.bg0 });
        });
        void t;
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); } };
  },
};
