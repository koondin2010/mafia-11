// tank — 산소통 끼우기(사막 기지 산소 장비실 에어록 전용 · 오리지널). 끝나면 자동으로 밖으로 나간다.
// 처음 하는 사람도 바로 알 수 있게 위에 단계 칩(1 돌리기 → 2 끼우기 → 3 밸브)과 지금 할 일 한 줄을 캔버스 안에 쓴다
// (폰 낮은 화면에서는 아래 안내 문단이 숨겨지므로).
//   ① ◀ ▶ (←/→, 산소통 탭)으로 60°씩 돌려 노란 홈을 점선 자리(= 소켓 돌기 방향)에 맞춘다
//   ② 맞으면 산소통을 소켓으로 끌어 넣는다(맞은 상태에서 산소통을 누르기만 해도 쏙 들어간다) — 어긋나면 덜컥 걸린다
//   ③ 밸브를 눌러 연다(Space/Enter, 끼운 산소통을 눌러도 됨) → 게이지가 다 차면 { angle } 제출(서버가 돌기 각도와 비교)
import { sfx } from '../sound.js';
import { MISSION } from '/shared/constants.js';
import { makeStage, C, rr, alpha, label, reduced } from './stage.js';

const W = 460, H = 336, OY = 58; // OY 위 = 단계 칩 + 안내 한 줄
const SOCK = { x: 128, y: 138, r: 50 };
const REST = { x: 344, y: 120 };
const TANK_R = 42;
const ARROWS = [{ x: 282, y: 236, d: -1 }, { x: 406, y: 236, d: 1 }];
const VALVE = { x: 128, y: 54, r: 22 };
const FILL_MS = 1100;
const SLIDE_MS = 320;
const MIN_TOTAL = (MISSION.MIN_MS.tank ?? 2400) + 300; // 너무 빨리 끝내 서버가 거절하지 않게 게이지를 늘린다
const TAU = Math.PI * 2;
const STEPS = ['돌려서 맞추기', '소켓에 끼우기', '밸브 열기'];

export default {
  id: 'tank',
  mount(container, puzzle, api) {
    const n = puzzle.notches ?? 6;
    const step = TAU / n;
    const notchA = puzzle.notch * step - Math.PI / 2; // 돌기 방향
    let cur = puzzle.start; // 홈 번호
    let targetA = cur * step, shown = targetA; // 화면 각도(부드럽게 따라감)
    let pos = { ...REST }, grab = null, moved = false, slide = null;
    let seated = false, jamAt = 0, valveAt = 0, fillMs = FILL_MS, sent = false, matchedAt = 0;
    const aligned = () => cur === puzzle.notch;
    const phase = () => (seated ? 2 : aligned() ? 1 : 0);
    const rotate = (d) => {
      if (seated || slide) return;
      cur = (cur + d + n) % n; targetA += d * step; sfx('tankTurn');
      if (aligned()) matchedAt = performance.now();
    };
    const openValve = () => {
      if (!seated || valveAt || sent) return;
      valveAt = performance.now();
      fillMs = Math.max(FILL_MS, MIN_TOTAL - api.elapsed());
      sfx('valve');
    };
    const insert = () => { slide = { from: { ...pos }, at: performance.now() }; };
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { rotate(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { rotate(1); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'Enter') {
        if (seated) openValve(); else if (aligned() && !slide) insert();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    const at = (p) => ({ x: p.x, y: p.y - OY });
    const stage = makeStage(container, {
      w: W, h: H, label: '산소통 끼우기',
      down(p0) {
        const p = at(p0);
        if (sent || slide) return;
        if (seated) {
          if (Math.hypot(p.x - VALVE.x, p.y - VALVE.y) < VALVE.r + 18 || Math.hypot(p.x - SOCK.x, p.y - SOCK.y) < SOCK.r + 10) openValve();
          return;
        }
        for (const a of ARROWS) if (Math.abs(p.x - a.x) < 34 && Math.abs(p.y - a.y) < 24) { rotate(a.d); return; }
        if (Math.hypot(p.x - pos.x, p.y - pos.y) < TANK_R + 12) { grab = { dx: p.x - pos.x, dy: p.y - pos.y, sx: p.x, sy: p.y }; moved = false; }
      },
      move(p0, _e, dragging) {
        if (!dragging || !grab) return;
        const p = at(p0);
        if (Math.hypot(p.x - grab.sx, p.y - grab.sy) > 8) moved = true;
        if (moved) pos = { x: p.x - grab.dx, y: p.y - grab.dy };
      },
      up() {
        if (!grab) return;
        const wasMoved = moved;
        grab = null;
        if (!wasMoved) { if (aligned()) insert(); else rotate(1); return; } // 누르기만: 맞았으면 끼우고, 아니면 한 칸 돌림
        if (Math.hypot(pos.x - SOCK.x, pos.y - SOCK.y) < 70) {
          if (aligned()) { insert(); return; }
          jamAt = performance.now(); sfx('tankJam'); stage.shake();
        }
        pos = { ...REST };
      },
      draw(ctx) {
        const c = C();
        const now = performance.now();
        const still = reduced();
        const blink = still || Math.floor(now / 500) % 2 === 0; // 1Hz
        shown += (targetA - shown) * (still ? 1 : 0.25);
        if (slide) {
          const k = Math.min(1, (now - slide.at) / (still ? 1 : SLIDE_MS));
          const e = k * k * (3 - 2 * k);
          pos = { x: slide.from.x + (SOCK.x - slide.from.x) * e, y: slide.from.y + (SOCK.y - slide.from.y) * e };
          if (k >= 1) { slide = null; seated = true; pos = { x: SOCK.x, y: SOCK.y }; sfx('tankSeat'); }
        }
        const ph = phase();
        const vk = valveAt ? Math.min(1, (now - valveAt) / fillMs) : 0;

        // ── 단계 칩 + 지금 할 일 ──
        for (let i = 0; i < 3; i++) {
          const x = 8 + i * 150, done = i < ph || (i === 2 && vk > 0), live = i === ph && !(i === 2 && vk > 0);
          const col = done ? c.ok : live ? c.accent : c.text3;
          rr(ctx, x, 4, 144, 26, 6);
          ctx.fillStyle = alpha(col, live ? 0.18 : done ? 0.12 : 0.04); ctx.fill();
          ctx.strokeStyle = alpha(col, live ? 0.9 : 0.45); ctx.lineWidth = 1; ctx.stroke();
          label(ctx, `${i + 1}  ${STEPS[i]}`, x + 72, 17.5, { size: 13, color: col, weight: live ? 700 : 600 });
        }
        const say = vk > 0 ? (vk >= 1 ? '준비 완료! 밖으로 나가요' : '산소를 채우는 중…')
          : ph === 2 ? '위쪽 밸브를 눌러 여세요 (Space)'
            : ph === 1 ? '딱 맞아요! 산소통을 왼쪽 소켓으로 끌어 넣으세요 (눌러도 돼요)'
              : '◀ ▶ 를 눌러 산소통의 노란 홈을 점선 자리로 돌리세요';
        label(ctx, say, W / 2, 44, { size: 14, color: ph === 1 || vk > 0 ? c.ok : c.text1, weight: 700 });

        ctx.save(); ctx.translate(0, OY);
        // 등짐(여압복 뒷판)
        rr(ctx, SOCK.x - 92, 4, 184, 256, 6); ctx.fillStyle = c.mgMetalDark; ctx.fill();
        rr(ctx, SOCK.x - 84, 12, 168, 240, 6); ctx.fillStyle = c.bg2; ctx.fill();
        for (const [x, y] of [[-76, 20], [76, 20], [-76, 244], [76, 244]]) { ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(SOCK.x + x, y, 3, 0, TAU); ctx.fill(); }
        ctx.fillStyle = c.mapHazard; for (let i = 0; i < 6; i++) ctx.fillRect(SOCK.x - 80 + i * 28, 228, 14, 6);
        // 소켓 + 돌기
        ctx.fillStyle = c.void; ctx.beginPath(); ctx.arc(SOCK.x, SOCK.y, SOCK.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = ph === 1 && !seated ? c.ok : c.mgMetal; ctx.lineWidth = 6; ctx.stroke();
        ctx.save(); ctx.translate(SOCK.x, SOCK.y); ctx.rotate(notchA);
        ctx.fillStyle = c.accent; rr(ctx, SOCK.r - 16, -6, 16, 12, 2); ctx.fill();
        ctx.restore();
        if (!seated && !slide) label(ctx, '소켓', SOCK.x, SOCK.y + SOCK.r + 16, { size: 12, color: c.text2 });

        // 밸브 + 압력 게이지
        ctx.save(); ctx.translate(VALVE.x, VALVE.y); ctx.rotate(vk * Math.PI * 1.5);
        ctx.strokeStyle = seated ? (vk ? c.ok : c.accent) : c.mgMetal; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, VALVE.r - 4, 0, TAU); ctx.stroke();
        for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (VALVE.r - 4), Math.sin(a) * (VALVE.r - 4)); ctx.stroke(); }
        ctx.restore();
        if (ph === 2 && !valveAt) {
          ctx.strokeStyle = alpha(c.accent, blink ? 0.9 : 0.35); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(VALVE.x, VALVE.y, VALVE.r + 8, 0, TAU); ctx.stroke();
          label(ctx, '◀ 밸브 누르기', VALVE.x + 82, VALVE.y, { size: 13, color: c.accent, weight: 700 });
        }
        rr(ctx, SOCK.x + 60, 70, 12, 130, 3); ctx.fillStyle = c.void; ctx.fill();
        const gh = 126 * vk;
        rr(ctx, SOCK.x + 62, 198 - gh, 8, gh, 2); ctx.fillStyle = vk >= 1 ? c.ok : c.mgWater; ctx.fill();
        if (vk >= 1 && !sent) { sent = true; stage.done(); api.submit({ angle: cur }); }

        // 2단계: 산소통 → 소켓 점선 화살표(점선이 흘러감)
        if (ph === 1 && !grab && !slide) {
          ctx.save();
          ctx.strokeStyle = c.ok; ctx.lineWidth = 2.5; ctx.setLineDash([8, 7]);
          ctx.lineDashOffset = still ? 0 : (now / 40) % 15;
          const x1 = REST.x - TANK_R - 10, x2 = SOCK.x + SOCK.r + 16;
          ctx.beginPath(); ctx.moveTo(x1, REST.y); ctx.quadraticCurveTo((x1 + x2) / 2, REST.y - 40, x2, SOCK.y - 4); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = c.ok; ctx.beginPath(); ctx.moveTo(x2 - 12, SOCK.y - 4); ctx.lineTo(x2 + 2, SOCK.y - 12); ctx.lineTo(x2 + 2, SOCK.y + 4); ctx.fill();
          ctx.restore();
        }

        // 산소통 끝(홈) — 걸리면 잠깐 떨림
        const jam = now - jamAt < 260 && !still ? Math.sin((now - jamAt) / 18) * 5 : 0;
        const tx = pos.x + jam, ty = pos.y;
        if (!seated) { // 옆에서 본 몸통(끝 원판 뒤로 길게)
          rr(ctx, tx, ty - TANK_R * 0.86, 100, TANK_R * 1.72, 8); ctx.fillStyle = c.mgMetal; ctx.fill();
          ctx.fillStyle = c.mapHazard; ctx.fillRect(tx + 40, ty - TANK_R * 0.86, 10, TANK_R * 1.72);
        }
        ctx.fillStyle = c.mgMetal; ctx.beginPath(); ctx.arc(tx, ty, TANK_R, 0, TAU); ctx.fill();
        ctx.strokeStyle = ph === 1 && !seated ? c.ok : c.mgMetalDark; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = c.bg2; ctx.beginPath(); ctx.arc(tx, ty, TANK_R * 0.45, 0, TAU); ctx.fill();
        // 점선 자리 = 돌기가 들어갈 곳(맞추기 전까지만)
        if (!aligned() && !seated) {
          ctx.save(); ctx.translate(tx, ty); ctx.rotate(notchA);
          rr(ctx, TANK_R - 22, -11, 28, 22, 3);
          ctx.fillStyle = alpha(c.accent, blink ? 0.35 : 0.18); ctx.fill();
          ctx.strokeStyle = c.accent; ctx.lineWidth = 2.5; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(shown - Math.PI / 2);
        ctx.fillStyle = aligned() ? c.ok : c.accent; rr(ctx, TANK_R - 18, -7, 20, 14, 2); ctx.fill(); // 홈(노랑, 맞으면 초록)
        ctx.fillStyle = c.void; rr(ctx, TANK_R - 14, -4, 12, 8, 2); ctx.fill();
        ctx.restore();
        if (matchedAt && aligned() && !seated && now - matchedAt < 900) {
          ctx.strokeStyle = alpha(c.ok, 1 - (now - matchedAt) / 900); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(tx, ty, TANK_R + 6 + (still ? 0 : (now - matchedAt) / 60), 0, TAU); ctx.stroke();
        }

        // 돌리기 버튼
        if (!seated && !slide) {
          for (const a of ARROWS) {
            const live = ph === 0;
            rr(ctx, a.x - 30, a.y - 20, 60, 40, 6);
            ctx.fillStyle = live ? alpha(c.accent, 0.14) : c.bg2; ctx.fill();
            ctx.strokeStyle = live ? c.accent : c.line; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = live ? c.accent : c.text3; ctx.beginPath(); ctx.moveTo(a.x - 8 * a.d, a.y - 10); ctx.lineTo(a.x + 9 * a.d, a.y); ctx.lineTo(a.x - 8 * a.d, a.y + 10); ctx.fill();
          }
          label(ctx, '돌리기', (ARROWS[0].x + ARROWS[1].x) / 2, ARROWS[0].y, { size: 13, color: ph === 0 ? c.accent : c.text3, weight: 700 });
        }
        ctx.restore();
      },
    });
    return {
      unmount() { stage.stop(); window.removeEventListener('keydown', onKey); },
      wrong() { sent = false; seated = false; slide = null; valveAt = 0; pos = { ...REST }; stage.undone(); },
    };
  },
};
