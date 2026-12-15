// specimen — 표본 판별(협곡 기지 생체 연구실 · 의무실 · 식당). 접시마다 외계 생물이 하나씩, 딱 하나만 다르다
// (몸 모양·눈 수·점 수·촉수 수 중 하나). 그것을 누른다. 틀리면 흔들림, 라운드를 다 맞히면 { picks }.
import { sfx } from '../sound.js';
import { makeStage, C, alpha, mix, reduced } from './stage.js';

const W = 520, H = 300;

function oddOf(items) {
  const keys = ['b', 'e', 's', 't'];
  for (let i = 0; i < items.length; i++) {
    const other = items[(i + 1) % items.length], other2 = items[(i + 2) % items.length];
    if (keys.some((k) => items[i][k] !== other[k] && items[i][k] !== other2[k] && other[k] === other2[k])) return i;
  }
  return -1;
}

function drawAlien(ctx, c, x, y, it, t, phase) {
  const bob = reduced() ? 0 : Math.sin(t / 380 + phase) * 2;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(1.3, 1.3); ctx.translate(-x, -y);
  const yy = y;
  // 촉수(아래)
  ctx.strokeStyle = c.mgAlienDark; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < it.t; k++) {
    const ox = (k - (it.t - 1) / 2) * 11;
    const sw = reduced() ? 0 : Math.sin(t / 260 + phase + k) * 3;
    ctx.beginPath(); ctx.moveTo(x + ox * 0.6, yy + 8); ctx.quadraticCurveTo(x + ox * 1.3 + sw, yy + 22, x + ox * 1.7 - sw, yy + 30); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // 몸
  ctx.fillStyle = c.mgAlien;
  ctx.beginPath();
  if (it.b === 0) ctx.arc(x, yy, 20, 0, Math.PI * 2);
  else if (it.b === 1) ctx.ellipse(x, yy - 4, 15, 24, 0, 0, Math.PI * 2);
  else { ctx.moveTo(x, yy - 24); ctx.lineTo(x + 22, yy + 12); ctx.lineTo(x - 22, yy + 12); ctx.closePath(); }
  ctx.fill();
  // 점
  ctx.fillStyle = c.mgAlienSpot;
  const spots = [[-9, 6], [9, 7], [0, 11], [-4, -2]];
  for (let k = 0; k < it.s; k++) { ctx.beginPath(); ctx.arc(x + spots[k][0], yy + spots[k][1], 2.6, 0, Math.PI * 2); ctx.fill(); }
  // 눈
  for (let k = 0; k < it.e; k++) {
    const ex = x + (k - (it.e - 1) / 2) * 10, ey = yy - 8;
    ctx.fillStyle = c.mgCrystalHi; ctx.beginPath(); ctx.arc(ex, ey, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.mgNight; ctx.beginPath(); ctx.arc(ex, ey + 0.8, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export default {
  id: 'specimen',
  mount(container, puzzle, api) {
    const rounds = puzzle.rounds;
    const picks = [];
    const phases = rounds.map((r) => r.map(() => Math.random() * 6));
    let sent = false, missAt = -1e9, missIdx = -1, slideAt = -1e9;
    const cols = 3;
    const pos = (i) => ({ x: 110 + (i % cols) * 150, y: 86 + Math.floor(i / cols) * 128 });
    const stage = makeStage(container, {
      w: W, h: H, label: '표본 판별', hint: '하나만 달라요 · 몸·눈·점·촉수를 비교하세요',
      down(p) {
        if (sent) return;
        const items = rounds[picks.length];
        const i = items.findIndex((_, k) => { const q = pos(k); return Math.abs(p.x - q.x) < 60 && Math.abs(p.y - q.y) < 52; });
        if (i < 0) return;
        if (i !== oddOf(items)) { missAt = performance.now(); missIdx = i; sfx('deny'); stage.shake(); return; }
        picks.push(i); sfx('specimenPick');
        if (picks.length === rounds.length) { sent = true; stage.done(); setTimeout(() => api.submit({ picks: picks.slice() }), 350); }
        else slideAt = performance.now();
      },
      draw(ctx, t) {
        const c = C();
        const now = performance.now();
        const r = Math.min(picks.length, rounds.length - 1);
        const items = rounds[r];
        const s = Math.min(1, (now - slideAt) / 260);
        const off = reduced() ? 0 : (1 - s) * 40;
        ctx.globalAlpha = reduced() ? 1 : s;
        items.forEach((it, i) => {
          const q = pos(i);
          // 접시
          ctx.fillStyle = alpha(c.mgGlass, 0.12); ctx.beginPath(); ctx.ellipse(q.x + off, q.y + 40, 56, 12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = alpha(c.mgGlass, 0.5); ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = mix(c.mgNight, c.mgAlienDark, 0.25); ctx.beginPath(); ctx.ellipse(q.x + off, q.y + 40, 48, 8, 0, 0, Math.PI * 2); ctx.fill();
          drawAlien(ctx, c, q.x + off, q.y, it, t, phases[r][i]);
          if (i === missIdx && now - missAt < 600) { ctx.strokeStyle = c.warn; ctx.lineWidth = 2; ctx.strokeRect(q.x - 58, q.y - 44, 116, 92); }
          if (sent && i === picks[picks.length - 1]) { ctx.strokeStyle = c.ok; ctx.lineWidth = 2; ctx.strokeRect(q.x - 58, q.y - 44, 116, 92); }
        });
        ctx.globalAlpha = 1;
        // 진행 점
        for (let k = 0; k < rounds.length; k++) {
          ctx.fillStyle = k < picks.length ? c.ok : alpha(c.text3, 0.6);
          ctx.beginPath(); ctx.arc(W / 2 + (k - (rounds.length - 1) / 2) * 18, 22, 5, 0, Math.PI * 2); ctx.fill();
        }
      },
    });
    return { unmount() { stage.stop(); }, wrong() { sent = false; picks.length = 0; slideAt = performance.now(); stage.undone(); stage.shake(); } };
  },
};
