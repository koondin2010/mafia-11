// plasma — 플라즈마 균형(협곡 기지 정제 플랜트 · 동쪽 케이블 승강장). 나란히 이어진 탱크 사이의 펌프 화살표를 눌러
// 플라즈마를 옆 탱크로 한 칸씩 옮긴다. 모든 탱크 높이가 같아지면 { moves }. 서버가 같은 이동을 다시 해 본다.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, plate, reduced } from './stage.js';

const W = 520, H = 300;
const TOP = 40, BOT = 236;

export default {
  id: 'plasma',
  mount(container, puzzle, api) {
    const start = puzzle.levels.slice();
    const cap = puzzle.cap;
    const n = start.length;
    let lv = start.slice();
    const moves = [];
    let sent = false, flowAt = -1e9, flowFrom = 0, flowTo = 0;
    const tw = Math.min(84, (W - 80) / n - 34);
    const gap = (W - 40 - n * tw) / (n - 1 || 1);
    const tx = (i) => 20 + i * (tw + gap);
    const cell = (BOT - TOP) / cap;
    // 펌프 버튼: 탱크 i와 i+1 사이, 위 = 오른쪽으로, 아래 = 왼쪽으로
    const pumps = [];
    for (let i = 0; i < n - 1; i++) {
      const cx = tx(i) + tw + gap / 2;
      pumps.push({ a: i, b: i + 1, x: cx - 18, y: 112, w: 36, h: 32 });
      pumps.push({ a: i + 1, b: i, x: cx - 18, y: 152, w: 36, h: 32 });
    }
    const reset = { x: W / 2 - 44, y: 256, w: 88, h: 30 };
    const level = () => lv.every((v) => v === lv[0]);
    const move = (a, b) => {
      if (sent || lv[a] <= 0 || lv[b] >= cap) { sfx('deny'); stage.shake(); return; }
      lv[a]--; lv[b]++;
      moves.push([a, b]);
      flowAt = performance.now(); flowFrom = a; flowTo = b;
      sfx('plasmaPump');
      if (level()) { sent = true; stage.done(); setTimeout(() => api.submit({ moves: moves.slice() }), 400); }
    };
    const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const stage = makeStage(container, {
      w: W, h: H, label: '플라즈마 균형', hint: '탱크 사이 펌프를 눌러 옮기세요 · 모든 탱크 높이를 똑같이',
      down(p) {
        if (sent) return;
        if (inR(p, reset)) { lv = start.slice(); moves.length = 0; sfx('switchOff'); return; }
        const pm = pumps.find((r) => inR(p, r));
        if (pm) move(pm.a, pm.b);
      },
      draw(ctx, t) {
        const c = C();
        const now = performance.now();
        const avg = start.reduce((s, v) => s + v, 0) / n;
        // 목표 선(평균) — 정수일 때만 의미, 서버는 항상 정수 평균으로 만든다
        const gy = BOT - avg * cell;
        for (let i = 0; i < n; i++) {
          const x = tx(i);
          // 탱크 몸통(유리) + 금속 테
          plate(ctx, x - 4, TOP - 10, tw + 8, BOT - TOP + 20, c.mgMetalDark, c.mgMetal);
          rr(ctx, x, TOP, tw, BOT - TOP, 4); ctx.fillStyle = c.mgNight; ctx.fill();
          const h = lv[i] * cell;
          const wob = reduced() ? 0 : Math.sin(t / 300 + i) * 1.5;
          ctx.save(); rr(ctx, x, TOP, tw, BOT - TOP, 4); ctx.clip();
          ctx.fillStyle = c.mgPlasmaDark; ctx.fillRect(x, BOT - h, tw, h);
          ctx.fillStyle = c.mgPlasma; ctx.fillRect(x + 4, BOT - h + 3 + wob, tw - 8, Math.max(0, h - 6));
          // 거품
          if (!reduced()) for (let k = 0; k < 3; k++) { const by = BOT - ((t / 30 + k * 47 + i * 23) % Math.max(1, h)); if (h > 8) { ctx.fillStyle = alpha(c.mgCrystalHi, 0.5); ctx.fillRect(x + 8 + ((k * 19 + i * 7) % (tw - 16)), by, 3, 3); } }
          ctx.restore();
          // 눈금
          ctx.fillStyle = alpha(c.text3, 0.6);
          for (let k = 1; k < cap; k++) ctx.fillRect(x, BOT - k * cell, 6, 1);
          label(ctx, String(lv[i]), x + tw / 2, BOT + 14, { size: 12, color: level() ? c.ok : c.text2 });
        }
        // 목표 선
        ctx.strokeStyle = alpha(c.ok, 0.8); ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(14, gy); ctx.lineTo(W - 14, gy); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, '같은 높이로', W - 16, gy - 9, { size: 10, color: c.ok, align: 'right' });
        // 관 + 펌프
        for (let i = 0; i < n - 1; i++) {
          const x0 = tx(i) + tw + 4, x1 = tx(i + 1) - 4;
          ctx.fillStyle = c.mgMetalDark; ctx.fillRect(x0, 146, x1 - x0, 8);
          const f = (now - flowAt) / 260;
          if (f < 1 && Math.min(flowFrom, flowTo) === i) {
            const dir = flowTo > flowFrom ? 1 : -1;
            const px = dir > 0 ? x0 + (x1 - x0) * f : x1 - (x1 - x0) * f;
            ctx.fillStyle = c.mgPlasma; ctx.fillRect(px - 5, 147, 10, 6);
          }
        }
        pumps.forEach((r) => {
          const right = r.b > r.a;
          const ok = lv[r.a] > 0 && lv[r.b] < cap && !sent;
          plate(ctx, r.x, r.y, r.w, r.h, ok ? mix(c.mgMetalDark, c.mgPlasmaDark, 0.4) : c.mgMetalDark, ok ? c.mgPlasma : c.mgMetal);
          ctx.fillStyle = ok ? c.mgPlasma : c.text3;
          const cx = r.x + r.w / 2, cy = r.y + r.h / 2, d = right ? 1 : -1;
          ctx.beginPath(); ctx.moveTo(cx + 9 * d, cy); ctx.lineTo(cx - 6 * d, cy - 8); ctx.lineTo(cx - 6 * d, cy + 8); ctx.closePath(); ctx.fill();
        });
        plate(ctx, reset.x, reset.y, reset.w, reset.h, c.mgMetalDark, c.mgMetal);
        label(ctx, '처음부터', reset.x + reset.w / 2, reset.y + reset.h / 2, { size: 12, color: c.text2 });
        label(ctx, `이동 ${moves.length}`, 20, 272, { size: 11, color: c.text3, align: 'left' });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; lv = start.slice(); moves.length = 0; stage.undone(); stage.shake(); } };
  },
};
