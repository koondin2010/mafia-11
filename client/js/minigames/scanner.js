// scanner — 유물 탐지기(고대 사원 · 발굴 본부·지하 레이더실의 첨단 장비). 땅 단면 격자를 눌러 탐지하면
// 그 칸에서 가장 가까운(아직 못 찾은) 유물까지의 신호가 막대로 뜬다(바로 옆 = 3칸, 두 칸 = 2, 세 칸 = 1, 그 밖 = 0).
// 유물 칸을 누르면 찾음. 모두 찾으면 { found }.
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, label, plate, reduced } from './stage.js';

const W = 480, H = 300;

export default {
  id: 'scanner',
  mount(container, puzzle, api) {
    const { cols, rows, spots } = puzzle;
    const S = 52, gx = 28, gy = 44;
    const found = new Set();
    const probes = new Map(); // 칸 → 신호(0~3)
    let sent = false, pingAt = -1e9, pingCell = -1;
    const minMs = MISSION.MIN_MS.scannerPer * spots.length;
    const xy = (i) => [i % cols, Math.floor(i / cols)];
    const signal = (i) => {
      const [x, y] = xy(i);
      let best = 9;
      for (const s of spots) {
        if (found.has(s)) continue;
        const [sx, sy] = xy(s);
        best = Math.min(best, Math.max(Math.abs(sx - x), Math.abs(sy - y)));
      }
      return best >= 4 ? 0 : 4 - best; // 1칸 = 3막대 … 3칸 = 1막대
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '유물 탐지기', hint: '땅을 눌러 탐지하세요 · 막대가 많을수록 유물이 가까워요',
      down(p) {
        if (sent) return;
        const x = Math.floor((p.x - gx) / S), y = Math.floor((p.y - gy) / S);
        if (x < 0 || y < 0 || x >= cols || y >= rows) return;
        const i = y * cols + x;
        if (found.has(i)) return;
        pingAt = performance.now(); pingCell = i;
        if (spots.includes(i)) {
          found.add(i); probes.delete(i);
          sfx('relicFound');
          for (const k of probes.keys()) probes.set(k, signal(k)); // 찾은 유물은 신호에서 빠진다
          if (found.size === spots.length) {
            sent = true; stage.done();
            setTimeout(() => api.submit({ found: [...found] }), Math.max(450, minMs - api.elapsed() + 80));
          }
          return;
        }
        const sg = signal(i);
        probes.set(i, sg);
        sfx('scanPing', { i: sg });
      },
      draw(ctx, t) {
        const c = C();
        const now = performance.now();
        // 장비 화면 틀
        plate(ctx, gx - 12, gy - 32, cols * S + 24, rows * S + 44, c.mgMetalDark, c.mgMetal);
        ctx.fillStyle = c.mgNight; ctx.fillRect(gx, gy, cols * S, rows * S);
        label(ctx, 'GPR · 지하 투시', gx, gy - 16, { size: 12, color: c.mgCrystalHi, align: 'left' });
        // 땅 단면 지층(어두운 띠) + 격자
        for (let y = 0; y < rows; y++) { ctx.fillStyle = alpha(c.mgCrystal, 0.04 + (y % 2) * 0.03); ctx.fillRect(gx, gy + y * S, cols * S, S); }
        ctx.strokeStyle = alpha(c.mgCrystalHi, 0.18); ctx.lineWidth = 1;
        for (let x = 0; x <= cols; x++) { ctx.beginPath(); ctx.moveTo(gx + x * S + 0.5, gy); ctx.lineTo(gx + x * S + 0.5, gy + rows * S); ctx.stroke(); }
        for (let y = 0; y <= rows; y++) { ctx.beginPath(); ctx.moveTo(gx, gy + y * S + 0.5); ctx.lineTo(gx + cols * S, gy + y * S + 0.5); ctx.stroke(); }
        // 훑는 선(천천히, 장식)
        if (!reduced()) { const sx = gx + ((t / 2600) % 1) * cols * S; ctx.fillStyle = alpha(c.mgCrystalHi, 0.12); ctx.fillRect(sx, gy, 3, rows * S); }
        // 탐지한 칸: 신호 막대
        for (const [i, sg] of probes) {
          const [x, y] = xy(i);
          const bx = gx + x * S + S / 2 - 13, by = gy + y * S + S - 12;
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = k < sg ? (sg >= 3 ? c.mgGold : c.mgCrystalHi) : alpha(c.mgCrystalHi, 0.15);
            ctx.fillRect(bx + k * 10, by - (k + 1) * 9, 7, (k + 1) * 9);
          }
        }
        // 찾은 유물
        for (const i of found) {
          const [x, y] = xy(i);
          const cx = gx + x * S + S / 2, cy = gy + y * S + S / 2;
          ctx.fillStyle = c.mgGold; ctx.beginPath(); ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx, cy + 15); ctx.lineTo(cx - 12, cy); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = c.mgGoldDark; ctx.lineWidth = 1.5; ctx.stroke();
        }
        // 방금 누른 칸: 퍼지는 고리
        const k = (now - pingAt) / 520;
        if (pingCell >= 0 && k < 1) {
          const [x, y] = xy(pingCell);
          ctx.strokeStyle = alpha(c.mgCrystalHi, 1 - k); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(gx + x * S + S / 2, gy + y * S + S / 2, 6 + k * S * 0.6, 0, Math.PI * 2); ctx.stroke();
        }
        // 오른쪽 판: 찾은 수 + 막대 뜻
        const px = gx + cols * S + 30;
        label(ctx, '유물', px + 48, gy + 6, { size: 12, color: c.text2 });
        label(ctx, `${found.size} / ${spots.length}`, px + 48, gy + 32, { size: 20, color: found.size === spots.length ? c.ok : c.text1 });
        const legend = [['바로 옆', 3], ['두 칸', 2], ['세 칸', 1]];
        legend.forEach(([txt, n], r) => {
          const y = gy + 82 + r * 36;
          for (let k2 = 0; k2 < 3; k2++) { ctx.fillStyle = k2 < n ? c.mgCrystalHi : alpha(c.mgCrystalHi, 0.15); ctx.fillRect(px + k2 * 9, y - (k2 + 1) * 6 + 8, 6, (k2 + 1) * 6); }
          label(ctx, txt, px + 36, y + 2, { size: 12, color: c.text2, align: 'left' });
        });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
