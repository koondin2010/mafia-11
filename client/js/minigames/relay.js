// relay — 중계기 재부팅(협곡 기지 · 일식 정전 수리). 버튼을 누르면 그 버튼과 위아래·양옆이 함께 켜지거나 꺼진다.
// 전부 켜지면 { presses }. 서버가 같은 순서로 다시 눌러 본다.
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, mix, label, plate } from './stage.js';

const W = 440, H = 300;

function press(on, size, i) {
  const x = i % size, y = Math.floor(i / size);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
    on[ny * size + nx] ^= 1;
  }
}

export default {
  id: 'relay',
  mount(container, puzzle, api) {
    const size = puzzle.size;
    const start = puzzle.on.slice();
    let on = start.slice();
    const presses = [];
    const hitAt = new Map();
    let sent = false;
    const S = 64, G = 12;
    const gx = 40, gy = (H - (size * S + (size - 1) * G)) / 2;
    const rect = (i) => ({ x: gx + (i % size) * (S + G), y: gy + Math.floor(i / size) * (S + G), w: S, h: S });
    const reset = { x: 300, y: 214, w: 100, h: 32 };
    const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const stage = makeStage(container, {
      w: W, h: H, label: '중계기 재부팅', hint: '누르면 옆 칸도 함께 바뀌어요 · 전부 켜세요',
      down(p) {
        if (sent) return;
        if (inR(p, reset)) { on = start.slice(); presses.length = 0; sfx('switchOff'); return; }
        for (let i = 0; i < size * size; i++) {
          if (!inR(p, rect(i))) continue;
          if (presses.length >= 40) { stage.shake(); return; }
          press(on, size, i); presses.push(i); hitAt.set(i, performance.now());
          sfx('relayToggle', { i: on[i] });
          if (on.every((v) => v)) { sent = true; stage.done(); sfx('switchOn'); setTimeout(() => api.submit({ presses: presses.slice() }), 400); }
          return;
        }
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        plate(ctx, gx - 16, gy - 16, size * S + (size - 1) * G + 32, size * S + (size - 1) * G + 32, c.mgPanel, c.mgPanelLine);
        for (let i = 0; i < size * size; i++) {
          const r = rect(i);
          const d = Math.max(0, 1 - (now - (hitAt.get(i) ?? -1e9)) / 120);
          const lit = on[i];
          rr(ctx, r.x, r.y + d * 2, r.w, r.h, 6);
          ctx.fillStyle = lit ? mix(c.mgCrystalDark, c.mgCrystalHi, 0.55) : c.mgRelayOff; ctx.fill();
          ctx.strokeStyle = lit ? c.mgCrystalHi : c.mgMetal; ctx.lineWidth = 1; ctx.stroke();
          // 안쪽 전구판 + 위 광택
          rr(ctx, r.x + 14, r.y + 14 + d * 2, r.w - 28, r.h - 28, 4);
          ctx.fillStyle = lit ? c.mgCrystalHi : alpha(c.mgNight, 0.8); ctx.fill();
          ctx.fillStyle = alpha(c.text1, 0.1); ctx.fillRect(r.x + 3, r.y + 2 + d * 2, r.w - 6, 1);
        }
        // 오른쪽: 점등 수 + 안테나 그림
        const cnt = on.reduce((s, v) => s + v, 0);
        label(ctx, '중계기', 350, 50, { size: 12, color: c.text2 });
        ctx.strokeStyle = c.mgMetal; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(350, 150); ctx.lineTo(350, 80); ctx.moveTo(336, 150); ctx.lineTo(350, 100); ctx.lineTo(364, 150); ctx.stroke();
        ctx.fillStyle = sent ? c.ok : cnt === size * size ? c.ok : c.mgRelayOff;
        ctx.beginPath(); ctx.arc(350, 76, 6, 0, Math.PI * 2); ctx.fill();
        label(ctx, `${cnt} / ${size * size}`, 350, 176, { size: 16, color: cnt === size * size ? c.ok : c.text1 });
        plate(ctx, reset.x, reset.y, reset.w, reset.h, c.mgMetalDark, c.mgMetal);
        label(ctx, '처음부터', reset.x + reset.w / 2, reset.y + reset.h / 2, { size: 12, color: c.text2 });
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; on = start.slice(); presses.length = 0; stage.undone(); stage.shake(); } };
  },
};
