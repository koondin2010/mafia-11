// levers — 압력 레버 정렬. 세로 레버를 위아래로 끌어 초록 눈금 안에 맞춘다. 전부 맞으면 { values }.
// 레버는 손을 떼야 값이 확정된다(끌면서 지나가기만 해서는 안 됨). 키보드: 레버에 초점 → ↑↓.
// ★ 좌표는 orientation.js(toLocalPoint/localRect)를 거친다.
import { el } from '../dom.js';
import { sfx } from '../sound.js';
import { toLocalPoint, localRect } from '../orientation.js';

export default {
  id: 'levers',
  mount(container, puzzle, api) {
    const n = puzzle.count, tol = puzzle.tolerance;
    const vals = puzzle.start.slice();
    let sent = false, drag = null;
    const ok = (i) => Math.abs(vals[i] - puzzle.targets[i]) <= tol - 0.5; // 0.5 = 화면 반올림 여유(서버는 tol)
    const tracks = [], knobs = [], cols = [];
    for (let i = 0; i < n; i++) {
      const band = el('span', { class: 'mg-lever-band' });
      band.style.bottom = `calc(14px + (100% - 28px) * ${(puzzle.targets[i] - tol) / 100})`;
      band.style.height = `calc((100% - 28px) * ${(tol * 2) / 100})`;
      const knob = el('span', { class: 'mg-lever-knob' });
      const track = el('div', { class: 'mg-lever-track', role: 'slider', tabindex: '0', 'aria-label': `레버 ${i + 1}`, 'aria-valuemin': '0', 'aria-valuemax': '100' }, band, el('span', { class: 'mg-lever-rail' }), knob);
      tracks.push(track); knobs.push(knob);
      cols.push(el('div', { class: 'mg-lever' }, track, el('span', { class: 'mg-lever-led' })));
      track.addEventListener('pointerdown', (e) => {
        if (sent) return;
        e.preventDefault();
        track.setPointerCapture?.(e.pointerId);
        drag = { i, id: e.pointerId };
        sfx('wireGrab');
        move(e);
      });
      track.addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) move(e); });
      const end = (e) => { if (drag?.id !== e.pointerId) return; drag = null; settle(i); };
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', end);
      track.addEventListener('keydown', (e) => {
        if (sent) return;
        const d = e.key === 'ArrowUp' ? 2 : e.key === 'ArrowDown' ? -2 : e.key === 'PageUp' ? 10 : e.key === 'PageDown' ? -10 : 0;
        if (!d) return;
        e.preventDefault();
        vals[i] = Math.max(0, Math.min(100, vals[i] + d));
        render(); settle(i);
      });
    }
    const wrap = el('div', { class: 'mg-levers' }, ...cols);
    container.append(el('div', { class: 'mg-levers-box' }, wrap, el('p', { class: 'hint' }, '레버를 끌어 초록 눈금 안에 놓으세요')));

    function move(e) {
      const p = toLocalPoint(e.clientX, e.clientY);
      const r = localRect(tracks[drag.i]);
      const pad = 14; // 손잡이 반 높이만큼 위아래 여백
      vals[drag.i] = Math.round(Math.max(0, Math.min(100, ((r.y + r.h - pad - p.y) / (r.h - pad * 2)) * 100)));
      render();
    }
    function settle(i) {
      if (ok(i)) sfx('wireOk');
      if (!sent && vals.every((_, k) => ok(k))) { sent = true; wrap.classList.add('is-complete'); api.submit({ values: vals.slice() }); }
    }
    function render() {
      for (let i = 0; i < n; i++) {
        knobs[i].style.bottom = `calc(14px + (100% - 28px) * ${vals[i] / 100} - 9px)`;
        tracks[i].setAttribute('aria-valuenow', String(vals[i]));
        cols[i].classList.toggle('is-ok', ok(i));
      }
    }
    render();
    return {
      unmount() {},
      wrong() { sent = false; wrap.classList.remove('is-complete'); },
    };
  },
};
