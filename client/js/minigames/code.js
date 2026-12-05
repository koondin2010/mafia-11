// code — 화면의 숫자 코드를 입력한다. hideAfterMs가 있으면 그 시간 뒤 코드가 가려진다.
// 숫자패드(터치) + 키보드 숫자/Backspace/Enter. 오답이면 흔들리고 입력만 지운다(코드는 그대로, 가려졌으면 잠깐 다시 보여 줌).
import { el } from '../dom.js';
import { iconSvg } from '../icons.js';
import { sfx } from '../sound.js';

export default {
  id: 'code',
  mount(container, puzzle, api) {
    const len = puzzle.length;
    const codeCells = [...puzzle.code].map((d) => el('span', { class: 'mg-code-digit num' }, d));
    const shown = el('div', { class: 'mg-code-show' }, ...codeCells);
    const shownLabel = el('p', { class: 'field-label' }, puzzle.hideAfterMs ? '코드 · 잠시 뒤 가려져요' : '코드');
    const inCells = Array.from({ length: len }, () => el('span', { class: 'mg-code-cell num' }));
    const entry = el('div', { class: 'mg-code-entry' }, ...inCells);
    const pad = el('div', { class: 'mg-pad' });
    let typed = '', busy = false, hideTimer = 0;

    const paint = () => inCells.forEach((c, i) => { c.textContent = typed[i] ?? ''; c.classList.toggle('is-next', i === typed.length); });
    const type = (d) => { if (busy || typed.length >= len) return; typed += d; sfx('key'); paint(); };
    const back = () => { if (busy) return; typed = typed.slice(0, -1); sfx('keyBack'); paint(); };
    const submit = () => {
      if (busy || typed.length !== len) { sfx('codeBad'); entry.classList.remove('is-shake'); void entry.offsetWidth; entry.classList.add('is-shake'); return; }
      busy = true;
      api.submit({ code: typed });
    };
    const hideLater = () => {
      clearTimeout(hideTimer);
      shown.classList.remove('is-hidden');
      if (puzzle.hideAfterMs) hideTimer = setTimeout(() => shown.classList.add('is-hidden'), puzzle.hideAfterMs);
    };

    for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) pad.append(el('button', { type: 'button', class: 'mg-key num', onclick: () => type(d) }, d));
    const bs = el('button', { type: 'button', class: 'mg-key', 'aria-label': '지우기', onclick: back });
    bs.innerHTML = iconSvg('backspace');
    pad.append(bs, el('button', { type: 'button', class: 'mg-key num', onclick: () => type('0') }, '0'),
      el('button', { type: 'button', class: 'mg-key mg-key-ok', onclick: submit }, '확인'));

    container.append(el('div', { class: 'mg-code' },
      el('div', { class: 'mg-code-left' }, shownLabel, shown, el('p', { class: 'field-label' }, '입력'), entry),
      pad));
    paint();
    hideLater();

    const keydown = (e) => {
      const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
      if (m) { type(m[1]); e.preventDefault(); }
      else if (e.code === 'Backspace') { back(); e.preventDefault(); }
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { submit(); e.preventDefault(); }
    };
    window.addEventListener('keydown', keydown);

    return {
      unmount() { clearTimeout(hideTimer); window.removeEventListener('keydown', keydown); },
      wrong(reason) {
        busy = false;
        if (reason === 'tooFast') return;
        typed = '';
        sfx('codeBad');
        paint();
        entry.classList.remove('is-shake'); void entry.offsetWidth; entry.classList.add('is-shake');
        if (puzzle.hideAfterMs) hideLater();
      },
    };
  },
};
