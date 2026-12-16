// glyphs — 석판 해독(고대 사원 · 벽 패널). 위 석판에 새겨진 문양 줄을 왼쪽부터 같은 순서로 아래 문양 돌을 눌러 맞춘다.
// 석판은 계속 보인다(기억 게임 아님). 맞은 칸은 금빛으로 차오르고, 틀리면 처음부터. 다 맞으면 { seq }.
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, label, reduced } from './stage.js';
import { drawGlyph, stoneSlab } from './templeGlyphs.js';

const W = 480, H = 300;

export default {
  id: 'glyphs',
  mount(container, puzzle, api) {
    const { target, pad } = puzzle;
    const n = target.length;
    let got = 0, sent = false, missAt = -1e9, pressAt = new Map(), litAt = [];
    const slot = (i) => ({ x: W / 2 - (n * 62 - 10) / 2 + i * 62, y: 34, w: 52, h: 56 });
    const btn = (k) => ({ x: 56 + (k % 4) * 96, y: 140 + Math.floor(k / 4) * 74, w: 80, h: 60 });
    const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const minMs = MISSION.MIN_MS.glyphsPer * n;
    const stage = makeStage(container, {
      w: W, h: H, label: '석판 해독', hint: '석판의 문양을 왼쪽부터 같은 순서로 누르세요',
      down(p) {
        if (sent) return;
        for (let k = 0; k < pad.length; k++) {
          if (!inR(p, btn(k))) continue;
          const g = pad[k];
          pressAt.set(k, performance.now());
          if (g === target[got]) {
            litAt[got] = performance.now();
            got += 1;
            sfx('stoneTap', { i: got });
            if (got === n) {
              sent = true; stage.done(); sfx('stoneGlow');
              setTimeout(() => api.submit({ seq: target.slice() }), Math.max(450, minMs - api.elapsed() + 80));
            }
          } else {
            got = 0; litAt = []; missAt = performance.now();
            sfx('wireBad'); stage.shake();
          }
          return;
        }
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        // 석판(벽에 박힌 큰 판)
        const bx = slot(0).x - 18, bw = n * 62 - 10 + 36;
        stoneSlab(ctx, bx, 18, bw, 88, c, { depth: 5 });
        for (let i = 0; i < n; i++) {
          const r = slot(i);
          ctx.fillStyle = alpha(c.mgCarve, 0.35); ctx.fillRect(r.x, r.y, r.w, r.h);
          const on = i < got;
          const k = on ? Math.min(1, (now - (litAt[i] ?? 0)) / (reduced() ? 1 : 220)) : 0;
          if (on) { ctx.fillStyle = alpha(c.mgGold, 0.25 * k); ctx.fillRect(r.x, r.y, r.w, r.h); }
          drawGlyph(ctx, target[i], r.x + r.w / 2, r.y + r.h / 2, 38, on ? c.mgGold : c.mgCarve, { carvedColor: on ? c.mgGoldDark : alpha(c.mgStoneLight, 0.8) });
          if (i === got && !sent) { ctx.fillStyle = c.mgGold; ctx.fillRect(r.x + 8, r.y + r.h + 4, r.w - 16, 3); }
        }
        // 틀림: 석판에 금이 번쩍(짧게)
        const miss = Math.max(0, 1 - (now - missAt) / 380);
        if (miss > 0) { ctx.fillStyle = alpha(c.mafia, 0.18 * miss); ctx.fillRect(bx, 18, bw, 88); }
        // 문양 돌 8개
        for (let k = 0; k < pad.length; k++) {
          const r = btn(k);
          const d = Math.max(0, 1 - (now - (pressAt.get(k) ?? -1e9)) / 140);
          stoneSlab(ctx, r.x, r.y, r.w, r.h - 6, c, { lift: d * 3, depth: 6 - d * 3 });
          drawGlyph(ctx, pad[k], r.x + r.w / 2, r.y + d * 3 + (r.h - 6) / 2, 34, c.mgCarve, { carvedColor: alpha(c.mgStoneLight, 0.9) });
        }
        label(ctx, `${got} / ${n}`, W - 30, 62, { size: 14, color: got === n ? c.ok : c.text2, align: 'right' });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; got = 0; litAt = []; stage.undone(); stage.shake(); } };
  },
};
