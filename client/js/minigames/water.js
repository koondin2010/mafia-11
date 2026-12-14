// water — 화분 물 주기(외계 온실). 화분을 누르고 있는 동안 물뿌리개가 기울어 물이 찬다. 옆 수분계의 초록 띠 안에 맞추면 새싹이 고개를 든다.
// 너무 많이 줬으면 수분계 아래 배수 꼭지를 누르고 있어 뺀다. 전부 띠 안이고 손을 떼고 있으면 { levels }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, mix, alpha, label, clamp } from './stage.js';

const W = 480, H = 280;
const POUR = 26, DRAIN = 22; // 초당 %

export default {
  id: 'water',
  mount(container, puzzle, api) {
    const n = puzzle.pots, tol = puzzle.tolerance;
    const lv = Array(n).fill(0);
    const gap = W / n;
    const pots = Array.from({ length: n }, (_, i) => ({ cx: gap * (i + 0.5) - 14, gx: gap * (i + 0.5) + 44 }));
    let hold = null, sent = false, last = 0, soundAt = 0;
    const ok = (i) => Math.abs(lv[i] - puzzle.targets[i]) <= tol - 0.6;
    const hit = (p) => {
      for (let i = 0; i < n; i++) {
        const { cx, gx } = pots[i];
        if (Math.abs(p.x - gx) < 16 && p.y > 236 && p.y < 270) return { i, kind: 'drain' };
        if (Math.abs(p.x - cx) < 46 && p.y > 40 && p.y < 250) return { i, kind: 'pour' };
      }
      return null;
    };
    const tryDone = () => {
      if (sent || hold || !lv.every((_, i) => ok(i))) return;
      sent = true; stage.done(); sfx('wireOk');
      api.submit({ levels: lv.map((v) => Math.round(v * 10) / 10) });
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '화분 물 주기', hint: '화분을 누르고 있으면 물이 차요. 넘치면 아래 꼭지로 빼세요',
      down(p) { if (!sent) hold = hit(p); },
      up() { hold = null; tryDone(); },
      draw(ctx, t) {
        const c = C();
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
        if (hold && !sent) {
          const i = hold.i;
          lv[i] = clamp(lv[i] + (hold.kind === 'pour' ? POUR : -DRAIN) * dt, 0, 100);
          if (t > soundAt) { sfx(hold.kind === 'pour' ? 'pour' : 'drip'); soundAt = t + 130; }
        }
        // 선반
        ctx.fillStyle = c.mgWoodDark; ctx.fillRect(0, 226, W, 10);
        ctx.fillStyle = c.mgWood; ctx.fillRect(0, 222, W, 5);
        for (let i = 0; i < n; i++) drawPot(ctx, c, pots[i], lv[i], puzzle.targets[i], tol, ok(i), hold?.i === i ? hold.kind : null, t);
      },
    });
    function drawPot(ctx, c, { cx, gx }, v, target, tl, good, act, t) {
      const wet = v / 100;
      // 새싹: 수분이 띠에 가까울수록 곧게
      const droop = good ? 0 : clamp(Math.abs(v - target) / 40, 0.15, 1);
      const sway = Math.sin(t / 700 + cx) * 2;
      ctx.strokeStyle = c.mgStem; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const topX = cx + sway + droop * 14, topY = 128 + droop * 22;
      ctx.beginPath(); ctx.moveTo(cx, 182); ctx.quadraticCurveTo(cx - 4, 165, topX, topY); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(topX, topY + 6); ctx.rotate(s * (0.7 + droop * 1.1));
        ctx.beginPath(); ctx.ellipse(s * 15, 0, 17, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = good ? c.mgLeaf : mix(c.mgLeaf, c.mgLeafDry, droop * 0.8); ctx.fill();
        ctx.strokeStyle = c.mgLeafDark; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
      }
      // 화분(앞면 + 테두리)
      ctx.beginPath(); ctx.moveTo(cx - 34, 182); ctx.lineTo(cx + 34, 182); ctx.lineTo(cx + 26, 222); ctx.lineTo(cx - 26, 222); ctx.closePath();
      ctx.fillStyle = c.mgPot; ctx.fill();
      ctx.fillStyle = c.mgPotDark; ctx.fillRect(cx - 26, 214, 52, 8);
      rr(ctx, cx - 38, 176, 76, 9, 3); ctx.fillStyle = c.mgPot; ctx.fill(); ctx.strokeStyle = c.mgPotDark; ctx.stroke();
      ctx.fillStyle = mix(c.mgSoil, c.mgSoilDark, wet); ctx.fillRect(cx - 33, 178, 66, 5);
      if (v > target + tl) { ctx.fillStyle = alpha(c.mgWater, 0.55); ctx.beginPath(); ctx.ellipse(cx + 30, 224, 18, 3, 0, 0, Math.PI * 2); ctx.fill(); }
      // 물뿌리개(누르는 동안 기울어 물줄기)
      const tilt = act === 'pour' ? -0.55 : 0;
      ctx.save(); ctx.translate(cx + 14, 64); ctx.rotate(tilt);
      rr(ctx, -14, -12, 30, 24, 5); ctx.fillStyle = c.mgMetal; ctx.fill(); ctx.strokeStyle = c.mgMetalDark; ctx.stroke();
      ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(-34, -10); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(2, -14, 9, Math.PI, 0); ctx.stroke();
      ctx.restore();
      if (act === 'pour') {
        ctx.strokeStyle = alpha(c.mgWater, 0.8); ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) {
          const ox = cx - 20 + k * 3, ph = ((t / 90 + k * 7) % 10) / 10;
          ctx.beginPath(); ctx.moveTo(ox, 76 + ph * 6); ctx.lineTo(ox - 2, 174); ctx.stroke();
        }
      }
      // 수분계(유리관 + 목표 띠 + 배수 꼭지)
      const gy0 = 70, gy1 = 220, gh = gy1 - gy0;
      rr(ctx, gx - 9, gy0, 18, gh, 6); ctx.fillStyle = c.bg0; ctx.fill();
      ctx.fillStyle = alpha(c.ok, 0.25); ctx.fillRect(gx - 8, gy1 - gh * (target + tl) / 100, 16, gh * (tl * 2) / 100);
      ctx.strokeStyle = c.okLine; ctx.lineWidth = 1; ctx.strokeRect(gx - 8.5, gy1 - gh * (target + tl) / 100, 17, gh * (tl * 2) / 100);
      const fh = gh * wet;
      ctx.fillStyle = mix(c.mgWater, c.mgWaterDeep, 0.3); ctx.fillRect(gx - 6, gy1 - fh, 12, fh);
      ctx.fillStyle = alpha(c.text1, 0.25); ctx.fillRect(gx - 5, gy0 + 4, 2, gh - 8);
      rr(ctx, gx - 9, gy0, 18, gh, 6); ctx.strokeStyle = good ? c.okLine : c.lineStrong; ctx.stroke();
      rr(ctx, gx - 12, 240, 24, 22, 4); ctx.fillStyle = act === 'drain' ? c.accentLine : c.bg2; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.stroke();
      ctx.fillStyle = c.mgMetal; ctx.fillRect(gx - 2, 230, 4, 10);
      label(ctx, '빼기', gx, 251, { size: 10, color: c.text2 });
    }
    return { unmount() { stage.stop(); }, wrong() { sent = false; stage.undone(); stage.shake(); } };
  },
};
