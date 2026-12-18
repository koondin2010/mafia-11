// 능력 화살표(장의사 추적 · 영매사 유령 위치 · 스토커) — 서버 스냅샷 self.pointers를 내 캐릭터 둘레의 작은 화살촉으로.
// 표시 전용(본인 정보만). 깜빡임 없음 — 살짝 앞뒤로 밀리는 움직임만(reduced-motion이면 정지).
import { worldToScreen } from './camera.js';

/**
 * @param {CanvasRenderingContext2D} g  화면 좌표(setTransform 1)
 * @param {{x:number,y:number,kind:'body'|'player'|'ghost'}[]} pointers
 */
export function drawPointers(g, cam, selfX, selfY, pointers, C, time, ts, still = false) {
  if (!pointers?.length) return;
  const c = worldToScreen(cam, selfX, selfY);
  const unit = ts * cam.scale;
  const size = Math.max(7, unit * 0.26);
  for (const p of pointers) {
    const dx = p.x - selfX, dy = p.y - selfY;
    const d = Math.hypot(dx, dy);
    if (d < ts * 1.1) continue; // 거의 닿았으면 화살표 없이
    const a = Math.atan2(dy, dx);
    const bob = still ? 0 : Math.sin(time * 3.2) * unit * 0.06;
    const R = unit * 1.55 + bob;
    const x = c.x + Math.cos(a) * R, y = c.y + Math.sin(a) * R;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.globalAlpha = p.kind === 'ghost' ? 0.78 : 0.95;
    g.beginPath();
    g.moveTo(size, 0);
    g.lineTo(-size * 0.75, -size * 0.72);
    g.lineTo(-size * 0.35, 0);
    g.lineTo(-size * 0.75, size * 0.72);
    g.closePath();
    g.fillStyle = p.kind === 'body' ? C.warn : p.kind === 'ghost' ? C.text2 : C.accent;
    g.strokeStyle = C.void;
    g.lineWidth = Math.max(1.5, size * 0.18);
    g.lineJoin = 'round';
    g.stroke();
    g.fill();
    g.restore();
  }
}
