// prune — 시든 잎 가지치기(외계 온실). 줄기에 달린 잎 중 누렇게 말린 잎만 눌러 잘라 낸다. 싱싱한 잎을 누르면 가위가 멈춘다(자르지 않음).
// 시든 잎을 전부 자르면 { cut: [잎 번호] }.
import { sfx } from '../sound.js';
import { makeStage, C, mix, alpha, dist } from './stage.js';

const W = 420, H = 300;
const pos = (l) => ({ x: 110 + l.x * 2, y: 12 + l.y * 2.8 });

export default {
  id: 'prune',
  mount(container, puzzle, api) {
    const leaves = puzzle.leaves.map((l, i) => ({ ...l, i, ...pos(l), cutAt: 0, warnAt: 0 }));
    const need = leaves.filter((l) => l.bad).length;
    const cut = [];
    let sent = false, snip = null;
    const stage = makeStage(container, {
      w: W, h: H, label: '시든 잎 가지치기', hint: '누렇게 시든 잎만 눌러 잘라 내세요',
      down(p, e) {
        if (sent) return;
        let best = null, bd = 24;
        for (const l of leaves) { if (l.cutAt) continue; const d = dist(p, l); if (d < bd) { bd = d; best = l; } }
        snip = { x: p.x, y: p.y, t: e.timeStamp || performance.now() };
        if (!best) return;
        if (!best.bad) { best.warnAt = performance.now(); sfx('wireBad'); return; }
        best.cutAt = performance.now(); cut.push(best.i); sfx('snip');
        if (cut.length === need) { sent = true; stage.done(); setTimeout(() => api.submit({ cut: cut.slice() }), 250); }
      },
      draw(ctx, t) {
        const c = C();
        // 화분 흙
        ctx.fillStyle = c.mgSoilDark; ctx.beginPath(); ctx.ellipse(210, 292, 70, 10, 0, 0, Math.PI * 2); ctx.fill();
        // 줄기(살짝 휘어짐)
        ctx.strokeStyle = c.mgStem; ctx.lineCap = 'round'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(210, 292); ctx.bezierCurveTo(200, 200, 222, 120, 208, 18); ctx.stroke();
        ctx.strokeStyle = alpha(c.mgLeafDark, 0.6); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(212, 290); ctx.bezierCurveTo(203, 200, 225, 120, 211, 20); ctx.stroke();
        for (const l of leaves) drawLeaf(ctx, c, l, t);
        if (snip && t - snip.t < 220) {
          const k = (t - snip.t) / 220;
          ctx.strokeStyle = alpha(c.text1, 1 - k); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(snip.x - 9, snip.y - 9 + k * 6); ctx.lineTo(snip.x + 9, snip.y + 3); ctx.moveTo(snip.x - 9, snip.y + 9 - k * 6); ctx.lineTo(snip.x + 9, snip.y - 3); ctx.stroke();
        }
      },
    });
    function drawLeaf(ctx, c, l, t) {
      const now = performance.now();
      let { x, y } = l, a = (l.a * Math.PI) / 180, fade = 1;
      if (l.cutAt) {
        const k = (now - l.cutAt) / 700;
        if (k >= 1) return;
        y += k * k * 160; x += Math.sin(k * 6) * 10; a += k * 2.5; fade = 1 - k;
      }
      const stemX = 210 + Math.sin(l.y / 30) * 6;
      const shake = l.warnAt && now - l.warnAt < 260 ? Math.sin((now - l.warnAt) / 18) * 3 : 0;
      const len = 30 * l.s, wid = 12 * l.s;
      ctx.globalAlpha = fade;
      if (!l.cutAt) { ctx.strokeStyle = c.mgStem; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(stemX, y + 4); ctx.lineTo(x, y); ctx.stroke(); }
      ctx.save(); ctx.translate(x + shake, y); ctx.rotate(-a + Math.sin(t / 900 + l.i) * 0.04);
      const dir = l.x < 50 ? -1 : 1;
      ctx.beginPath();
      if (l.bad) { // 말려 들어간 시든 잎
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(dir * len * 0.5, -wid * 1.1, dir * len * 0.95, -wid * 0.2);
        ctx.quadraticCurveTo(dir * len * 0.7, wid * 0.2, dir * len * 0.62, wid * 0.55);
        ctx.quadraticCurveTo(dir * len * 0.4, wid * 0.6, 0, 0);
        ctx.fillStyle = c.mgLeafDry;
      } else {
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(dir * len * 0.5, -wid, dir * len, 0); ctx.quadraticCurveTo(dir * len * 0.5, wid, 0, 0);
        ctx.fillStyle = mix(c.mgLeaf, c.mgLeafDark, (l.i % 3) * 0.12);
      }
      ctx.fill();
      ctx.strokeStyle = l.bad ? c.mgLeafDryDark : c.mgLeafDark; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dir * len * (l.bad ? 0.7 : 0.9), l.bad ? -wid * 0.15 : 0); ctx.stroke(); // 잎맥
      if (l.bad) { // 갈색 반점
        ctx.fillStyle = c.mgLeafDryDark;
        for (const [px, py, r] of [[0.35, -0.3, 2.2], [0.6, 0.1, 1.6], [0.5, -0.5, 1.3]]) { ctx.beginPath(); ctx.arc(dir * len * px, wid * py, r * l.s, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    return { unmount() { stage.stop(); }, wrong() { sent = false; cut.length = 0; for (const l of leaves) l.cutAt = 0; stage.undone(); } };
  },
};
