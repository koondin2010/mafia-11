// oxygen — 산소 생성실 전용 '산소 재가압'. 두 단계:
//   ① 필터 카트리지 중 막힌 것(검게 그을린 칸)을 눌러 뽑는다 — 멀쩡한 칸을 뽑으면 경고 후 다시 꽂힌다
//   ② 막힌 필터를 다 뽑으면 펌프가 열린다. [펌프]를 누르는 동안 압력이 오르고, 떼면 천천히 샌다.
//      바늘이 초록 구간에 있을 때 [잠금]을 누르면 끝 → { removed, pressure }
import { el } from '../dom.js';
import { sfx } from '../sound.js';

const RISE = 0.055, LEAK = 0.012; // ms당 압력 변화(0~100)

export default {
  id: 'oxygen',
  mount(container, puzzle, api) {
    const clogged = new Set(puzzle.clogged);
    const removed = new Set();
    const [lo, hi] = puzzle.band;
    let p = 0, pumping = false, sent = false, alive = true, raf = 0, last = api.now(), lastTick = 0;

    const cells = Array.from({ length: puzzle.slots }, (_, i) => {
      const b = el('button', { type: 'button', class: `mg-filter${clogged.has(i) ? ' is-clogged' : ''}`, 'aria-label': `필터 ${i + 1}${clogged.has(i) ? ' 막힘' : ''}` }, el('span', { class: 'mg-filter-mesh' }));
      b.addEventListener('click', () => {
        if (sent || removed.has(i)) return;
        if (!clogged.has(i)) { sfx('wireBad'); b.classList.remove('is-bad'); void b.offsetWidth; b.classList.add('is-bad'); return; }
        removed.add(i); b.classList.add('is-out'); b.disabled = true; sfx('filterPull');
        if (removed.size === clogged.size) { pumpBox.classList.remove('is-locked'); pump.disabled = false; sfx('switchOn'); }
      });
      return b;
    });
    const band = el('span', { class: 'mg-o2-band' });
    band.style.bottom = `${lo}%`; band.style.height = `${hi - lo}%`;
    const fill = el('span', { class: 'mg-o2-fill' });
    const pctEl = el('span', { class: 'mg-hold-pct num' }, '0');
    const pump = el('button', { type: 'button', class: 'mg-hold-btn', disabled: '' }, '펌프');
    const lock = el('button', { type: 'button', class: 'btn btn-primary mg-o2-lock', disabled: '' }, '잠금');
    const pumpBox = el('div', { class: 'mg-o2-pump is-locked' },
      el('div', { class: 'mg-o2-gauge' }, band, fill),
      el('div', { class: 'mg-o2-ctl' }, pctEl, pump, lock));
    container.append(el('div', { class: 'mg-o2' },
      el('div', { class: 'mg-o2-left' }, el('div', { class: 'mg-filters' }, ...cells), el('p', { class: 'hint' }, '① 검게 막힌 필터만 눌러 뽑으세요')),
      el('div', { class: 'mg-o2-right' }, pumpBox, el('p', { class: 'hint' }, '② 펌프로 압력을 올려 초록 구간에서 잠그세요'))));

    const press = (e) => { if (pump.disabled || sent) return; pumping = true; pump.classList.add('is-held'); if (e?.pointerId !== undefined) { pump.setPointerCapture?.(e.pointerId); e.preventDefault(); } };
    const release = () => { pumping = false; pump.classList.remove('is-held'); };
    pump.addEventListener('pointerdown', press);
    pump.addEventListener('pointerup', release);
    pump.addEventListener('pointercancel', release);
    pump.addEventListener('lostpointercapture', release);
    pump.addEventListener('contextmenu', (e) => e.preventDefault());
    lock.addEventListener('click', () => {
      if (sent) return;
      const v = Math.round(p * 10) / 10;
      if (v >= lo && v <= hi) { sent = true; pump.disabled = true; lock.disabled = true; release(); api.submit({ removed: [...removed], pressure: v }); }
      else { sfx('wireBad'); p = Math.max(0, p - 25); } // 잘못 잠그면 압력이 빠진다
    });

    const loop = () => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const t = api.now(), dt = Math.min(100, t - last); last = t;
      if (!sent) p = Math.max(0, Math.min(100, p + (pumping ? RISE : -LEAK) * dt));
      fill.style.height = `${p.toFixed(1)}%`;
      pctEl.textContent = String(Math.round(p));
      const inBand = p >= lo && p <= hi;
      fill.classList.toggle('is-in', inBand);
      fill.classList.toggle('is-over', p > hi);
      if (!sent) lock.disabled = pump.disabled;
      if (pumping && p - lastTick >= 6) { lastTick = p; sfx('holdTick'); }
      if (!pumping) lastTick = Math.min(lastTick, p);
    };
    raf = requestAnimationFrame(loop);
    return {
      unmount() { alive = false; cancelAnimationFrame(raf); },
      wrong() { sent = false; pump.disabled = removed.size !== clogged.size; p = Math.min(p, lo - 10); },
    };
  },
};
