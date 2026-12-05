// 직업 공개: 암전 → 카운트다운 → 짧은 텍스트 등장 → 팀 색으로 가장자리만 은은하게 물듦.
// 마피아는 동료를 가로 카드로 표시. 서버가 PLAYING으로 넘기면 게임 화면으로 전환된다.
import { TIMING } from '/shared/constants.js';
import { SHIP, LOCATIONS } from '/shared/theme.js';
import { $, el, show } from '../dom.js';
import { characterCanvas } from '../render/character.js';
import { teamColor } from '../hud.js';
import { iconSvg } from '../icons.js';

let timers = [];
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

function showCard(ctx) {
  const { role, teammates } = ctx.state;
  show($('reveal-countdown'), false);
  show($('reveal-card'), true);
  const edge = $('reveal-edge');
  if (!role) { $('reveal-role').textContent = '—'; return; }
  $('reveal-role').textContent = role.name;
  $('reveal-role').style.color = teamColor(role.team); // 마피아 빨강 · 시민 청록 · 중립 노랑
  $('reveal-role').insertAdjacentHTML('afterbegin', `<span class="reveal-icon">${iconSvg(role.iconId ?? 'dot')}</span>`);
  $('reveal-desc').textContent = role.description;
  edge.className = `reveal-edge team-${['mafia', 'neutral'].includes(role.team) ? role.team : 'citizen'}`;
  requestAnimationFrame(() => edge.classList.add('is-on'));
  const lover = ctx.state.lover;
  const loverCard = lover ? el('div', { class: 'mate-card is-lover' }, characterCanvas(lover.color, 32), el('span', {}, lover.name), el('small', { class: 'mate-lover' }, '연인')) : null;
  if (loverCard) loverCard.querySelector('.mate-lover').insertAdjacentHTML('afterbegin', iconSvg('heart'));
  $('reveal-mates').replaceChildren(...teammates.filter((m) => m.id !== lover?.id).map((m) =>
    el('div', { class: 'mate-card' }, characterCanvas(m.color, 32), el('span', {}, m.name), el('small', { class: 'hint' }, '동료'))), ...(loverCard ? [loverCard] : []));
  if (lover) $('reveal-desc').textContent = `${role.description} 그리고 ${lover.name}님과 연인이에요 — 한 명이 죽으면 함께 죽고, 둘 다 마지막 3명 안에 들면 연인 승리.`;
  $('reveal-theme').textContent = `${SHIP.fullName} · 장소 ${LOCATIONS.length}곳`;
}

export function enter(ctx) {
  clearTimers();
  show($('reveal-card'), false);
  $('reveal-edge').className = 'reveal-edge';
  const cd = $('reveal-countdown');
  cd.textContent = '';
  show(cd, true);
  if (ctx.state.phaseInfo?.resumed) { showCard(ctx); return; } // 재접속: 카운트다운 없이 바로 카드
  const countdownMs = ctx.state.phaseInfo?.data?.countdownMs ?? TIMING.ROLE_REVEAL_COUNTDOWN_MS;
  const steps = Math.round(countdownMs / 1000);
  for (let i = 0; i < steps; i++) timers.push(setTimeout(() => { cd.textContent = String(steps - i); }, i * 1000));
  timers.push(setTimeout(() => showCard(ctx), countdownMs));
}

export function leave() {
  clearTimers();
}
