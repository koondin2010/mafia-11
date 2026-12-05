// wires — 왼쪽(순서 고정) 단자를 같은 색·기호의 오른쪽(섞인 순서) 단자로 끌어서 잇는다.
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

function port(colorIdx, side) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mg-port mg-port-${side}`;
  b.style.setProperty('--wire', wireColor(colorIdx));
  b.setAttribute('aria-label', `${side === 'l' ? '왼쪽' : '오른쪽'} 단자 ${colorIdx + 1}`);
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${SYMBOLS[colorIdx % SYMBOLS.length]}</svg>`;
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
    const center = (elx, side) => {
      const b = localRect(board), r = localRect(elx);
      return { x: (side === 'l' ? r.x + r.w : r.x) - b.x, y: r.y + r.h / 2 - b.y };
    };
    const line = (a, c, color, cls = '') => {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', a.x); l.setAttribute('y1', a.y); l.setAttribute('x2', c.x); l.setAttribute('y2', c.y);
      l.setAttribute('class', `mg-wire ${cls}`);
      l.style.stroke = color;
      svg.append(l);
      return l;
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
