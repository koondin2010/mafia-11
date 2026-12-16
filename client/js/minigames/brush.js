// brush — 유물 털기(고대 사원 발굴). 흙에 묻힌 유물 위를 붓으로 문질러(끌기) 흙을 걷어 낸다.
// 칸마다 흙이 몇 번 문질러야 벗겨진다. 유물 칸을 모두 드러내면 { cleared }(벗겨진 칸 전부).
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, mix, label, reduced } from './stage.js';

const W = 480, H = 300;

export default {
  id: 'brush',
  mount(container, puzzle, api) {
    const { cols, rows, art, kind } = puzzle;
    const artSet = new Set(art);
    const S = 46, gx = (W - cols * S) / 2, gy = 26;
    const dirt = new Array(cols * rows).fill(1); // 1 = 흙 가득 → 0 = 깨끗
    // 흙 무늬(칸마다 고정된 얼룩) — 매 프레임 같은 모양
    const specks = Array.from({ length: cols * rows }, () => Array.from({ length: 5 }, () => [Math.random() * S, Math.random() * S, 2 + Math.random() * 4]));
    let sent = false, last = null, brushAt = -1e9, pos = null, foundAt = new Map();
    const minMs = MISSION.MIN_MS.brush;
    const scrub = (p) => {
      if (sent) return;
      const moved = last ? Math.hypot(p.x - last.x, p.y - last.y) : 0;
      last = p; pos = p;
      if (moved <= 0) return;
      // 붓 끝은 반 칸 정도 — 가운데 칸 + 가까운 이웃 칸을 조금
      for (let i = 0; i < dirt.length; i++) {
        if (dirt[i] <= 0) continue;
        const cx = gx + (i % cols) * S + S / 2, cy = gy + Math.floor(i / cols) * S + S / 2;
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d > S * 0.85) continue;
        const before = dirt[i];
        dirt[i] = Math.max(0, dirt[i] - moved * 0.0065 * (1 - d / (S * 0.85)));
        if (before > 0 && dirt[i] === 0 && artSet.has(i)) { foundAt.set(i, performance.now()); sfx('relicFound'); }
      }
      if (performance.now() - brushAt > 90) { brushAt = performance.now(); sfx('brush'); }
      if (art.every((i) => dirt[i] <= 0)) {
        sent = true; stage.done();
        const cleared = dirt.map((v, i) => (v <= 0 ? i : -1)).filter((i) => i >= 0);
        setTimeout(() => api.submit({ cleared }), Math.max(450, minMs - api.elapsed() + 80));
      }
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '유물 털기', hint: '흙을 붓으로 문질러 묻힌 유물을 모두 드러내세요',
      down(p) { last = p; pos = p; },
      move(p, _e, held) { pos = p; if (held) scrub(p); },
      up() { last = null; },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        // 발굴 구덩이 틀(돌 테두리)
        ctx.fillStyle = c.mgStoneDark; ctx.fillRect(gx - 10, gy - 10, cols * S + 20, rows * S + 20);
        ctx.fillStyle = c.mgStone; ctx.fillRect(gx - 7, gy - 7, cols * S + 14, rows * S + 14);
        for (let i = 0; i < dirt.length; i++) {
          const x = gx + (i % cols) * S, y = gy + Math.floor(i / cols) * S;
          // 바닥(깨끗한 흙바닥) 또는 유물
          ctx.fillStyle = mix(c.mgSand, c.mgDirt, 0.35); ctx.fillRect(x, y, S, S);
          if (artSet.has(i)) {
            const f = foundAt.has(i) ? Math.min(1, (now - foundAt.get(i)) / (reduced() ? 1 : 300)) : 0;
            const nb = (dx, dy) => { const xx = (i % cols) + dx, yy = Math.floor(i / cols) + dy; return xx >= 0 && yy >= 0 && xx < cols && yy < rows && artSet.has(yy * cols + xx); };
            // 유물 조각: 이웃 유물 쪽으로는 이어서 그린다(한 덩어리로 보이게)
            const pad = 5;
            const x0 = x + (nb(-1, 0) ? 0 : pad), x1 = x + S - (nb(1, 0) ? 0 : pad);
            const y0 = y + (nb(0, -1) ? 0 : pad), y1 = y + S - (nb(0, 1) ? 0 : pad);
            ctx.fillStyle = kind === 2 ? c.mgStoneLight : kind === 1 ? c.mgGold : mix(c.mgGold, c.mgStone, 0.45);
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
            ctx.fillStyle = alpha(c.mgGoldDark, 0.5);
            if (kind === 0) ctx.fillRect(x0, y0 + (y1 - y0) * 0.45, x1 - x0, 3); // 항아리 띠
            if (kind === 1) { ctx.beginPath(); ctx.arc(x + S / 2, y + S / 2, 4, 0, Math.PI * 2); ctx.fill(); } // 가면 장식
            if (kind === 2) ctx.fillRect(x0 + 4, y0 + 4, 3, y1 - y0 - 8); // 뼈 결
            if (f > 0 && f < 1) { ctx.fillStyle = alpha(c.text1, 0.35 * (1 - f)); ctx.fillRect(x, y, S, S); }
          }
          // 흙(남은 만큼 덮음)
          const k = dirt[i];
          if (k > 0) {
            ctx.fillStyle = alpha(c.mgDirt, 0.35 + 0.65 * k); ctx.fillRect(x, y, S, S);
            ctx.fillStyle = alpha(c.mgSoilDark, 0.45 * k);
            for (const [sx, sy, r] of specks[i]) { ctx.beginPath(); ctx.arc(x + sx, y + sy, r, 0, Math.PI * 2); ctx.fill(); }
          }
        }
        // 붓(포인터 위치)
        if (pos && !sent) {
          ctx.save(); ctx.translate(pos.x, pos.y); ctx.rotate(-0.6);
          ctx.fillStyle = c.mgWood; ctx.fillRect(-3, -40, 6, 28);
          ctx.fillStyle = c.mgMetal; ctx.fillRect(-5, -14, 10, 5);
          ctx.fillStyle = c.mgStoneLight; ctx.fillRect(-6, -9, 12, 10);
          ctx.restore();
        }
        const left = art.filter((i) => dirt[i] > 0).length;
        label(ctx, left ? `유물 ${art.length - left} / ${art.length}칸` : '유물을 모두 찾았어요', W / 2, gy + rows * S + 26, { size: 12, color: left ? c.text2 : c.ok });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
