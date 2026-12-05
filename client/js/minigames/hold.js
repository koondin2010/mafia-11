// hold — 누르고 있는 동안 탱크 압력이 차오르고, 떼면 천천히 빠진다. 가득 차면 { held: true }.
// 마우스/터치(버튼 길게 누르기) + 키보드 Space.
import { el } from '../dom.js';
import { sfx } from '../sound.js';

const DECAY = 0.35; // 손을 뗐을 때 빠지는 속도(차는 속도 대비)

export default {
  id: 'hold',
  mount(container, puzzle, api) {
    const dur = Math.max(500, puzzle.durationMs);
    const fill = el('div', { class: 'mg-tank-fill' });
    const pct = el('span', { class: 'mg-hold-pct num' }, '0%');
    const btn = el('button', { type: 'button', class: 'mg-hold-btn' }, '누르고 있기');
    container.append(el('div', { class: 'mg-hold' },
      el('div', { class: 'mg-tank' }, fill, el('div', { class: 'mg-tank-marks' })),
      el('div', { class: 'mg-hold-side' }, pct, btn, el('p', { class: 'hint' }, '손을 떼면 압력이 천천히 빠져요 · Space 키도 됩니다'))));

    let held = false, v = 0, last = api.now(), raf = 0, sent = false, alive = true, lastTickV = 0;
    const press = (e) => {
      held = true; btn.classList.add('is-held');
      if (e?.pointerId !== undefined) { btn.setPointerCapture?.(e.pointerId); e.preventDefault(); }
    };
    const release = () => { held = false; btn.classList.remove('is-held'); };
    const keydown = (e) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); } };
    const keyup = (e) => { if (e.code === 'Space') release(); };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);

    const loop = () => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const t = api.now();
      const dt = Math.min(100, t - last); last = t;
      if (!sent) v = Math.min(1, Math.max(0, v + (held ? dt / dur : (-dt / dur) * DECAY)));
      fill.style.height = `${(v * 100).toFixed(1)}%`;
      pct.textContent = `${Math.floor(v * 100)}%`;
      if (held && !sent && v - lastTickV >= 0.08) { lastTickV = v; sfx('holdTick'); } // 압력이 차는 소리
      if (!held) lastTickV = Math.min(lastTickV, v);
      if (v >= 1 && !sent) { sent = true; btn.disabled = true; api.submit({ held: true }); }
    };
    raf = requestAnimationFrame(loop);

    return {
      unmount() {
        alive = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', keydown);
        window.removeEventListener('keyup', keyup);
      },
      wrong() { sent = false; btn.disabled = false; v = 0.8; },
    };
  },
};
