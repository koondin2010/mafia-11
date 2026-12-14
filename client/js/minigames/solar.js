// solar — 태양판 각도 맞추기(사막 기지 태양광 밭). 판을 누른 채 끌면 손가락 쪽으로 판의 앞면이 돈다. 햇빛을 정면으로 받으면 판 아래 표시등이 켜진다.
// 모든 판이 해를 향하고 손을 떼면 { angles }(도, 판 → 해 방향).
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, clamp } from './stage.js';

const W = 480, H = 280;
const P = (v) => ({ x: 20 + v.x * 4.4, y: 6 + v.y * 2.7 });
const angDiff = (a, b) => { const d = (((a - b) % 360) + 540) % 360 - 180; return Math.abs(d); };

export default {
  id: 'solar',
  mount(container, puzzle, api) {
    const sun = P(puzzle.sun);
    const panels = puzzle.panels.map((p) => P(p));
    const ang = puzzle.start.slice();
    const targ = puzzle.panels.map((p) => (Math.atan2(puzzle.sun.y - p.y, puzzle.sun.x - p.x) * 180) / Math.PI);
    const tol = puzzle.tolerance;
    let drag = -1, sent = false, servoAt = 0;
    const ok = (i) => angDiff(ang[i], targ[i]) <= tol - 0.6;
    const stage = makeStage(container, {
      w: W, h: H, label: '태양판 각도 맞추기', hint: '판을 누른 채 해 쪽으로 끌어 판 앞면을 해에 맞추세요',
      down(p) {
        if (sent) return;
        let best = -1, bd = 46;
        panels.forEach((q, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = i; } });
        drag = best;
      },
      move(p, e, dragging) {
        if (!dragging || drag < 0) return;
        const q = panels[drag], pz = puzzle.panels[drag];
        // 가상 좌표 → 퍼즐 좌표(0~100)로 되돌려 서버와 같은 공간에서 각도를 잰다
        const vx = (p.x - 20) / 4.4 - pz.x, vy = (p.y - 6) / 2.7 - pz.y;
        if (Math.hypot(p.x - q.x, p.y - q.y) < 8) return;
        const a = Math.round((Math.atan2(vy, vx) * 180) / Math.PI);
        if (a !== ang[drag] && performance.now() > servoAt) { sfx('servo'); servoAt = performance.now() + 70; }
        ang[drag] = a;
      },
      up() {
        if (drag >= 0 && ok(drag)) sfx('switchOn');
        drag = -1;
        if (!sent && ang.every((_, i) => ok(i))) { sent = true; stage.done(); api.submit({ angles: ang.slice() }); }
      },
      draw(ctx, t) {
        const c = C();
        // 하늘 → 모래
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, c.mgSky); g.addColorStop(0.62, mix(c.mgSky, c.mgSandLight, 0.6)); g.addColorStop(0.63, c.mgSand); g.addColorStop(1, c.mgSandDark);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // 먼 모래 언덕
        ctx.fillStyle = alpha(c.mgSandDark, 0.5);
        ctx.beginPath(); ctx.moveTo(0, 176); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 170 - Math.sin(x / 70) * 10); ctx.lineTo(W, 180); ctx.lineTo(0, 180); ctx.fill();
        // 해
        ctx.fillStyle = alpha(c.mgSun, 0.25); ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.mgSun; ctx.beginPath(); ctx.arc(sun.x, sun.y, 18, 0, Math.PI * 2); ctx.fill();
        let lit = 0;
        panels.forEach((q, i) => {
          const good = ok(i);
          if (good) lit++;
          const tgtA = Math.atan2(sun.y - q.y, sun.x - q.x);
          // 햇빛 줄기(맞으면 진하게)
          ctx.strokeStyle = alpha(c.mgSun, good ? 0.55 : 0.16); ctx.lineWidth = good ? 3 : 1.5; ctx.setLineDash(good ? [] : [5, 6]);
          ctx.beginPath(); ctx.moveTo(sun.x + Math.cos(tgtA + Math.PI) * 20, sun.y + Math.sin(tgtA + Math.PI) * 20); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
          // 받침대
          ctx.fillStyle = c.mgMetalDark; ctx.fillRect(q.x - 3, q.y, 6, 34);
          ctx.fillStyle = c.mgMetal; ctx.fillRect(q.x - 14, q.y + 32, 28, 6);
          // 판: 각도 방향이 앞면(법선) — 화면 비율에 맞춰 법선을 그린다
          const a = (ang[i] * Math.PI) / 180;
          const nx = Math.cos(a) * 4.4, ny = Math.sin(a) * 2.7, nl = Math.hypot(nx, ny);
          const ux = -ny / nl, uy = nx / nl, fx = nx / nl, fy = ny / nl;
          ctx.save(); ctx.translate(q.x, q.y);
          ctx.beginPath(); ctx.moveTo(ux * 30, uy * 30); ctx.lineTo(-ux * 30, -uy * 30); ctx.lineTo(-ux * 30 - fx * 6, -uy * 30 - fy * 6); ctx.lineTo(ux * 30 - fx * 6, uy * 30 - fy * 6); ctx.closePath();
          ctx.fillStyle = c.mgMetalDark; ctx.fill();
          ctx.beginPath(); ctx.moveTo(ux * 30, uy * 30); ctx.lineTo(-ux * 30, -uy * 30); ctx.lineWidth = 6; ctx.strokeStyle = good ? mix(c.mgPanel, c.mgSun, 0.25) : c.mgPanel; ctx.stroke();
          ctx.lineWidth = 1; ctx.strokeStyle = c.mgPanelLine;
          for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(ux * k * 12 - fx * 3, uy * k * 12 - fy * 3); ctx.lineTo(ux * k * 12 + fx * 3, uy * k * 12 + fy * 3); ctx.stroke(); }
          ctx.restore();
          rr(ctx, q.x - 5, q.y + 42, 10, 6, 2); ctx.fillStyle = good ? c.ok : c.bg2; ctx.fill();
          if (drag === i) { ctx.strokeStyle = c.accentLine; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(q.x, q.y, 38, 0, Math.PI * 2); ctx.stroke(); }
        });
        // 축전지
        const bw = 120;
        rr(ctx, 14, 12, bw, 14, 4); ctx.fillStyle = c.bg0; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.stroke();
        ctx.fillStyle = c.ok; ctx.fillRect(16, 14, clamp(lit / panels.length, 0, 1) * (bw - 4), 10);
        void t;
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); } };
  },
};
