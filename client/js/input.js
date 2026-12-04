// 입력 — 키보드(WASD/방향키, E 사용, M/Tab 지도, 그 밖의 키는 onKey로: 능력 Q · 신고 R) + 터치(좌측 가변 조이스틱, 우측 액션 버튼).
// ★ 포인터 좌표는 항상 orientation.toLocalPoint()를 거친다(강제 가로 회전 대응).
import { toLocalPoint, localRect } from './orientation.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const DEADZONE = 0.18;

export function createInput({ zone, stick, knob, onUse, onMap, onKey, onTouchDetected }) {
  const keys = new Set();
  const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  let enabled = false;

  const typing = () => {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  };

  function keydown(e) {
    if (!enabled || typing()) return;
    if (MOVE_KEYS[e.code]) { keys.add(e.code); e.preventDefault(); return; }
    if (e.repeat) return;
    if (e.code === 'KeyE') { onUse(); e.preventDefault(); }
    else if (e.code === 'KeyM' || e.code === 'Tab') { onMap(); e.preventDefault(); }
    else if (onKey?.(e.code)) e.preventDefault(); // 능력(Q 등)·신고(R)
  }
  const keyup = (e) => keys.delete(e.code);
  const blur = () => { keys.clear(); resetJoy(); };

  /* ── 조이스틱 (터치가 시작된 자리에 나타나는 가변형) ── */
  const maxR = () => stick.offsetWidth / 2 || 60;

  function resetJoy() {
    joy.id = null; joy.dx = joy.dy = 0;
    stick.classList.add('hidden');
    knob.style.transform = '';
  }

  function pointerdown(e) {
    if (!enabled || joy.id !== null) return;
    if (e.pointerType === 'mouse') return; // 데스크톱 마우스는 키보드로
    onTouchDetected?.();
    joy.id = e.pointerId;
    zone.setPointerCapture?.(e.pointerId);
    const p = toLocalPoint(e.clientX, e.clientY);
    const zr = localRect(zone);
    joy.ox = p.x; joy.oy = p.y;
    stick.style.left = `${p.x - zr.x}px`;
    stick.style.top = `${p.y - zr.y}px`;
    stick.classList.remove('hidden');
    e.preventDefault();
  }

  function pointermove(e) {
    if (e.pointerId !== joy.id) return;
    const p = toLocalPoint(e.clientX, e.clientY);
    let dx = p.x - joy.ox, dy = p.y - joy.oy;
    const r = maxR();
    const len = Math.hypot(dx, dy);
    if (len > r) { dx = (dx / len) * r; dy = (dy / len) * r; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.dx = dx / r; joy.dy = dy / r;
    e.preventDefault();
  }

  function pointerup(e) {
    if (e.pointerId === joy.id) resetJoy();
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  zone.addEventListener('pointerdown', pointerdown);
  zone.addEventListener('pointermove', pointermove);
  zone.addEventListener('pointerup', pointerup);
  zone.addEventListener('pointercancel', pointerup);

  return {
    /** 키보드 + 조이스틱 합산 벡터 (길이 ≤ 1 정규화는 physics가 담당) */
    vector() {
      let x = 0, y = 0;
      for (const k of keys) { x += MOVE_KEYS[k][0]; y += MOVE_KEYS[k][1]; }
      const jl = Math.hypot(joy.dx, joy.dy);
      if (jl > DEADZONE) { x += joy.dx; y += joy.dy; }
      return { dx: x, dy: y };
    },
    setEnabled(on) { enabled = on; if (!on) blur(); },
    reset: blur,
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
    },
  };
}
