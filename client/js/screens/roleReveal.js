// 직업 공개 연출: 3초 카운트다운 → "당신은 ○○입니다" → (서버가 PLAYING으로 넘기면) 자리표시 화면.
import { TIMING } from '/shared/constants.js';
import { SHIP, LOCATIONS } from '/shared/theme.js';
import { $, el, show } from '../dom.js';
import { characterCanvas } from '../character.js';

let timers = [];

function clearTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}

function showCard(ctx) {
  const { role, teammates } = ctx.state;
  show($('reveal-countdown'), false);
  show($('reveal-card'), true);
  if (!role) {
    $('reveal-role').textContent = '???';
    return;
  }
  const roleEl = $('reveal-role');
  roleEl.textContent = role.name;
  roleEl.style.color = role.color;
  $('reveal-desc').textContent = role.description;
  $('reveal-mates').replaceChildren(
    ...(teammates.length
      ? [el('p', { class: 'hint', style: { width: '100%' } }, '함께하는 동료'),
        ...teammates.map((m) => el('div', { class: 'mate' }, characterCanvas(m.color, 44), m.name))]
      : []),
  );
  $('reveal-theme').textContent = `${SHIP.fullName} · 장소 ${LOCATIONS.length}곳`;
}

export function enter(ctx) {
  clearTimers();
  show($('reveal-card'), false);
  const cd = $('reveal-countdown');
  show(cd, true);
  const countdownMs = ctx.state.phaseInfo?.data?.countdownMs ?? TIMING.ROLE_REVEAL_COUNTDOWN_MS;
  const steps = Math.round(countdownMs / 1000);
  for (let i = 0; i < steps; i++) {
    timers.push(setTimeout(() => {
      cd.textContent = String(steps - i);
      cd.style.animation = 'none';
      void cd.offsetWidth;
      cd.style.animation = '';
    }, i * 1000));
  }
  timers.push(setTimeout(() => showCard(ctx), countdownMs));
}

export function leave() {
  clearTimers();
}
