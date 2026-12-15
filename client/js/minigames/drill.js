// drill — 시추 코어(협곡 기지 시추 현장 · 수정 동굴). 누르고 있으면 드릴이 지층을 뚫고 내려가고, 빛나는 목표 지층 안에서 떼면 시료 하나.
// 목표를 지나쳐 버리면 드릴이 걸려 처음부터. 시료를 다 뜨면 { depths }.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, reduced } from './stage.js';

const W = 460, H = 300;
const TOP = 58, BOT = 284; // 깊이 0 ~ 100이 이 사이
const BX = 170; // 드릴 줄기 x
const SPEED = 26; // 깊이 단위/초
const yOf = (d) => TOP + (d / 100) * (BOT - TOP);

export default {
  id: 'drill',
  mount(container, puzzle, api) {
    const T = puzzle.targets;
    const depths = [];
    let depth = 0, holding = false, last = 0, sent = false, jamAt = -1e9, coreAt = -1e9, grindAt = 0, retract = 0;
    const cur = () => T[depths.length];
    const press = () => { if (sent || !cur() || retract > 0) return; holding = true; last = performance.now(); };
    const release = () => {
      if (!holding) return;
      holding = false;
      const t = cur();
      if (t && depth >= t.lo && depth <= t.hi) {
        depths.push(+depth.toFixed(2));
        coreAt = performance.now();
        sfx('drillCore');
        if (depths.length === T.length) { sent = true; stage.done(); setTimeout(() => api.submit({ depths: depths.slice() }), 350); }
        else retract = depth;
      }
    };
    const keydown = (e) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); } };
    const keyup = (e) => { if (e.code === 'Space') release(); };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    const stage = makeStage(container, {
      w: W, h: H, label: '시추 코어', hint: '누르고 있으면 내려가요 · 빛나는 지층 안에서 떼세요 (Space)',
      down() { press(); },
      up() { release(); },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (retract > 0) { retract = Math.max(0, retract - dt * 120); depth = retract; }
        if (holding && cur()) {
          depth += SPEED * dt;
          if (now > grindAt) { sfx('drillGrind'); grindAt = now + 160; }
          if (depth > cur().hi) { holding = false; jamAt = now; sfx('drillJam'); stage.shake(); retract = depth; }
        }
        // 하늘 + 지층 단면
        ctx.fillStyle = c.mgNight; ctx.fillRect(0, 0, W, TOP);
        const bands = [c.mgStrata1, c.mgStrata2, c.mgStrata3, c.mgStrata4];
        for (let i = 0; i < 10; i++) {
          const y0 = yOf(i * 10), y1 = yOf(i * 10 + 10);
          ctx.fillStyle = bands[(i * 3 + 1) % 4]; ctx.fillRect(20, y0, 300, y1 - y0 + 1);
          ctx.fillStyle = alpha(c.bg0, 0.18);
          for (let k = 0; k < 6; k++) { const x = 30 + ((i * 53 + k * 47) % 280); ctx.fillRect(x, y0 + 3 + ((k * 7) % Math.max(1, y1 - y0 - 6)), 6 + (k % 3) * 3, 2); }
        }
        // 목표 지층(지금 뜰 것) — 수정 결정이 박힌 띠
        const t = cur();
        if (t) {
          const y0 = yOf(t.lo), y1 = yOf(t.hi);
          const pulse = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420);
          ctx.fillStyle = mix(c.mgCrystalDark, c.mgCrystal, 0.35 + 0.25 * pulse); ctx.fillRect(20, y0, 300, y1 - y0);
          ctx.strokeStyle = c.mgCrystalHi; ctx.lineWidth = 1; ctx.strokeRect(20.5, y0 + 0.5, 299, y1 - y0 - 1);
          for (let k = 0; k < 8; k++) {
            const x = 34 + k * 36, h = (y1 - y0) * 0.7;
            ctx.fillStyle = k % 2 ? c.mgCrystalHi : c.mgCrystal;
            ctx.beginPath(); ctx.moveTo(x, y1 - 2); ctx.lineTo(x + 4, y1 - 2 - h); ctx.lineTo(x + 8, y1 - 2); ctx.closePath(); ctx.fill();
          }
        }
        // 이미 뜬 자리
        depths.forEach((d) => { ctx.fillStyle = alpha(c.bg0, 0.5); ctx.fillRect(BX - 5, yOf(d) - 3, 10, 6); });
        // 시추탑 + 줄기 + 비트
        ctx.fillStyle = c.mgMetalDark; ctx.fillRect(BX - 40, 18, 80, 10);
        ctx.strokeStyle = c.mgMetal; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(BX - 34, 28); ctx.lineTo(BX - 14, TOP); ctx.moveTo(BX + 34, 28); ctx.lineTo(BX + 14, TOP); ctx.stroke();
        const by = yOf(depth);
        ctx.fillStyle = c.mgMetal; ctx.fillRect(BX - 3, 28, 6, by - 28);
        const spin = holding && !reduced() ? (now / 40) % 2 : 0;
        ctx.fillStyle = c.mgBit;
        ctx.beginPath(); ctx.moveTo(BX - 8, by - 10); ctx.lineTo(BX + 8, by - 10); ctx.lineTo(BX, by + 6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(BX - 6 + spin * 4, by - 9); ctx.lineTo(BX + 2 + spin * 2, by + 2); ctx.stroke();
        if (holding) { ctx.fillStyle = alpha(c.mgCrystalHi, 0.5); for (let k = 0; k < 4; k++) ctx.fillRect(BX - 12 + Math.random() * 24, by - 4 + Math.random() * 8, 2, 2); }
        if (now - jamAt < 700) label(ctx, '너무 깊어요', BX, by - 24, { size: 12, color: c.warn });
        // 깊이 눈금
        ctx.fillStyle = c.text3;
        for (let d = 0; d <= 100; d += 20) { ctx.fillRect(322, yOf(d), 6, 1); label(ctx, String(d), 340, yOf(d), { size: 10, color: c.text3 }); }
        // 오른쪽: 시료 통
        label(ctx, '시료', 404, 40, { size: 12, color: c.text2 });
        T.forEach((_, i) => {
          const x = 384, y = 56 + i * 74;
          rr(ctx, x, y, 40, 64, 6); ctx.fillStyle = alpha(c.mgGlass, 0.12); ctx.fill(); ctx.strokeStyle = c.mgMetal; ctx.lineWidth = 1; ctx.stroke();
          if (i < depths.length) {
            const fresh = i === depths.length - 1 ? Math.min(1, (now - coreAt) / 300) : 1;
            for (let k = 0; k < 4; k++) { ctx.fillStyle = k === 2 ? c.mgCrystal : bands[(k + i) % 4]; ctx.fillRect(x + 6, y + 60 - (k + 1) * 13 * fresh, 28, 13 * fresh); }
          }
        });
      },
    });
    return {
      unmount() { stage.stop(); window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); },
      wrong() { sent = false; depths.length = 0; depth = 0; stage.undone(); },
    };
  },
};
