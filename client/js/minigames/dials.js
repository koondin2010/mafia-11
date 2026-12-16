// dials — 돌 다이얼 자물쇠(고대 사원 · 벽 패널). 위 상인방에 새겨진 열쇠 문양을 보고,
// 다이얼마다 ▲▼로 돌려 창 안의 문양을 맞춘다(6종이 돌아가며 나온다). 모두 맞으면 { values }.
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, label, reduced } from './stage.js';
import { drawGlyph, stoneSlab } from './templeGlyphs.js';

const W = 460, H = 300;

export default {
  id: 'dials',
  mount(container, puzzle, api) {
    const { target } = puzzle;
    const n = target.length;
    const values = puzzle.start.slice();
    const shown = values.map((v) => v);
    let sent = false, last = performance.now();
    const DW = 74, G = 22, x0 = (W - (n * DW + (n - 1) * G)) / 2;
    const col = (i) => x0 + i * (DW + G);
    const up = (i) => ({ x: col(i), y: 118, w: DW, h: 34 });
    const win = (i) => ({ x: col(i), y: 156, w: DW, h: 72 });
    const dn = (i) => ({ x: col(i), y: 232, w: DW, h: 34 });
    const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const minMs = MISSION.MIN_MS.dialsPer * n;
    const turn = (i, d) => {
      values[i] = (values[i] + d + 6) % 6;
      sfx('stoneGrind');
      if (values.every((v, k) => v === target[k])) {
        sent = true; stage.done(); setTimeout(() => sfx('stoneGlow'), 200);
        setTimeout(() => api.submit({ values: values.slice() }), Math.max(500, minMs - api.elapsed() + 80));
      }
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '돌 다이얼 자물쇠', hint: '위에 새겨진 문양과 똑같이 다이얼을 돌리세요',
      down(p) {
        if (sent) return;
        for (let i = 0; i < n; i++) {
          if (inR(p, up(i))) return turn(i, -1);
          if (inR(p, dn(i)) || inR(p, win(i))) return turn(i, 1);
        }
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        // 상인방(열쇠 문양)
        stoneSlab(ctx, x0 - 20, 18, n * DW + (n - 1) * G + 40, 84, c, { depth: 5 });
        for (let i = 0; i < n; i++) drawGlyph(ctx, target[i], col(i) + DW / 2, 58, 40, c.mgCarve, { carvedColor: alpha(c.mgStoneLight, 0.9) });
        for (let i = 0; i < n; i++) {
          // 보이는 문양 위치(부드럽게 따라감, 원형으로 가까운 쪽)
          let d = values[i] - shown[i];
          if (d > 3) d -= 6; if (d < -3) d += 6;
          shown[i] = reduced() ? values[i] : shown[i] + d * Math.min(1, dt * 16);
          if (Math.abs(d) < 0.01) shown[i] = values[i];
          // ▲ ▼ 돌 버튼
          for (const [r, dir] of [[up(i), -1], [dn(i), 1]]) {
            stoneSlab(ctx, r.x, r.y, r.w, r.h - 4, c, { depth: 4 });
            ctx.fillStyle = c.mgCarve; ctx.beginPath();
            const mx = r.x + r.w / 2, my = r.y + (r.h - 4) / 2;
            ctx.moveTo(mx - 9, my + dir * -5); ctx.lineTo(mx + 9, my + dir * -5); ctx.lineTo(mx, my + dir * 6); ctx.closePath(); ctx.fill();
          }
          // 창: 원통이 굴러가듯 위아래 문양이 살짝 보인다
          const r = win(i);
          ctx.fillStyle = c.mgCarve; ctx.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
          ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
          const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
          g.addColorStop(0, c.mgStoneDark); g.addColorStop(0.5, c.mgStoneLight); g.addColorStop(1, c.mgStoneDark);
          ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
          const base = Math.floor(shown[i]), frac = shown[i] - base;
          for (let k = -1; k <= 2; k++) {
            const gid = ((base + k) % 6 + 6) % 6;
            const y = r.y + r.h / 2 + (k - frac) * 54;
            const ok = values[i] === target[i] && k === 0 && frac < 0.02;
            drawGlyph(ctx, gid, r.x + r.w / 2, y, 36, ok ? c.mgGoldDark : c.mgCarve);
          }
          ctx.restore();
          if (values[i] === target[i]) { ctx.strokeStyle = c.mgGold; ctx.lineWidth = 2; ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4); }
        }
        const okN = values.filter((v, k) => v === target[k]).length;
        label(ctx, `${okN} / ${n}`, W - 24, 284, { size: 12, color: okN === n ? c.ok : c.text2, align: 'right' });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
