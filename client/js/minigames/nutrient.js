// nutrient — 영양액 배합(외계 온실 생장등실). 세 가지 영양 원액의 양(0~100)을 스포이트 막대로 조절해 왼쪽 견본 플라스크와 같은 색을 만든다.
// 가운데 일치도 바늘이 초록에 들고 세 값이 모두 허용 범위 안이면(손을 뗐을 때) { values }.
// 10.16: 막대마다 목표 구간(초록 띠)을 보여 준다 — 색만 보고 맞추기가 너무 어려웠다.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, clamp } from './stage.js';

const W = 480, H = 290;
const SL = (i) => ({ x: 306 + i * 58, y0: 46, y1: 236 });

export function brew(c, v) {
  let p = c.mgGlass;
  [c.mgNut1, c.mgNut2, c.mgNut3].forEach((n, i) => { p = mix(p, n, (v[i] / 100) * 0.62); });
  return p;
}

export default {
  id: 'nutrient',
  mount(container, puzzle, api) {
    const v = puzzle.start.slice(), tg = puzzle.target, tol = puzzle.tolerance;
    let drag = -1, sent = false, tickAt = 0;
    const within = (i) => Math.abs(v[i] - tg[i]) <= tol - 0.6;
    const match = () => clamp(1 - Math.max(...v.map((x, i) => Math.abs(x - tg[i]))) / 60, 0, 1);
    const setFrom = (p) => {
      const s = SL(drag);
      const nv = Math.round(clamp(((s.y1 - p.y) / (s.y1 - s.y0)) * 100, 0, 100));
      if (nv !== v[drag] && performance.now() > tickAt) { sfx('drip'); tickAt = performance.now() + 90; }
      v[drag] = nv;
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '영양액 배합', hint: '막대 손잡이를 초록 띠 안으로 옮기면 견본과 같은 색이 돼요',
      down(p) {
        if (sent) return;
        for (let i = 0; i < 3; i++) { const s = SL(i); if (Math.abs(p.x - s.x) < 24 && p.y > s.y0 - 16 && p.y < s.y1 + 16) { drag = i; setFrom(p); return; } }
      },
      move(p, e, dragging) { if (dragging && drag >= 0) setFrom(p); },
      up() {
        drag = -1;
        if (!sent && v.every((_, i) => within(i))) { sent = true; stage.done(); sfx('wireOk'); api.submit({ values: v.slice() }); }
      },
      draw(ctx, t) {
        const c = C();
        flask(ctx, c, 64, brew(c, tg), '견본', t);
        flask(ctx, c, 190, brew(c, v), '배합', t);
        // 일치도 바늘
        const m = match();
        const gx = 127, gy = 278;
        ctx.strokeStyle = c.bg2; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(gx, gy, 40, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        ctx.strokeStyle = c.ok; ctx.beginPath(); ctx.arc(gx, gy, 40, Math.PI * 1.78, Math.PI * 1.9); ctx.stroke();
        const a = Math.PI * (1.1 + 0.8 * m);
        ctx.strokeStyle = m > 0.88 ? c.ok : c.text1; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * 36, gy + Math.sin(a) * 36); ctx.stroke();
        label(ctx, '일치도', gx, gy - 12, { size: 10, color: c.text3 });
        // 원액 막대
        [c.mgNut1, c.mgNut2, c.mgNut3].forEach((col, i) => {
          const s = SL(i), h = s.y1 - s.y0;
          rr(ctx, s.x - 14, s.y0 - 30, 28, 22, 5); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1; ctx.stroke(); // 병
          ctx.fillStyle = c.mgMetalDark; ctx.fillRect(s.x - 5, s.y0 - 38, 10, 9);
          rr(ctx, s.x - 7, s.y0, 14, h, 7); ctx.fillStyle = c.bg0; ctx.fill();
          // 목표 구간 안내(쉽게): 막대 옆에 견본 값 ± 허용 범위를 옅은 초록 띠로 보여 준다
          const lo = Math.max(0, tg[i] - tol + 0.6), hi = Math.min(100, tg[i] + tol - 0.6);
          const by0 = s.y1 - (h * hi) / 100, by1 = s.y1 - (h * lo) / 100;
          rr(ctx, s.x - 11, by0, 22, by1 - by0, 4); ctx.fillStyle = c.okFill; ctx.fill(); ctx.strokeStyle = c.okLine; ctx.lineWidth = 1; ctx.stroke();
          const fh = (h * v[i]) / 100;
          rr(ctx, s.x - 5, s.y1 - fh, 10, fh, 5); ctx.fillStyle = alpha(col, 0.85); ctx.fill();
          const ky = s.y1 - fh;
          rr(ctx, s.x - 17, ky - 7, 34, 14, 4); ctx.fillStyle = within(i) ? c.okFill : c.mapProp; ctx.fill(); ctx.strokeStyle = within(i) ? c.okLine : c.lineStrong; ctx.stroke();
          label(ctx, String(v[i]), s.x, s.y1 + 16, { size: 12, color: c.text2 });
        });
      },
    });
    function flask(ctx, c, x, col, name, t) {
      const y = 70;
      ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x - 10, y + 40); ctx.lineTo(x - 44, y + 130); ctx.quadraticCurveTo(x - 46, y + 142, x - 34, y + 142);
      ctx.lineTo(x + 34, y + 142); ctx.quadraticCurveTo(x + 46, y + 142, x + 44, y + 130); ctx.lineTo(x + 10, y + 40); ctx.lineTo(x + 10, y); ctx.closePath();
      ctx.fillStyle = alpha(c.mgGlass, 0.12); ctx.fill();
      ctx.save(); ctx.clip();
      const wave = Math.sin(t / 500 + x) * 2;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 60, y + 78 + wave); ctx.quadraticCurveTo(x, y + 72 - wave, x + 60, y + 78 + wave); ctx.lineTo(x + 60, y + 150); ctx.lineTo(x - 60, y + 150); ctx.fill();
      ctx.fillStyle = alpha(c.text1, 0.18);
      for (let k = 0; k < 3; k++) { const by = y + 135 - ((t / 30 + k * 23 + x) % 60); ctx.beginPath(); ctx.arc(x - 12 + k * 12, by, 2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = alpha(c.text1, 0.2); ctx.fillRect(x - 30, y + 100, 3, 30);
      label(ctx, name, x, y - 14, { size: 12, color: c.text2 });
    }
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); } };
  },
};
