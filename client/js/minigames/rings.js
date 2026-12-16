// rings — 해시계 원반(고대 사원 · 횃불 소등 수리 포함). 겹친 돌 원반(바깥 → 안)을 눌러 한 칸(45°)씩 시계 방향으로 돌린다.
// 바깥 원반을 돌리면 바로 안쪽 원반도 같이 돈다(맨 안쪽은 혼자). 모든 금빛 홈이 맨 위 태양 표시에 오면 { turns }.
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, alpha, label, plate, reduced } from './stage.js';

const W = 460, H = 300;
const after = (start, turns) => start.map((s, i) => (s + turns[i] + (i > 0 ? turns[i - 1] : 0)) % 8);

export default {
  id: 'rings',
  mount(container, puzzle, api) {
    const start = puzzle.start.slice();
    const n = start.length;
    let turns = start.map(() => 0);
    let shown = start.map((v) => v); // 그림용(부드럽게 따라감, 칸 단위 실수)
    let sent = false, last = performance.now(), pressAt = start.map(() => -1e9);
    const cx = 170, cy = 152, R0 = 128, step = R0 / (n + 0.6);
    const radius = (i) => R0 - i * step; // i = 0 바깥
    const reset = { x: 338, y: 236, w: 96, h: 32 };
    const minMs = MISSION.MIN_MS.ringsPer * n;
    const goal = () => after(start, turns);
    const stage = makeStage(container, {
      w: W, h: H, label: '해시계 원반', hint: '원반을 눌러 돌리세요 · 바깥 원반은 안쪽 원반도 같이 돌려요',
      down(p) {
        if (sent) return;
        if (p.x >= reset.x && p.x <= reset.x + reset.w && p.y >= reset.y && p.y <= reset.y + reset.h) { turns = start.map(() => 0); sfx('stoneGrind'); return; }
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d > R0 + 6) return;
        let i = n - 1;
        for (let k = 0; k < n; k++) if (d > radius(k) - step) { i = k; break; }
        if (turns[i] >= 200) return;
        turns[i] += 1; pressAt[i] = performance.now();
        sfx('stoneGrind');
        if (goal().every((v) => v === 0)) {
          sent = true; stage.done(); setTimeout(() => sfx('stoneGlow'), 260);
          setTimeout(() => api.submit({ turns: turns.slice() }), Math.max(600, minMs - api.elapsed() + 80));
        }
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        const tgt = goal();
        // 보이는 각도는 실제 칸을 따라 시계 방향으로만 굴러간다
        for (let i = 0; i < n; i++) {
          let want = tgt[i];
          while (want < shown[i] - 1e-6) want += 8;
          shown[i] = reduced() ? want : shown[i] + Math.min(want - shown[i], dt * 14);
          if (Math.abs(shown[i] - want) < 1e-3) shown[i] = want % 8;
        }
        // 받침돌
        ctx.fillStyle = c.mgStoneDark; ctx.beginPath(); ctx.arc(cx, cy + 6, R0 + 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.mgStone; ctx.beginPath(); ctx.arc(cx, cy, R0 + 10, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < n; i++) {
          const r = radius(i);
          const lit = Math.max(0, 1 - (now - pressAt[i]) / 160);
          ctx.fillStyle = i % 2 ? c.mgStoneLight : c.mgStone;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = c.mgCarve; ctx.lineWidth = 2; ctx.stroke();
          if (lit > 0) { ctx.fillStyle = alpha(c.mgGold, 0.12 * lit); ctx.fill(); }
          // 새김 눈금 8개 + 금빛 홈 하나
          const a0 = -Math.PI / 2 + (shown[i] / 8) * Math.PI * 2;
          ctx.strokeStyle = alpha(c.mgCarve, 0.55); ctx.lineWidth = 1.5;
          for (let k = 1; k < 8; k++) {
            const a = a0 + (k / 8) * Math.PI * 2;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - step * 0.72), cy + Math.sin(a) * (r - step * 0.72)); ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); ctx.stroke();
          }
          const ok = tgt[i] === 0 && Math.abs(shown[i] % 8) < 0.02;
          ctx.strokeStyle = ok ? c.mgGold : c.mgGoldDark; ctx.lineWidth = 7; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a0) * (r - step * 0.78), cy + Math.sin(a0) * (r - step * 0.78)); ctx.lineTo(cx + Math.cos(a0) * (r - 7), cy + Math.sin(a0) * (r - 7)); ctx.stroke();
          ctx.lineCap = 'butt';
        }
        // 가운데 태양 원반 + 맨 위 태양 표시
        ctx.fillStyle = c.mgGoldDark; ctx.beginPath(); ctx.arc(cx, cy, step * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.mgGold; ctx.beginPath(); ctx.arc(cx, cy, step * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.mgGold;
        ctx.beginPath(); ctx.moveTo(cx, cy - R0 - 4); ctx.lineTo(cx - 11, cy - R0 - 22); ctx.lineTo(cx + 11, cy - R0 - 22); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = c.mgGoldDark; ctx.lineWidth = 1; ctx.stroke();
        // 오른쪽: 원반별 맞음 표시
        label(ctx, '금빛 홈을 맨 위로', 386, 46, { size: 12, color: c.text2 });
        for (let i = 0; i < n; i++) {
          const y = 84 + i * 40;
          const ok = tgt[i] === 0;
          plate(ctx, 342, y - 14, 88, 28, ok ? alpha(c.mgGold, 0.25) : alpha(c.mgStoneDark, 0.6), ok ? c.mgGold : c.mgStone);
          label(ctx, ['바깥', '가운데', '안쪽', '심장'][i] ?? `${i + 1}`, 386, y, { size: 12, color: ok ? c.mgGold : c.text2 });
        }
        plate(ctx, reset.x, reset.y, reset.w, reset.h, c.mgStoneDark, c.mgStone);
        label(ctx, '처음부터', reset.x + reset.w / 2, reset.y + reset.h / 2, { size: 12, color: c.text1 });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; turns = start.map(() => 0); stage.undone(); stage.shake(); } };
  },
};
