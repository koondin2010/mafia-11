// crystal — 수정 정렬(협곡 기지 수정 동굴 · 탐사 기록실 · 지진 수리). 밝기가 다른 수정을 왼쪽부터 어두운 → 밝은 순서로 놓는다.
// 수정 두 개를 차례로 누르면 자리가 바뀐다. 순서가 맞으면 { order: 처음 자리 번호를 왼쪽부터 }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, reduced } from './stage.js';

const W = 500, H = 280;

export default {
  id: 'crystal',
  mount(container, puzzle, api) {
    const shades = puzzle.shades;
    const n = shades.length;
    const arr = shades.map((_, i) => i); // 자리 → 처음 번호
    const slotX = (k) => 50 + (k + 0.5) * ((W - 100) / n);
    const anim = arr.map((_, k) => slotX(k)); // 수정 번호 → 지금 그려지는 x
    let sel = -1, sent = false;
    const sorted = () => arr.every((idx, k) => k === 0 || shades[idx] > shades[arr[k - 1]]);
    const stage = makeStage(container, {
      w: W, h: H, label: '수정 정렬', hint: '두 수정을 차례로 눌러 자리를 바꾸세요 · 왼쪽이 가장 어둡게',
      down(p) {
        if (sent) return;
        const k = Math.floor((p.x - 50) / ((W - 100) / n));
        if (k < 0 || k >= n || p.y < 60 || p.y > 230) { sel = -1; return; }
        if (sel < 0) { sel = k; sfx('crystalChime', { i: shades[arr[k]] }); return; }
        if (sel !== k) { [arr[sel], arr[k]] = [arr[k], arr[sel]]; sfx('crystalSwap'); }
        sel = -1;
        if (sorted()) { sent = true; stage.done(); sfx('crystalChime', { i: 100 }); setTimeout(() => api.submit({ order: arr.slice() }), 400); }
      },
      draw(ctx, t) {
        const c = C();
        // 동굴 벽 + 받침대
        rr(ctx, 16, 16, W - 32, H - 32, 6); ctx.fillStyle = c.mgNight; ctx.fill();
        // 어두움 → 밝음 띠
        for (let k = 0; k < 40; k++) { ctx.fillStyle = mix(c.mgCrystalDim, c.mgCrystalHi, k / 39); ctx.fillRect(60 + k * ((W - 120) / 40), 250, (W - 120) / 40 + 1, 6); }
        label(ctx, '어둡게', 60, 238, { size: 11, color: c.text3, align: 'left' });
        label(ctx, '밝게', W - 60, 238, { size: 11, color: c.text3, align: 'right' });
        for (let k = 0; k < n; k++) {
          const x = slotX(k);
          ctx.fillStyle = c.mgStrata4; ctx.beginPath(); ctx.ellipse(x, 206, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = c.mgStrata2; ctx.fillRect(x - 30, 206, 60, 10);
          ctx.fillStyle = c.mgStrata4; ctx.beginPath(); ctx.ellipse(x, 216, 30, 8, 0, 0, Math.PI); ctx.fill();
        }
        // 수정
        arr.forEach((idx, k) => {
          const want = slotX(k);
          anim[idx] += (want - anim[idx]) * (reduced() ? 1 : 0.25);
          const x = anim[idx];
          const lift = k === sel ? 12 : 0;
          const v = shades[idx] / 100;
          const body = mix(c.mgCrystalDim, c.mgCrystalHi, v);
          const side = mix(c.mgCrystalDim, c.mgCrystal, v * 0.8);
          const bob = sent && !reduced() ? Math.sin(t / 200 + k) * 2 : 0;
          const top = 86 - lift + bob, base = 204 - lift;
          ctx.fillStyle = side;
          ctx.beginPath(); ctx.moveTo(x - 18, base); ctx.lineTo(x - 20, top + 26); ctx.lineTo(x, top); ctx.lineTo(x, base + 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = body;
          ctx.beginPath(); ctx.moveTo(x, base + 4); ctx.lineTo(x, top); ctx.lineTo(x + 20, top + 26); ctx.lineTo(x + 18, base); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = alpha(c.mgCrystalHi, 0.3 + v * 0.5); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, base + 4); ctx.moveTo(x - 10, top + 40); ctx.lineTo(x + 8, top + 18); ctx.stroke();
          // 작은 곁가지 결정
          ctx.fillStyle = side;
          ctx.beginPath(); ctx.moveTo(x - 26, base); ctx.lineTo(x - 30, base - 34); ctx.lineTo(x - 18, base - 10); ctx.closePath(); ctx.fill();
          if (k === sel) { ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.strokeRect(x - 32, top - 8, 64, base - top + 22); }
        });
        if (sent) label(ctx, '공명 안정', W / 2, 40, { size: 14, color: c.ok });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
