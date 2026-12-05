// calibrate — 바늘 맞추기. 계기판 바늘이 좌우로 왕복하고, 초록 구간에 들어왔을 때 [맞추기]를 누른다. 구간 3개를 차례로.
// 누른 시각(미니게임을 연 뒤 ms)만 보낸다 → 서버가 같은 식(shared/needle.js)으로 바늘 위치를 다시 계산해 판정한다.
// 빗나가면 그 구간을 다시. 다 맞으면 { taps }.  Space 키로도 누를 수 있다.
import { el } from '../dom.js';
import { sfx } from '../sound.js';
import { needleAt } from '/shared/needle.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
// 0~100 → 반원 위의 각도(왼쪽 180° → 오른쪽 0°)
const ang = (v) => Math.PI * (1 - v / 100);
const pt = (v, r) => [100 + Math.cos(ang(v)) * r, 100 - Math.sin(ang(v)) * r];
const arc = (a, b, r) => { const [x0, y0] = pt(a, r), [x1, y1] = pt(b, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

export default {
  id: 'calibrate',
  mount(container, puzzle, api) {
    const zones = puzzle.zones;
    const taps = [];
    let k = 0, sent = false, alive = true, raf = 0, cool = 0;
    const svg = svgEl('svg', { viewBox: '0 0 200 112', class: 'mg-gauge', 'aria-hidden': 'true' });
    svg.append(svgEl('path', { d: arc(0, 100, 84), class: 'mg-gauge-track' }));
    for (let v = 0; v <= 100; v += 10) { const [x0, y0] = pt(v, 74), [x1, y1] = pt(v, 80); svg.append(svgEl('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'mg-gauge-tick' })); }
    const zone = svgEl('path', { class: 'mg-gauge-zone' });
    const needle = svgEl('line', { x1: 100, y1: 100, x2: 100, y2: 22, class: 'mg-gauge-needle' });
    svg.append(zone, needle, svgEl('circle', { cx: 100, cy: 100, r: 6, class: 'mg-gauge-hub' }));
    const dots = zones.map(() => el('span', { class: 'mg-cal-dot' }));
    const btn = el('button', { type: 'button', class: 'mg-hold-btn mg-cal-btn' }, '맞추기');
    const box = el('div', { class: 'mg-cal' }, svg, el('div', { class: 'mg-cal-side' }, el('div', { class: 'mg-cal-dots' }, ...dots), btn, el('p', { class: 'hint' }, '바늘이 초록 구간 안일 때 누르세요. Space 키로도 돼요')));
    container.append(box);

    const showZone = () => {
      const z = zones[Math.min(k, zones.length - 1)];
      zone.setAttribute('d', arc(Math.max(0, z.c - z.w / 2), Math.min(100, z.c + z.w / 2), 84));
      dots.forEach((d, i) => { d.classList.toggle('is-done', i < k); d.classList.toggle('is-now', i === k); });
    };
    const tap = () => {
      if (sent || k >= zones.length) return;
      const t = api.elapsed();
      if (t < cool) return;
      const z = zones[k];
      if (Math.abs(needleAt(t, puzzle.periodMs, puzzle.phase) - z.c) <= z.w / 2) {
        taps.push(Math.round(t * 10) / 10); k++;
        sfx(k < zones.length ? 'wireOk' : 'switchOn');
        showZone();
        if (k === zones.length) { sent = true; btn.disabled = true; api.submit({ taps: taps.slice() }); }
      } else {
        sfx('wireBad');
        cool = t + 350; // 연타 방지
        box.classList.remove('is-miss'); void box.offsetWidth; box.classList.add('is-miss');
      }
    };
    btn.addEventListener('click', tap);
    const keydown = (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); tap(); } };
    window.addEventListener('keydown', keydown);
    const loop = () => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const v = needleAt(api.elapsed(), puzzle.periodMs, puzzle.phase);
      needle.setAttribute('transform', `rotate(${(v / 100) * 180 - 90} 100 100)`);
      const z = zones[Math.min(k, zones.length - 1)];
      needle.classList.toggle('is-in', !sent && Math.abs(v - z.c) <= z.w / 2);
    };
    showZone();
    raf = requestAnimationFrame(loop);
    return {
      unmount() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', keydown); },
      wrong() { sent = false; btn.disabled = false; k = 0; taps.length = 0; showZone(); },
    };
  },
};
