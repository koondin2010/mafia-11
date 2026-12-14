// signal — 신호 맞추기(사막 기지 통신·레이더). 오실로스코프의 내 파형(초록)을 목표 파형(노랑 점선)에 겹친다.
// 주파수·진폭 다이얼 두 개 — 누른 채 위아래로 끌거나 초점 후 ↑↓. 둘 다 맞고 손을 떼면 { freq, amp }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, label, clamp } from './stage.js';

const W = 480, H = 280;
const SC = { x: 16, y: 16, w: 300, h: 220 };
const DIAL = [{ x: 396, y: 78, key: 'freq', name: '주파수' }, { x: 396, y: 196, key: 'amp', name: '진폭' }];

export default {
  id: 'signal',
  mount(container, puzzle, api) {
    const v = { freq: puzzle.start.freq, amp: puzzle.start.amp };
    const tg = puzzle.target, tol = puzzle.tolerance;
    let drag = null, sent = false, staticAt = 0;
    const ok = (k) => Math.abs(v[k] - tg[k]) <= tol - 0.6;
    const close = () => clamp(1 - (Math.abs(v.freq - tg.freq) + Math.abs(v.amp - tg.amp)) / 80, 0, 1);
    const tryDone = () => { if (!sent && ok('freq') && ok('amp')) { sent = true; stage.done(); sfx('switchOn'); api.submit({ freq: v.freq, amp: v.amp }); } };
    const stage = makeStage(container, {
      w: W, h: H, label: '신호 맞추기', hint: '다이얼을 누른 채 위아래로 끌어 초록 파형을 노란 점선에 겹치세요',
      down(p) {
        if (sent) return;
        const d = DIAL.find((q) => Math.hypot(p.x - q.x, p.y - q.y) < 48);
        if (d) { drag = { key: d.key, y: p.y, v0: v[d.key] }; sfx('wireGrab'); }
      },
      move(p, e, dragging) {
        if (!dragging || !drag) return;
        const nv = Math.round(clamp(drag.v0 + (drag.y - p.y) * 0.6, 0, 100));
        if (nv !== v[drag.key] && performance.now() > staticAt) { sfx(close() > 0.9 ? 'servo' : 'radio'); staticAt = performance.now() + 80; }
        v[drag.key] = nv;
      },
      up() { drag = null; tryDone(); },
      draw(ctx, t) {
        const c = C();
        rr(ctx, SC.x - 6, SC.y - 6, SC.w + 12, SC.h + 12, 6); ctx.fillStyle = c.mgMetalDark; ctx.fill();
        rr(ctx, SC.x, SC.y, SC.w, SC.h, 4); ctx.fillStyle = c.mgScope; ctx.fill();
        ctx.strokeStyle = alpha(c.mgScopeLine, 0.12); ctx.lineWidth = 1;
        for (let x = 1; x < 10; x++) { ctx.beginPath(); ctx.moveTo(SC.x + (SC.w * x) / 10, SC.y); ctx.lineTo(SC.x + (SC.w * x) / 10, SC.y + SC.h); ctx.stroke(); }
        for (let y = 1; y < 8; y++) { ctx.beginPath(); ctx.moveTo(SC.x, SC.y + (SC.h * y) / 8); ctx.lineTo(SC.x + SC.w, SC.y + (SC.h * y) / 8); ctx.stroke(); }
        const wave = (f, a, ph, jit) => {
          ctx.beginPath();
          for (let x = 0; x <= SC.w; x += 2) {
            const k = x / SC.w;
            const y = SC.y + SC.h / 2 - Math.sin(k * Math.PI * 2 * (1 + f / 100 * 5) + ph) * (a / 100) * (SC.h / 2 - 8) + (jit ? (Math.random() - 0.5) * jit : 0);
            x ? ctx.lineTo(SC.x + x, y) : ctx.moveTo(SC.x + x, y);
          }
          ctx.stroke();
        };
        const ph = t / 400;
        ctx.strokeStyle = c.mgScopeTarget; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); wave(tg.freq, tg.amp, ph, 0); ctx.setLineDash([]);
        ctx.strokeStyle = c.mgScopeLine; ctx.lineWidth = 2.5; wave(v.freq, v.amp, ph, (1 - close()) * 10);
        // 수신 막대
        const bars = Math.round(close() * 5);
        for (let k = 0; k < 5; k++) { ctx.fillStyle = k < bars ? c.mgScopeLine : alpha(c.mgScopeLine, 0.15); ctx.fillRect(SC.x + SC.w - 44 + k * 8, SC.y + SC.h - 12 - k * 4, 5, 4 + k * 4); }
        for (const d of DIAL) {
          const good = ok(d.key);
          ctx.fillStyle = c.bg0; ctx.beginPath(); ctx.arc(d.x, d.y, 42, 0, Math.PI * 2); ctx.fill();
          for (let k = 0; k <= 10; k++) {
            const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
            ctx.strokeStyle = c.text3; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(d.x + Math.cos(a) * 36, d.y + Math.sin(a) * 36); ctx.lineTo(d.x + Math.cos(a) * 41, d.y + Math.sin(a) * 41); ctx.stroke();
          }
          ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(d.x, d.y, 28, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = good ? c.okLine : c.mgMetalDark; ctx.lineWidth = 2; ctx.stroke();
          const a = Math.PI * 0.75 + (v[d.key] / 100) * Math.PI * 1.5;
          ctx.strokeStyle = good ? c.ok : c.bg0; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(d.x + Math.cos(a) * 8, d.y + Math.sin(a) * 8); ctx.lineTo(d.x + Math.cos(a) * 24, d.y + Math.sin(a) * 24); ctx.stroke();
          label(ctx, d.name, d.x, d.y + 54, { size: 12, color: c.text2 });
        }
      },
    });
    // 키보드: 다이얼 대신 화살표(↑↓ 주파수, ←→ 진폭)
    const keydown = (e) => {
      if (sent) return;
      const map = { ArrowUp: ['freq', 1], ArrowDown: ['freq', -1], ArrowRight: ['amp', 1], ArrowLeft: ['amp', -1] }[e.key];
      if (!map) return;
      e.preventDefault();
      v[map[0]] = clamp(v[map[0]] + map[1], 0, 100);
      sfx('servo');
      clearTimeout(keyT); keyT = setTimeout(tryDone, 350);
    };
    let keyT = 0;
    window.addEventListener('keydown', keydown);
    return { unmount() { stage.stop(); clearTimeout(keyT); window.removeEventListener('keydown', keydown); }, wrong() { sent = false; stage.undone(); } };
  },
};
