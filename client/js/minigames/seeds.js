// seeds — 씨앗 분류(외계 온실 종자 금고). 접시에 올라온 씨앗을 같은 모양이 그려진 서랍에 넣는다(끌어다 놓거나 서랍을 누름).
// 씨앗 모양 3가지: 둥근 점박이 · 길쭉한 줄무늬 · 날개 달린 세모. 서랍 순서는 판마다 섞인다. 다 넣으면 { put: [서랍 번호…] }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label } from './stage.js';

const W = 460, H = 280;
const DRAWER = (b) => ({ x: 262, y: 34 + b * 76, w: 180, h: 64 });

export function drawSeed(ctx, c, kind, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 0) {
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fillStyle = c.mgSeed1; ctx.fill();
    ctx.strokeStyle = c.mgWoodDark; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c.mgWoodDark;
    for (const [px, py] of [[-4, -3], [3, -5], [5, 3], [-2, 5], [0, 0]]) { ctx.beginPath(); ctx.arc(px, py, 1.4, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === 1) {
    ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 6.5, 0, 0, Math.PI * 2); ctx.fillStyle = c.mgSeed2; ctx.fill();
    ctx.strokeStyle = c.mgWoodDark; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = alpha(c.mgSeed1, 0.8); ctx.lineWidth = 1.4;
    for (const k of [-8, -2, 4, 10]) { ctx.beginPath(); ctx.moveTo(k, -5); ctx.lineTo(k - 3, 5); ctx.stroke(); }
  } else {
    ctx.fillStyle = alpha(c.mgGlass, 0.55); // 날개
    ctx.beginPath(); ctx.ellipse(-10, -6, 10, 4, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -6, 10, 4, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, 8); ctx.lineTo(-9, 8); ctx.closePath();
    ctx.fillStyle = c.mgSeed3; ctx.fill(); ctx.strokeStyle = c.mgLeafDark; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

export default {
  id: 'seeds',
  mount(container, puzzle, api) {
    const kinds = puzzle.kinds, bins = puzzle.bins;
    const put = [];
    let k = 0, drag = null, sent = false, bounce = 0, drop = null;
    const home = { x: 112, y: 150 };
    const binAt = (p) => [0, 1, 2].find((b) => { const d = DRAWER(b); return p.x >= d.x && p.x <= d.x + d.w && p.y >= d.y && p.y <= d.y + d.h; });
    const place = (b) => {
      if (sent || k >= kinds.length || b === undefined) return;
      if (bins[b] !== kinds[k]) { sfx('wireBad'); bounce = performance.now(); stage.shake(); return; }
      put.push(b); drop = { b, at: performance.now(), kind: kinds[k] }; k++; sfx('seedDrop');
      if (k === kinds.length) { sent = true; stage.done(); api.submit({ put: put.slice() }); }
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '씨앗 분류', hint: '씨앗을 같은 모양이 그려진 서랍에 넣으세요',
      down(p) {
        if (sent) return;
        if (Math.hypot(p.x - home.x, p.y - home.y) < 40) { drag = { x: p.x, y: p.y }; sfx('wireGrab'); return; }
        place(binAt(p));
      },
      move(p, e, dragging) { if (dragging && drag) { drag.x = p.x; drag.y = p.y; } },
      up(p) { if (!drag) return; drag = null; const b = binAt(p); if (b !== undefined) place(b); },
      draw(ctx, t) {
        const c = C();
        // 접시
        ctx.fillStyle = c.bg0; ctx.beginPath(); ctx.ellipse(home.x, home.y + 6, 62, 20, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = c.bg2; ctx.beginPath(); ctx.ellipse(home.x, home.y, 58, 16, 0, 0, Math.PI * 2); ctx.fill();
        // 남은 씨앗 줄(작게)
        for (let j = k + 1; j < kinds.length; j++) drawSeed(ctx, c, kinds[j], 24 + (j - k - 1) * 26, 236, 0.7);
        label(ctx, `${Math.min(k + 1, kinds.length)} / ${kinds.length}`, home.x, 56, { size: 14, color: c.text2 });
        // 지금 씨앗
        if (k < kinds.length) {
          let x = home.x, y = home.y - 8;
          const bt = performance.now() - bounce;
          if (bt < 300) x += Math.sin(bt / 25) * 6 * (1 - bt / 300);
          if (drag) { x = drag.x; y = drag.y; }
          ctx.fillStyle = alpha(c.bg0, 0.4); ctx.beginPath(); ctx.ellipse(x, y + 16, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
          drawSeed(ctx, c, kinds[k], x, y, 2);
        }
        // 서랍장
        rr(ctx, 252, 22, 200, 240, 6); ctx.fillStyle = c.mgWoodDark; ctx.fill();
        for (let b = 0; b < 3; b++) {
          const d = DRAWER(b);
          const open = drop && drop.b === b && performance.now() - drop.at < 420 ? 8 : 0;
          rr(ctx, d.x, d.y + open * 0.2, d.w, d.h, 5); ctx.fillStyle = mix(c.mgWood, c.mgWoodDark, 0.1 * b); ctx.fill();
          ctx.strokeStyle = c.mgWoodDark; ctx.lineWidth = 1.5; ctx.stroke();
          rr(ctx, d.x + 14, d.y + 14, 52, 36, 4); ctx.fillStyle = c.mapPaper; ctx.fill(); // 이름표
          drawSeed(ctx, c, bins[b], d.x + 40, d.y + 32, 1.1);
          rr(ctx, d.x + 104, d.y + 26, 50, 10, 5); ctx.fillStyle = c.mgMetal; ctx.fill(); ctx.strokeStyle = c.mgMetalDark; ctx.stroke(); // 손잡이
          if (open) { ctx.fillStyle = alpha(c.ok, 0.25); rr(ctx, d.x, d.y, d.w, d.h, 5); ctx.fill(); }
        }
        void t;
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; k = 0; put.length = 0; stage.undone(); } };
  },
};
