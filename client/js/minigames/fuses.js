// fuses — 퓨즈함 복구(사막 기지 발전실 · 추락선 · 기지 정전 위기). 검게 탄 퓨즈 자리에 같은 숫자(암페어)의 새 퓨즈를 끼운다.
// 아래 상자에서 새 퓨즈를 누르고 → 탄 자리를 누른다(끌어다 놓아도 됨). 숫자가 다르면 튀어 나온다. 다 바꾸면 { fill: [[자리, 상자 번호]…] }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, label } from './stage.js';

const W = 480, H = 290;

export default {
  id: 'fuses',
  mount(container, puzzle, api) {
    const { amps, blown, tray } = puzzle;
    const n = amps.length;
    const slotX = (i) => 40 + (i * (W - 80)) / Math.max(1, n - 1);
    const SLOT_Y = 92;
    const trayX = (j) => W / 2 - ((tray.length - 1) * 70) / 2 + j * 70;
    const TRAY_Y = 236;
    const filled = new Map(); // slot → tray idx
    const used = new Set();
    let sel = -1, drag = null, sent = false, spark = null;
    const slotAt = (p) => { for (let i = 0; i < n; i++) if (Math.abs(p.x - slotX(i)) < 24 && Math.abs(p.y - SLOT_Y) < 52) return i; return -1; };
    const trayAt = (p) => { for (let j = 0; j < tray.length; j++) if (!used.has(j) && Math.abs(p.x - trayX(j)) < 30 && Math.abs(p.y - TRAY_Y) < 34) return j; return -1; };
    const insert = (slot, j) => {
      if (slot < 0 || j < 0 || !blown.includes(slot) || filled.has(slot)) return false;
      if (tray[j] !== amps[slot]) { sfx('wireBad'); spark = { x: slotX(slot), at: performance.now() }; stage.shake(); sel = -1; return false; }
      filled.set(slot, j); used.add(j); sel = -1; sfx('fuseIn');
      if (filled.size === blown.length) { sent = true; stage.done(); sfx('switchOn'); api.submit({ fill: [...filled].map(([s, t]) => [s, t]) }); }
      return true;
    };
    const stage = makeStage(container, {
      w: W, h: H, label: '퓨즈함 복구', hint: '새 퓨즈를 골라 같은 숫자의 탄 자리에 끼우세요',
      down(p) {
        if (sent) return;
        const j = trayAt(p);
        if (j >= 0) { sel = j; drag = { x: p.x, y: p.y }; sfx('wireGrab'); return; }
        const s = slotAt(p);
        if (s >= 0 && sel >= 0) insert(s, sel);
      },
      move(p, e, dragging) { if (dragging && drag) { drag.x = p.x; drag.y = p.y; } },
      up(p) {
        if (!drag) return;
        const moved = Math.abs(p.y - TRAY_Y) > 40;
        drag = null;
        if (moved) insert(slotAt(p), sel);
      },
      draw(ctx, t) {
        const c = C();
        // 퓨즈함
        rr(ctx, 10, 18, W - 20, 150, 6); ctx.fillStyle = c.mgMetalDark; ctx.fill(); ctx.strokeStyle = c.lineStrong; ctx.lineWidth = 1; ctx.stroke();
        rr(ctx, 18, 26, W - 36, 134, 4); ctx.fillStyle = c.bg0; ctx.fill();
        for (const [x, y] of [[18, 26], [W - 18, 26], [18, 160], [W - 18, 160]]) { ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
        for (let i = 0; i < n; i++) {
          const x = slotX(i);
          // 소켓 집게
          ctx.fillStyle = c.wireCopper; ctx.fillRect(x - 9, SLOT_Y - 42, 18, 8); ctx.fillRect(x - 9, SLOT_Y + 34, 18, 8);
          const isBlown = blown.includes(i) && !filled.has(i);
          fuse(ctx, c, x, SLOT_Y, amps[i], isBlown ? 'blown' : 'ok', sel >= 0 && isBlown);
          rr(ctx, x - 6, SLOT_Y + 46, 12, 6, 2); ctx.fillStyle = isBlown ? c.mafia : c.ok; ctx.fill(); // 표시등
        }
        if (spark && performance.now() - spark.at < 260) {
          const k = (performance.now() - spark.at) / 260;
          ctx.strokeStyle = alpha(c.mgSun, 1 - k); ctx.lineWidth = 2;
          for (let a = 0; a < 6; a++) { const r0 = 10 + k * 10, r1 = 18 + k * 22, an = a * 1.05 + 0.3; ctx.beginPath(); ctx.moveTo(spark.x + Math.cos(an) * r0, SLOT_Y + Math.sin(an) * r0); ctx.lineTo(spark.x + Math.cos(an) * r1, SLOT_Y + Math.sin(an) * r1); ctx.stroke(); }
        }
        // 새 퓨즈 상자
        rr(ctx, 30, 196, W - 60, 80, 6); ctx.fillStyle = c.mgWoodDark; ctx.fill();
        label(ctx, '새 퓨즈', 64, 208, { size: 10, color: c.text3 });
        for (let j = 0; j < tray.length; j++) {
          if (used.has(j)) continue;
          let x = trayX(j), y = TRAY_Y;
          if (drag && sel === j) { x = drag.x; y = drag.y; }
          fuse(ctx, c, x, y, tray[j], 'new', sel === j);
        }
        void t;
      },
    });
    function fuse(ctx, c, x, y, a, state, hi) {
      ctx.fillStyle = c.mgMetal; rr(ctx, x - 10, y - 34, 20, 10, 2); ctx.fill(); rr(ctx, x - 10, y + 24, 20, 10, 2); ctx.fill();
      rr(ctx, x - 9, y - 26, 18, 52, 3);
      ctx.fillStyle = state === 'blown' ? c.mgFuseBlown : alpha(c.mgFuse, 0.85); ctx.fill();
      ctx.strokeStyle = hi ? c.accent : c.mgMetalDark; ctx.lineWidth = hi ? 2 : 1; ctx.stroke();
      // 안쪽 실선(끊어짐/멀쩡)
      ctx.strokeStyle = state === 'blown' ? alpha(c.mgSand, 0.5) : c.wireCopper; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y - 24);
      if (state === 'blown') { ctx.lineTo(x + 3, y - 6); ctx.moveTo(x - 2, y + 6); ctx.lineTo(x, y + 24); } else { ctx.bezierCurveTo(x + 5, y - 8, x - 5, y + 8, x, y + 24); }
      ctx.stroke();
      label(ctx, String(a), x, y + 1, { size: 12, weight: 700, color: state === 'blown' ? c.text2 : c.bg0 });
    }
    return {
      unmount() { stage.stop(); },
      wrong() { sent = false; filled.clear(); used.clear(); sel = -1; stage.undone(); },
    };
  },
};
