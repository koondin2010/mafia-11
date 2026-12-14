// bloom — 꽃가루받이 순서(외계 온실). 꽃봉오리들이 차례로 피며 저마다 다른 소리를 낸다 → 본 순서대로 꽃을 눌러 다시 피운다.
// 틀리면 꽃이 모두 오므라들고 처음부터 다시 보여 준다. 다 맞으면 { order }.
import { sfx } from '../sound.js';
import { makeStage, C, mix, alpha, label, dist, reduced } from './stage.js';

const W = 460, H = 270;
const SHOW_ON = 560, SHOW_GAP = 240;

export default {
  id: 'bloom',
  mount(container, puzzle, api) {
    const n = puzzle.flowers, order = puzzle.order;
    const fl = Array.from({ length: n }, (_, i) => {
      const k = (i + 0.5) / n;
      return { x: 40 + k * (W - 80), y: 150 - Math.sin(k * Math.PI) * 46 + (i % 2) * 18, open: 0, pulse: 0 };
    });
    let mode = 'wait', modeAt = performance.now() + 700, step = 0, input = [], sent = false;
    const petal = (c, i) => c[`mgPetal${(i % 6) + 1}`];
    const replay = (delay) => { mode = 'wait'; modeAt = performance.now() + delay; step = 0; input = []; };
    const stage = makeStage(container, {
      w: W, h: H, label: '꽃 피우기 순서', hint: '꽃이 피는 순서를 기억했다가 그대로 누르세요',
      down(p) {
        if (sent || mode !== 'input') return;
        let best = -1, bd = 34;
        fl.forEach((f, i) => { const d = dist(p, f); if (d < bd) { bd = d; best = i; } });
        if (best < 0) return;
        const want = order[input.length];
        fl[best].pulse = performance.now();
        if (best !== want) { sfx('wireBad'); stage.shake(); mode = 'fail'; modeAt = performance.now(); return; }
        sfx('bloomNote', { i: best });
        input.push(best);
        if (input.length === order.length) { sent = true; stage.done(); sfx('mission'); api.submit({ order: input.slice() }); }
      },
      draw(ctx, t) {
        const c = C();
        const now = performance.now();
        // 진행: 보여 주기
        if (mode === 'wait' && now >= modeAt) { mode = 'show'; modeAt = now; step = -1; }
        if (mode === 'show') {
          const k = Math.floor((now - modeAt) / (SHOW_ON + SHOW_GAP));
          if (k !== step) { step = k; if (k < order.length) sfx('bloomNote', { i: order[k] }); }
          if (k >= order.length) { mode = 'input'; }
        }
        if (mode === 'fail' && now - modeAt > 700) replay(300);
        fl.forEach((f, i) => {
          let target = 0;
          if (mode === 'show' && step < order.length && order[step] === i && (now - modeAt) % (SHOW_ON + SHOW_GAP) < SHOW_ON) target = 1;
          if (mode === 'input' || sent) target = input.includes(i) ? 0.75 : 0;
          if (now - f.pulse < 380) target = 1;
          f.open += (target - f.open) * (reduced() ? 1 : 0.22);
        });
        // 화단
        ctx.fillStyle = c.mgSoilDark; ctx.beginPath(); ctx.ellipse(W / 2, 232, W / 2 - 10, 30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.mgSoil; ctx.beginPath(); ctx.ellipse(W / 2, 228, W / 2 - 18, 24, 0, 0, Math.PI * 2); ctx.fill();
        fl.forEach((f, i) => drawFlower(ctx, c, f, petal(c, i), t, i));
        // 진행 점
        const dots = order.length;
        for (let k = 0; k < dots; k++) {
          ctx.beginPath(); ctx.arc(W / 2 - (dots - 1) * 9 + k * 18, 20, 5, 0, Math.PI * 2);
          ctx.fillStyle = k < input.length ? c.ok : c.bg0; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1; ctx.stroke();
        }
        label(ctx, mode === 'input' ? '차례대로 누르세요' : mode === 'fail' ? '처음부터 다시' : '잘 보세요', W / 2, 40, { size: 12, color: c.text2 });
      },
    });
    function drawFlower(ctx, c, f, col, t, i) {
      const sway = Math.sin(t / 800 + i * 1.7) * 2;
      ctx.strokeStyle = c.mgStem; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f.x, 228); ctx.quadraticCurveTo(f.x - 6, (f.y + 228) / 2, f.x + sway, f.y); ctx.stroke();
      ctx.fillStyle = c.mgLeaf; ctx.beginPath(); ctx.ellipse(f.x - 9, (f.y + 228) / 2 + 12, 9, 4, -0.6, 0, Math.PI * 2); ctx.fill();
      const o = f.open, cx = f.x + sway, cy = f.y;
      const petals = 6;
      for (let k = 0; k < petals; k++) {
        const a = (k / petals) * Math.PI * 2 + i;
        const r = 6 + o * 14;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(r * 0.6, 0, 4 + o * 9, 4 + o * 4.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = mix(c.mgLeafDark, col, 0.35 + o * 0.65); ctx.fill();
        ctx.strokeStyle = alpha(c.bg0, 0.35); ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 4 + o * 3, 0, Math.PI * 2); ctx.fillStyle = mix(c.mgLeafDark, c.mgPetal3, o); ctx.fill();
      if (o > 0.6) { // 꽃가루
        ctx.fillStyle = alpha(c.mgPetal6, (o - 0.6) * 2);
        for (let k = 0; k < 5; k++) { const a = t / 600 + k * 1.3; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 26, cy - 8 + Math.sin(a * 1.3) * 10 - (t / 40 + k * 9) % 18, 1.4, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); replay(500); } };
  },
};
