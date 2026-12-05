// switches — 벽 배전반. 위 표시등(목표)과 똑같이 아래 토글 스위치를 켜고 끈다. 다 맞으면 { on: [bool] }.
// 스위치는 버튼(탭/클릭/키보드)이라 좌표 변환이 필요 없다.
import { el } from '../dom.js';
import { sfx } from '../sound.js';

export default {
  id: 'switches',
  mount(container, puzzle, api) {
    const n = puzzle.count;
    const on = puzzle.start.slice();
    let sent = false;
    const lamps = puzzle.target.map((t, i) => el('span', { class: `mg-lamp${t ? ' is-on' : ''}`, 'aria-label': `표시등 ${i + 1} ${t ? '켜짐' : '꺼짐'}` }));
    const flips = on.map((_, i) => {
      const b = el('button', { type: 'button', class: 'mg-switch' }, el('span', { class: 'mg-switch-knob' }));
      b.addEventListener('click', () => {
        if (sent) return;
        on[i] = !on[i];
        sfx(on[i] ? 'switchOn' : 'switchOff');
        render();
        if (on.every((v, k) => v === puzzle.target[k])) { sent = true; panel.classList.add('is-complete'); api.submit({ on: on.slice() }); }
      });
      return b;
    });
    const cols = lamps.map((lamp, i) => el('div', { class: 'mg-switch-col' }, lamp, flips[i], el('span', { class: 'mg-switch-no num' }, String(i + 1))));
    const panel = el('div', { class: 'mg-switches' }, ...cols);
    container.append(el('div', { class: 'mg-breaker' }, panel, el('p', { class: 'hint' }, '불 켜진 표시등 아래 스위치만 올리세요')));
    function render() {
      flips.forEach((b, i) => {
        b.classList.toggle('is-on', on[i]);
        b.setAttribute('aria-pressed', String(on[i]));
        b.setAttribute('aria-label', `스위치 ${i + 1} ${on[i] ? '켜짐' : '꺼짐'}`);
        cols[i].classList.toggle('is-match', on[i] === puzzle.target[i]);
      });
    }
    render();
    void n;
    return {
      unmount() {},
      wrong() { sent = false; panel.classList.remove('is-complete'); },
    };
  },
};
