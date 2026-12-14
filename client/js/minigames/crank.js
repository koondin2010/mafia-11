// crank — 수동 크랭크(사막 기지 숙소 환기구 · 우물 · 펌프 · 모래폭풍 셔터). 손잡이를 잡고 원을 그리며 돌린다.
// 무거워서 너무 빨리 돌리면 헛돈다(최대 속도 제한). 정해진 바퀴 수를 채우면 { turns }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, label, clamp } from './stage.js';
import { MISSION } from '/shared/constants.js';

const W = 460, H = 280;
const CX = 150, CY = 146, R = 84;
const MAX_RAD_PER_MS = (Math.PI * 2) / (MISSION.MIN_MS.crankPer * 1.08); // 한 바퀴 최소 시간보다 살짝 느리게

export default {
  id: 'crank',
  mount(container, puzzle, api) {
    const need = puzzle.turns;
    let ang = -Math.PI / 2, total = 0, grab = null, sent = false, lastT = 0, clickAt = 0, slip = 0;
    const stage = makeStage(container, {
      w: W, h: H, label: '크랭크 돌리기', hint: '손잡이를 잡고 원을 그리며 천천히 돌리세요',
      down(p) {
        if (sent) return;
        if (Math.hypot(p.x - CX, p.y - CY) < R + 30) { grab = Math.atan2(p.y - CY, p.x - CX); lastT = performance.now(); sfx('wireGrab'); }
      },
      move(p, e, dragging) {
        if (!dragging || grab === null || sent) return;
        const a = Math.atan2(p.y - CY, p.x - CX);
        let d = a - grab;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        const now = performance.now();
        const lim = MAX_RAD_PER_MS * Math.max(1, now - lastT);
        if (Math.abs(d) > lim) { slip = now; d = Math.sign(d) * lim; }
        grab = a; lastT = now;
        ang += d;
        total = clamp(total + d / (Math.PI * 2), 0, need);
        if (now > clickAt && Math.abs(d) > 0.01) { sfx('crank'); clickAt = now + 110; }
        if (total >= need) { sent = true; stage.done(); sfx('switchOn'); api.submit({ turns: need }); }
      },
      up() { grab = null; },
      draw(ctx, t) {
        const c = C();
        // 벽 판
        rr(ctx, 30, 24, 240, 244, 6); ctx.fillStyle = c.mgMetalDark; ctx.fill();
        for (let k = 0; k < 4; k++) { ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(42 + (k % 2) * 216, 36 + Math.floor(k / 2) * 220, 3, 0, Math.PI * 2); ctx.fill(); }
        // 톱니바퀴
        ctx.save(); ctx.translate(CX, CY); ctx.rotate(ang);
        ctx.fillStyle = c.mgMetal;
        ctx.beginPath();
        const teeth = 18;
        for (let k = 0; k < teeth * 2; k++) { const a = (k / (teeth * 2)) * Math.PI * 2; const r = k % 2 ? R : R + 9; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = c.mgMetalDark; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, 13, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = c.bg2; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
        // 팔 + 손잡이
        ctx.strokeStyle = c.mgRockDark; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R + 10, 0); ctx.stroke();
        ctx.fillStyle = grab !== null ? c.accent : c.mgWood; ctx.beginPath(); ctx.arc(R + 12, 0, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.mgWoodDark; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
        if (performance.now() - slip < 200) label(ctx, '천천히', CX, CY + R + 26, { size: 12, color: c.warn });
        // 오른쪽: 감기는 줄 + 올라가는 추(진행도)
        const k = total / need;
        ctx.fillStyle = c.mgMetalDark; ctx.fillRect(330, 20, 70, 12);
        ctx.fillStyle = c.mgWood; ctx.beginPath(); ctx.arc(365, 40, 14, 0, Math.PI * 2); ctx.fill();
        const ly = 230 - k * 150;
        ctx.strokeStyle = c.mgSandDark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(365, 40); ctx.lineTo(365, ly - 20); ctx.stroke();
        rr(ctx, 340, ly - 20, 50, 40, 4); ctx.fillStyle = sent ? c.okFill : c.mgRock; ctx.fill(); ctx.strokeStyle = sent ? c.okLine : c.mgRockDark; ctx.lineWidth = 1; ctx.stroke();
        ctx.strokeStyle = alpha(c.text3, 0.6); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(330, 80); ctx.lineTo(400, 80); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, `${Math.floor(total + 1e-6)} / ${need}`, 365, 262, { size: 14, color: c.text2 });
        void t;
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; total = 0; stage.undone(); } };
  },
};
