// tank — 산소통 끼우기(사막 기지 산소 장비실 에어록 전용 · 오리지널).
// 왼쪽 = 여압복 등짐의 둥근 소켓(안쪽에 돌기 하나), 오른쪽 = 산소통 끝(홈 하나).
//   ① 산소통을 탭하거나 ◀ ▶ (키보드 ←/→)로 60°씩 돌려 홈을 돌기와 같은 방향에 맞춘다
//   ② 산소통을 끌어 소켓에 놓는다 — 어긋나면 덜컥 걸려 튕겨 나온다
//   ③ 끼워지면 밸브를 눌러 연다 → 압력 게이지가 다 차면 { angle } 제출(서버가 돌기 각도와 비교)
import { sfx } from '../sound.js';
import { makeStage, C, rr, alpha, label, reduced } from './stage.js';

const W = 460, H = 280;
const SOCK = { x: 128, y: 138, r: 50 };
const REST = { x: 344, y: 132 };
const TANK_R = 42;
const ARROWS = [{ x: 300, y: 236, d: -1 }, { x: 388, y: 236, d: 1 }];
const VALVE = { x: 128, y: 54, r: 22 };
const FILL_MS = 1100;
const TAU = Math.PI * 2;

export default {
  id: 'tank',
  mount(container, puzzle, api) {
    const n = puzzle.notches ?? 6;
    const step = TAU / n;
    const notchA = puzzle.notch * step - Math.PI / 2; // 돌기 방향
    let cur = puzzle.start; // 홈 번호
    let targetA = cur * step, shown = targetA; // 화면 각도(부드럽게 따라감, 감기는 방향 그대로)
    let pos = { ...REST }, grab = null, moved = false;
    let seated = false, jamAt = 0, valveAt = 0, sent = false;
    const rotate = (d) => { if (seated) return; cur = (cur + d + n) % n; targetA += d * step; sfx('tankTurn'); };
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { rotate(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { rotate(1); e.preventDefault(); }
      else if ((e.key === ' ' || e.key === 'Enter') && seated && !valveAt) { openValve(); e.preventDefault(); }
    };
    const openValve = () => { valveAt = performance.now(); sfx('valve'); };
    window.addEventListener('keydown', onKey);
    const stage = makeStage(container, {
      w: W, h: H, label: '산소통 끼우기', hint: '산소통을 눌러 돌려 홈을 소켓 돌기에 맞추고, 끌어서 끼운 뒤 밸브를 여세요',
      down(p) {
        if (sent) return;
        if (seated) { if (!valveAt && Math.hypot(p.x - VALVE.x, p.y - VALVE.y) < VALVE.r + 14) openValve(); return; }
        for (const a of ARROWS) if (Math.hypot(p.x - a.x, p.y - a.y) < 26) { rotate(a.d); return; }
        if (Math.hypot(p.x - pos.x, p.y - pos.y) < TANK_R + 10) { grab = { dx: p.x - pos.x, dy: p.y - pos.y, sx: p.x, sy: p.y }; moved = false; }
      },
      move(p, _e, dragging) {
        if (!dragging || !grab) return;
        if (Math.hypot(p.x - grab.sx, p.y - grab.sy) > 8) moved = true;
        if (moved) pos = { x: p.x - grab.dx, y: p.y - grab.dy };
      },
      up() {
        if (!grab) return;
        const wasMoved = moved;
        grab = null;
        if (!wasMoved) { rotate(1); return; }
        if (Math.hypot(pos.x - SOCK.x, pos.y - SOCK.y) < 46) {
          if (cur === puzzle.notch) { seated = true; pos = { x: SOCK.x, y: SOCK.y }; sfx('tankSeat'); return; }
          jamAt = performance.now(); sfx('tankJam'); stage.shake();
        }
        pos = { ...REST };
      },
      draw(ctx, t) {
        const c = C();
        const now = performance.now();
        shown += (targetA - shown) * (reduced() ? 1 : 0.25);
        // 등짐(여압복 뒷판)
        rr(ctx, SOCK.x - 92, 24, 184, 236, 6); ctx.fillStyle = c.mgMetalDark; ctx.fill();
        rr(ctx, SOCK.x - 84, 32, 168, 220, 6); ctx.fillStyle = c.bg2; ctx.fill();
        for (const [x, y] of [[-76, 40], [76, 40], [-76, 244], [76, 244]]) { ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(SOCK.x + x, y, 3, 0, TAU); ctx.fill(); }
        ctx.fillStyle = c.mapHazard; for (let i = 0; i < 6; i++) ctx.fillRect(SOCK.x - 80 + i * 28, 228, 14, 6);
        // 소켓 + 돌기
        ctx.fillStyle = c.void; ctx.beginPath(); ctx.arc(SOCK.x, SOCK.y, SOCK.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = c.mgMetal; ctx.lineWidth = 6; ctx.stroke();
        ctx.strokeStyle = alpha(c.text3, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(SOCK.x, SOCK.y, SOCK.r - 10, 0, TAU); ctx.stroke();
        ctx.save(); ctx.translate(SOCK.x, SOCK.y); ctx.rotate(notchA);
        ctx.fillStyle = c.accent; rr(ctx, SOCK.r - 16, -6, 16, 12, 2); ctx.fill();
        ctx.restore();
        // 밸브 + 압력 게이지
        const vk = valveAt ? Math.min(1, (now - valveAt) / FILL_MS) : 0;
        ctx.save(); ctx.translate(VALVE.x, VALVE.y); ctx.rotate(vk * Math.PI * 1.5);
        ctx.strokeStyle = seated ? (vk ? c.ok : c.accent) : c.mgMetal; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, VALVE.r - 4, 0, TAU); ctx.stroke();
        for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (VALVE.r - 4), Math.sin(a) * (VALVE.r - 4)); ctx.stroke(); }
        ctx.restore();
        if (seated && !valveAt && Math.floor(now / 500) % 2 === 0) label(ctx, '밸브', VALVE.x + 46, VALVE.y, { size: 12, color: c.accent });
        rr(ctx, SOCK.x + 60, 70, 12, 130, 3); ctx.fillStyle = c.void; ctx.fill();
        const gh = 126 * vk;
        rr(ctx, SOCK.x + 62, 198 - gh, 8, gh, 2); ctx.fillStyle = vk >= 1 ? c.ok : c.mgWater; ctx.fill();
        if (vk >= 1 && !sent) { sent = true; stage.done(); api.submit({ angle: cur }); }
        // 산소통 끝(홈) — 걸리면 잠깐 떨림
        const jam = now - jamAt < 260 && !reduced() ? Math.sin((now - jamAt) / 18) * 5 : 0;
        const tx = pos.x + jam, ty = pos.y;
        if (!seated) { // 옆에서 본 몸통(끝 원판 뒤로 길게)
          rr(ctx, tx, ty - TANK_R * 0.86, 100, TANK_R * 1.72, 8); ctx.fillStyle = c.mgMetal; ctx.fill();
          ctx.fillStyle = c.mapHazard; ctx.fillRect(tx + 40, ty - TANK_R * 0.86, 10, TANK_R * 1.72);
        }
        ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(tx, ty, TANK_R, 0, TAU); ctx.fill();
        ctx.strokeStyle = c.mgMetalDark; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = c.bg2; ctx.beginPath(); ctx.arc(tx, ty, TANK_R * 0.45, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(shown - Math.PI / 2);
        ctx.fillStyle = c.void; rr(ctx, TANK_R - 18, -7, 20, 14, 2); ctx.fill(); // 홈
        ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(TANK_R * 0.5, 0); ctx.lineTo(TANK_R - 20, 0); ctx.stroke();
        ctx.restore();
        // 돌리기 버튼
        if (!seated) for (const a of ARROWS) {
          rr(ctx, a.x - 22, a.y - 18, 44, 36, 6); ctx.fillStyle = c.bg2; ctx.fill(); ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = c.text2; ctx.beginPath(); ctx.moveTo(a.x - 7 * a.d, a.y - 9); ctx.lineTo(a.x + 8 * a.d, a.y); ctx.lineTo(a.x - 7 * a.d, a.y + 9); ctx.fill();
        }
        void t;
      },
    });
    return {
      unmount() { stage.stop(); window.removeEventListener('keydown', onKey); },
      wrong() { sent = false; seated = false; valveAt = 0; pos = { ...REST }; stage.undone(); },
    };
  },
};
