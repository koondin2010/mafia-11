// wires — 양쪽 벽에서 끊어져 나온 전선(피복 + 벗겨진 구리 끝)을 같은 색끼리 끌어서 잇는다. 왼쪽은 순서 고정, 오른쪽은 섞임.
// 색약 대비로 전선이 나오는 단자 머리에 작은 기호를 새긴다(잇는 대상은 전선 끝).
// 맞으면 선이 남고, 틀리면 선이 사라진다. 다 이으면 { pairs: [[왼쪽, 오른쪽], ...] }.
// 끌기 대신 탭-탭(왼쪽 누르고 → 오른쪽 누르기)도 된다. ★ 좌표는 orientation.js(toLocalPoint/localRect)를 거친다.
import { toLocalPoint, localRect } from '../orientation.js';
import { sfx } from '../sound.js';

const NS = 'http://www.w3.org/2000/svg';
// 색약 대비: 색마다 기호가 다르다 (24×24 기준)
const SYMBOLS = [
  '<circle cx="12" cy="12" r="6"/>',
  '<path d="M12 5.5l7 12.5H5z"/>',
  '<rect x="6" y="6" width="12" height="12"/>',
  '<path d="M12 4.5l7.5 7.5-7.5 7.5L4.5 12z"/>',
  '<path d="M12 5v14M5 12h14" stroke-width="3.2"/>',
  '<path d="M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.5L12 16.3 7 19.1l1.2-5.5L4 9.8l5.6-.6z"/>',
];
const wireColor = (i) => `var(--wire-${(i % SYMBOLS.length) + 1})`;

// 끊어진 전선 하나(왼쪽 기준, 오른쪽은 CSS로 좌우 반전): 단자 머리(기호) → 피복 전선(살짝 처짐) → 잘린 피복 테 → 구리 가닥
// 전선 끝(피복이 끝나는 곳)은 폭의 STRIP 비율만큼 안쪽 — 이은 선이 구리 가닥을 덮어 맞물려 보이게
const STUB_W = 72, STUB_H = 44, STRIP = 18 / STUB_W;
const stubSvg = (colorIdx) => `<svg viewBox="0 0 ${STUB_W} ${STUB_H}" aria-hidden="true">
  <rect class="mg-stub-head" x="1" y="11" width="16" height="22" rx="3"/>
  <g class="mg-stub-sym" transform="translate(4 17) scale(0.42)">${SYMBOLS[colorIdx % SYMBOLS.length]}</g>
  <path class="mg-stub-shadow" d="M17 22 C30 22 40 25 54 23"/>
  <path class="mg-stub-cable" d="M17 22 C30 22 40 25 54 23"/>
  <path class="mg-stub-shine" d="M18 20.2 C30 20.2 40 23.2 53 21.2"/>
  <rect class="mg-stub-cut" x="52" y="18" width="3.5" height="10" rx="1"/>
  <g class="mg-stub-copper"><path d="M55 21.4 L70 19"/><path d="M55 23 L71 23.4"/><path d="M55 24.6 L69 27.2"/><path d="M55 22.2 L66 21"/></g>
</svg>`;

function port(colorIdx, side) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mg-port mg-port-${side}`;
  b.style.setProperty('--wire', wireColor(colorIdx));
  b.setAttribute('aria-label', `${side === 'l' ? '왼쪽' : '오른쪽'} 전선 ${colorIdx + 1}`);
  b.innerHTML = stubSvg(colorIdx);
  return b;
}

/** 배선판 하나. 다 이으면 onDone(pairs). 반환 { destroy, reset, done } */
function wireBoard(container, n, right, onDone) {
    const board = document.createElement('div');
    board.className = 'mg-wires';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'mg-wires-svg');
    const colL = document.createElement('div'); colL.className = 'mg-wires-col';
    const colR = document.createElement('div'); colR.className = 'mg-wires-col';
    const lefts = Array.from({ length: n }, (_, i) => port(i, 'l'));
    const rights = right.map((c) => port(c, 'r'));
    colL.append(...lefts); colR.append(...rights);
    board.append(colL, svg, colR);
    container.append(board);

    const links = new Map(); // 왼쪽 i → 오른쪽 j (맞은 것만)
    let drag = null; // { i, pointerId, x, y, moved }
    let selected = null; // 탭-탭 모드에서 고른 왼쪽 단자
    let sent = false;
    // 전선 끝 = 피복이 끝나는 자리(구리 가닥 시작). 이은 선이 거기서 시작해 구리를 덮는다
    const center = (elx, side) => {
      const b = localRect(board), r = localRect(elx);
      const inset = r.w * STRIP;
      return { x: (side === 'l' ? r.x + r.w - inset : r.x + inset) - b.x, y: r.y + r.h / 2 - b.y };
    };
    // 이은 전선: 어두운 테두리 + 색 피복 + 윗면 광택, 거리에 따라 살짝 처진다
    const line = (a, c, color, cls = '') => {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', `mg-wire ${cls}`);
      g.style.setProperty('--wire', color);
      const sag = Math.min(14, Math.hypot(c.x - a.x, c.y - a.y) * 0.08);
      const dx = (c.x - a.x) * 0.35;
      const d = `M${a.x} ${a.y} C${a.x + dx} ${a.y + sag} ${c.x - dx} ${c.y + sag} ${c.x} ${c.y}`;
      for (const k of ['edge', 'core', 'shine']) {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', `mg-wire-${k}`);
        g.append(p);
      }
      svg.append(g);
      return g;
    };
    const redraw = () => {
      const b = localRect(board);
      svg.setAttribute('viewBox', `0 0 ${b.w} ${b.h}`);
      svg.replaceChildren();
      for (const [i, j] of links) line(center(lefts[i], 'l'), center(rights[j], 'r'), wireColor(i));
      if (drag?.moved) line(center(lefts[drag.i], 'l'), { x: drag.x, y: drag.y }, wireColor(drag.i), 'is-drag');
      lefts.forEach((p, i) => { p.classList.toggle('is-done', links.has(i)); p.classList.toggle('is-selected', selected === i || drag?.i === i); });
      rights.forEach((p, j) => p.classList.toggle('is-done', [...links.values()].includes(j)));
    };
    const ro = new ResizeObserver(redraw);
    ro.observe(board);

    /** 왼쪽 i → 오른쪽 j 연결 시도. 틀리면 잠깐 표시 후 사라진다 */
    const attempt = (i, j) => {
      if (j === null || links.has(i) || [...links.values()].includes(j)) { redraw(); return; }
      if (right[j] === i) {
        links.set(i, j);
        sfx('wireOk');
        redraw();
        if (links.size === n && !sent) { sent = true; board.classList.add('is-complete'); onDone([...links.entries()]); }
      } else {
        redraw();
        sfx('wireBad');
        const bad = line(center(lefts[i], 'l'), center(rights[j], 'r'), wireColor(i), 'is-wrong');
        rights[j].classList.add('is-wrong');
        setTimeout(() => { bad.remove(); rights[j].classList.remove('is-wrong'); }, 260);
      }
    };
    const rightAt = (x, y) => {
      const b = localRect(board);
      for (let j = 0; j < n; j++) {
        const r = localRect(rights[j]);
        const pad = 10;
        if (x + b.x >= r.x - pad && x + b.x <= r.x + r.w + pad && y + b.y >= r.y - pad && y + b.y <= r.y + r.h + pad) return j;
      }
      return null;
    };
    const local = (e) => { const p = toLocalPoint(e.clientX, e.clientY); const b = localRect(board); return { x: p.x - b.x, y: p.y - b.y }; };

    lefts.forEach((p, i) => p.addEventListener('pointerdown', (e) => {
      if (sent || links.has(i)) return;
      e.preventDefault();
      board.setPointerCapture?.(e.pointerId);
      const q = local(e);
      drag = { i, pointerId: e.pointerId, x: q.x, y: q.y, moved: false, sx: q.x, sy: q.y };
      sfx('wireGrab');
      redraw();
    }));
    rights.forEach((p, j) => p.addEventListener('click', () => {
      if (selected === null || sent) return;
      const i = selected; selected = null;
      attempt(i, j);
    }));
    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const q = local(e);
      drag.x = q.x; drag.y = q.y;
      if (Math.hypot(q.x - drag.sx, q.y - drag.sy) > 6) drag.moved = true;
      redraw();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const d = drag; drag = null;
      if (!d.moved) { selected = selected === d.i ? null : d.i; redraw(); return; } // 탭 → 선택
      selected = null;
      attempt(d.i, rightAt(d.x, d.y));
    };
    board.addEventListener('pointerup', end);
    board.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.pointerId) { drag = null; redraw(); } });
    requestAnimationFrame(redraw);

    return {
      destroy() { ro.disconnect(); },
      reset() { sent = false; links.clear(); board.classList.remove('is-complete'); redraw(); },
    };
}

export default {
  id: 'wires',
  mount(container, puzzle, api) {
    // boards: 배선판 여러 개(전력 복구는 2개를 나란히). 예전 형식(right 하나)도 받는다
    const boards = puzzle.boards ?? [puzzle.right];
    const row = document.createElement('div');
    row.className = boards.length > 1 ? 'mg-wires-row is-multi' : 'mg-wires-row';
    container.append(row);
    const results = new Array(boards.length).fill(null);
    const parts = boards.map((right, k) => wireBoard(row, puzzle.count, right, (pairs) => {
      results[k] = pairs;
      if (results.every(Boolean)) api.submit(boards.length > 1 ? { boards: results } : { pairs: results[0] });
      else sfx('switchOn');
    }));
    return {
      unmount() { parts.forEach((p) => p.destroy()); },
      wrong() { results.fill(null); parts.forEach((p) => p.reset()); },
    };
  },
};
