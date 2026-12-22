// 직업 공개: 카운트다운(숫자 링 + 승무원 실루엣 줄 + "마피아 N명") → 내 캐릭터(팀 색 테두리) + 직업 글 → 가장자리가 팀 색으로 물듦.
// 마피아는 동료를 가로 카드로 표시. 서버가 PLAYING으로 넘기면 게임 화면으로 전환된다.
import { TIMING, resolveMafiaCount } from '/shared/constants.js';
import { $, el, show } from '../dom.js';
import { characterCanvas, drawCharacterPose, colorHex } from '../render/character.js';
import { colors } from '../render/palette.js';
import { canvasDpr } from '../prefs.js';
import { reducedMotion } from '../audio.js';
import { sfx } from '../sound.js';
import { teamColor } from '../hud.js';
import { iconSvg } from '../icons.js';
import { playMapIntro } from '../mapIntro.js';
import { setLettering, TEAM_TONE } from '../render/lettering.js';

let timers = [];
let heroRaf = 0;
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(heroRaf); heroRaf = 0; };

/** 내 캐릭터를 크게: 발판 + 팀 색 테두리(같은 몸을 조금 크게 뒤에) + 둥실 */
function startHero(colorId, team) {
  const cv = $('reveal-hero');
  const C = colors();
  const rim = team === 'mafia' ? C.mafia : team === 'neutral' ? C.neutral : C.crew;
  const t0 = performance.now();
  const frame = (now) => {
    const t = (now - t0) / 1000;
    const dpr = canvasDpr();
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) { heroRaf = requestAnimationFrame(frame); return; } // 아직 배치 전 — 다음 프레임에
    // 폭·높이를 둘 다 본다: 폭만 보면 기본 캔버스(300×150)와 폭이 우연히 같을 때 높이가 150으로 남아 늘어져 보인다
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const r = Math.min(w, h) * 0.24;
    const grow = Math.min(1, t / 0.5);
    const bob = Math.sin(t * 1.8) * r * 0.04;
    g.fillStyle = C.bg2; g.beginPath(); g.ellipse(w / 2, h * 0.82, r * 1.5, r * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = rim; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1;
    g.globalAlpha = grow;
    drawCharacterPose(g, w / 2, h * 0.58 + bob, r * (1.1 + 0.05 * grow), rim, 1, false, 0, 'alive', t);
    g.globalAlpha = 1;
    drawCharacterPose(g, w / 2, h * 0.58 + bob, r, colorHex(colorId), 1, false, 0, 'alive', t);
    if (!reducedMotion()) heroRaf = requestAnimationFrame(frame);
  };
  heroRaf = requestAnimationFrame(frame);
}

const STING = { mafia: 'stingMafia', neutral: 'stingNeutral' };

function showCard(ctx, { quiet = false } = {}) {
  const { role, teammates } = ctx.state;
  if (!quiet) { sfx('reveal'); if (role) sfx(STING[role.team] ?? 'stingCrew'); }
  show($('reveal-count'), false);
  show($('reveal-card'), true);
  const me = ctx.state.room?.players.find((p) => p.id === ctx.state.you);
  $('reveal-name').textContent = me?.name ?? '';
  if (me) startHero(me.color, role?.team);
  const edge = $('reveal-edge');
  if (!role) { $('reveal-role').textContent = '—'; return; }
  $('reveal-role').style.color = teamColor(role.team); // 마피아 빨강 · 시민 청록 · 중립 노랑
  const word = el('span', { class: 'reveal-word' });
  $('reveal-role').replaceChildren(word);
  $('reveal-role').insertAdjacentHTML('afterbegin', `<span class="reveal-icon">${iconSvg(role.iconId ?? 'dot')}</span>`);
  setLettering(word, role.name, { tone: TEAM_TONE[role.team] ?? 'teal' }); // 그린 글씨(팀 색 철판)
  $('reveal-desc').textContent = role.description;
  edge.className = `reveal-edge team-${['mafia', 'neutral'].includes(role.team) ? role.team : 'citizen'}`;
  requestAnimationFrame(() => edge.classList.add('is-on'));
  const lover = ctx.state.lover;
  const loverCard = lover ? el('div', { class: 'mate-card is-lover' }, characterCanvas(lover.color, 32), el('span', {}, lover.name), el('small', { class: 'mate-lover' }, '연인')) : null;
  if (loverCard) loverCard.querySelector('.mate-lover').insertAdjacentHTML('afterbegin', iconSvg('heart'));
  $('reveal-mates').replaceChildren(...teammates.filter((m) => m.id !== lover?.id).map((m) =>
    el('div', { class: 'mate-card' }, characterCanvas(m.color, 32), el('span', {}, m.name), el('small', { class: 'hint' }, '동료'))), ...(loverCard ? [loverCard] : []));
  // 동료·연인 카드가 붙을 때 하나씩 작은 소리 (화음 뒤에)
  if (!quiet) $('reveal-mates').childNodes.forEach((_, i) => timers.push(setTimeout(() => sfx('mate'), 520 + i * 120)));
  if (lover) $('reveal-desc').textContent = `${role.description} 그리고 ${lover.name}님과 연인이에요 — 한 명이 죽으면 함께 죽고, 둘 다 마지막 3명 안에 들면 연인 승리.`;
}

export function enter(ctx) {
  closeOverlay();
  clearTimers();
  show($('reveal-card'), false);
  $('reveal-edge').className = 'reveal-edge';
  const cd = $('reveal-countdown');
  cd.textContent = '';
  show($('reveal-count'), true);
  if (ctx.state.phaseInfo?.resumed) { showCard(ctx, { quiet: true }); return; } // 재접속: 카운트다운 없이 바로 카드
  sfx('launch'); // 게임 시작: 선체 전원이 올라가는 소리
  // 승무원 실루엣 줄 + "승무원 N명 · 마피아 M명"
  const players = ctx.state.room?.players ?? [];
  const mafia = resolveMafiaCount(players.length, ctx.state.settings?.mafiaCount ?? 0);
  $('count-sub').textContent = ctx.state.room?.practice ? `체험 모드 · 더미 ${players.length - 1}명`
    : `승무원 ${players.length}명 중 마피아 ${mafia}명`;
  const size = Math.round(Math.min(44, Math.max(28, window.innerHeight / 18)));
  $('count-lineup').replaceChildren(...players.map((p, i) => { const c = characterCanvas(p.color, size); c.style.animationDelay = `${i * 70}ms`; return c; }));
  players.forEach((_, i) => timers.push(setTimeout(() => sfx('lineup', { i }), 120 + i * 70))); // 실루엣이 켜지는 순서대로
  const countdownMs = ctx.state.phaseInfo?.data?.countdownMs ?? TIMING.ROLE_REVEAL_COUNTDOWN_MS;
  const steps = Math.round(countdownMs / 1000);
  const arc = $('count-arc');
  for (let i = 0; i < steps; i++) timers.push(setTimeout(() => {
    setLettering(cd, String(steps - i), { tone: 'amber' });
    sfx('count', { last: i === steps - 1 });
    cd.classList.remove('is-tick'); arc.classList.remove('is-tick'); void cd.offsetWidth; cd.classList.add('is-tick'); arc.classList.add('is-tick');
  }, i * 1000));
  timers.push(setTimeout(() => showCard(ctx), countdownMs));
  // 직업 카드가 끝나면 맵 시작 연출(맵 이름) → PLAYING이 오면 main.js가 페이드아웃
  const showMs = ctx.state.phaseInfo?.data?.showMs ?? TIMING.ROLE_REVEAL_SHOW_MS;
  if ((ctx.state.phaseInfo?.data?.introMs ?? TIMING.MAP_INTRO_MS) > 0) {
    timers.push(setTimeout(() => playMapIntro(ctx.state.settings?.map ?? ctx.state.room?.settings?.map ?? 'ship'), countdownMs + showMs));
  }
}

export function leave() {
  clearTimers();
}

/* ───── 체험 모드: 게임 화면 위에서 직업 공개만 다시 ─────
 * 'role'  : 맵이 보이는 채로(옅은 막) 직업 카드가 옆에서 쓱 들어왔다가 빠진다
 * 'reset' : 화면이 어두워진 채 카드만 → 빠지면서 화면이 다시 밝아진다(그사이 봇이 되살아나 있다) */
let overlayTimers = [];
export function playOverlay(ctx, mode) {
  overlayTimers.forEach(clearTimeout);
  overlayTimers = [];
  cancelAnimationFrame(heroRaf);
  const node = $('screen-reveal');
  node.classList.remove('is-out', 'is-bright', 'mode-role', 'mode-reset');
  node.classList.add('is-overlay', `mode-${mode}`);
  $('reveal-edge').className = 'reveal-edge';
  show($('reveal-count'), false);
  const inner = node.querySelector('.reveal-inner');
  inner.style.animation = 'none'; void inner.offsetWidth; inner.style.animation = ''; // 연달아 눌러도 처음부터
  show(node, true);
  showCard(ctx, { quiet: true });
  // 직업 바꿈 = 카드가 쓱 들어오며 팀 화음 / 봇 리셋 = 불이 꺼지는 소리
  if (mode === 'reset') sfx('powerDown');
  else { sfx('slideIn'); if (ctx.state.role) sfx(STING[ctx.state.role.team] ?? 'stingCrew'); }
  const still = reducedMotion();
  const hold = mode === 'reset' ? 2200 : 2600;
  overlayTimers.push(setTimeout(() => { node.classList.add('is-out'); if (mode === 'reset') { node.classList.add('is-bright'); sfx('powerUp'); } else sfx('slideOut'); }, hold));
  overlayTimers.push(setTimeout(() => closeOverlay(), hold + (still ? 0 : mode === 'reset' ? 720 : 380)));
}

export function closeOverlay() {
  overlayTimers.forEach(clearTimeout);
  overlayTimers = [];
  const node = $('screen-reveal');
  if (!node.classList.contains('is-overlay')) return;
  cancelAnimationFrame(heroRaf);
  heroRaf = 0;
  node.classList.remove('is-overlay', 'is-out', 'is-bright', 'mode-role', 'mode-reset');
  show(node, false);
}
