// 게임 결과 — 승리한 사람들이 무대 위에 한 줄로 서고(죽은 사람은 유령 그대로), 위에 "(팀) 승리".
// 로그인한 사람은 이번 판 경험치와 새로 딴 도전과제가 위에서 차례로 내려온다. 표는 [전체 기록]으로.
import { $, el, show } from '../dom.js';
import { iconSvg } from '../icons.js';
import { colorHex, drawCharacterPose } from '../render/character.js';
import { reducedMotion } from '../audio.js';
import { sfx } from '../sound.js';
import { setLettering, TEAM_TONE } from '../render/lettering.js';

const WINNER_TEXT = { mafia: '마피아 승리', citizen: '시민 승리', neutral: '중립 승리', lovers: '연인 승리' };
const WINNER_COLOR = { mafia: 'var(--mafia)', citizen: 'var(--crew)', neutral: 'var(--neutral)', lovers: 'var(--lover)' };
const TEAM_COLOR = { mafia: 'var(--mafia)', citizen: 'var(--crew)', neutral: 'var(--neutral)' };

let raf = 0;
let figs = []; // [{ canvas, g, size, hex, facing, pose, seed }]
let shownKey = '';
let droppedKey = '';

export const winnerText = (w, winnerName) => (winnerName ? `${winnerName} 승리` : WINNER_TEXT[w] ?? '게임 종료');

/** 결과 화면 그리기 (GAME_OVER가 아니면 정리) */
export function renderVictory(ctx, over) {
  if (!over) { stop(); shownKey = ''; droppedKey = ''; $('achv-drop').replaceChildren(); show($('victory-xp'), false); return; }
  const { gameOver, phaseInfo, you } = ctx.state;
  const w = gameOver?.winner ?? phaseInfo?.data?.winner ?? null;
  const winnerIds = gameOver?.winnerIds ?? phaseInfo?.data?.winnerIds ?? null;
  const winnerName = gameOver?.winnerName ?? phaseInfo?.data?.winnerName ?? null;
  const title = $('phase-title');
  const titleText = winnerText(w, winnerIds ? winnerName : null);
  title.style.color = WINNER_COLOR[w] ?? 'var(--text-1)';
  if (title.getAttribute('aria-label') !== titleText) setLettering(title, titleText, { tone: TEAM_TONE[w] ?? 'steel' });
  $('victory').dataset.winner = w ?? '';
  $('phase-sub').textContent = gameOver?.reasonText ?? phaseInfo?.reasonText ?? '';
  const players = gameOver?.players ?? [];
  const winners = players.filter((p) => (winnerIds ? winnerIds.includes(p.id) : p.role?.team === w));
  const key = `${w}|${winners.map((p) => `${p.id}${p.alive ? 1 : 0}`).join(',')}`;
  if (key !== shownKey) { shownKey = key; buildStage(winners, you); }
  renderAccount(ctx);
}

function buildStage(winners, you) {
  stop();
  const stage = $('victory-stage');
  const n = winners.length;
  const width = stage.clientWidth || Math.min(window.innerWidth * 0.86, 1100);
  // 사람이 많으면 작게 (최대 120px, 최소 52px)
  const size = Math.round(Math.max(52, Math.min(120, (width - 16) / Math.max(n, 1) - 8)));
  figs = [];
  const nodes = winners.map((p, i) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = el('canvas', { class: 'v-char', width: size * dpr, height: Math.round(size * 1.15 * dpr), 'aria-hidden': 'true' });
    cv.style.width = `${size}px`;
    cv.style.height = `${Math.round(size * 1.15)}px`;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    // 가운데를 보고 선다
    const facing = i < (n - 1) / 2 ? 1 : i > (n - 1) / 2 ? -1 : 1;
    figs.push({ g, size, hex: colorHex(p.color), facing, pose: p.alive ? 'alive' : 'ghost', seed: i * 0.7 });
    const role = p.role;
    return el('figure', { class: `v-fig${p.alive ? '' : ' is-ghost'}${p.id === you ? ' is-you' : ''}`, style: { '--i': String(i) } },
      cv,
      el('figcaption', {},
        el('b', { class: 'v-name' }, p.name),
        role ? el('span', { class: 'v-role', style: { color: TEAM_COLOR[role.team] ?? 'var(--text-2)' } }, role.name) : null,
        p.alive ? null : el('span', { class: 'v-ghost-tag' }, '유령')));
  });
  const floor = el('div', { class: 'v-floor', 'aria-hidden': 'true' });
  const line = el('div', { class: 'v-line' }, ...nodes);
  stage.replaceChildren(floor, line);
  // 발판: 발끝 높이에, 줄 너비보다 조금 넓게
  floor.style.top = `${line.offsetTop + size * 1.15 * 0.8 - 22}px`;
  const span = n ? nodes[n - 1].offsetLeft + nodes[n - 1].offsetWidth - nodes[0].offsetLeft : size;
  floor.style.width = `${Math.min(stage.clientWidth - 8, span + size * 1.2)}px`;
  stage.setAttribute('aria-label', `승리: ${winners.map((p) => p.name).join(', ')}`);
  drawFigs(0);
  // 한 명씩 무대에 올라서는 입장(90ms 간격)에 맞춰 작은 발판음 — 승패 음악 뒤에 얹힌다
  winners.forEach((_, i) => standTimers.push(setTimeout(() => sfx('stand', { i: Math.min(i, 10) }), 260 + i * 90)));
  if (!reducedMotion() && figs.some((f) => f.pose === 'ghost')) {
    const loop = (t) => { drawFigs(t / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  }
}

function drawFigs(time) {
  for (const f of figs) {
    const h = f.size * 1.15;
    f.g.clearRect(0, 0, f.size, h);
    drawCharacterPose(f.g, f.size / 2, h * 0.56, f.size * 0.3, f.hex, f.facing, false, 0, f.pose, time + f.seed);
  }
}

let standTimers = [];
function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
  standTimers.forEach(clearTimeout);
  standTimers = [];
}

/* ───── 로그인한 사람: 경험치 · 도전과제 ───── */

function renderAccount(ctx) {
  const r = ctx.state.accountResult;
  const xp = $('victory-xp');
  if (!r) { show(xp, false); return; }
  const up = r.level > r.levelBefore;
  xp.replaceChildren(
    el('b', { class: 'num' }, `+${r.xpGained} XP`),
    el('span', { class: 'num' }, up ? `레벨 업! Lv.${r.levelBefore} → Lv.${r.level}` : `Lv.${r.level} · ${r.levelXp} / ${r.levelNeed}`));
  xp.classList.toggle('is-up', up);
  show(xp, true);
  const key = (r.newAchievements ?? []).map((a) => a.id).join(',');
  if (!key || key === droppedKey) return;
  droppedKey = key;
  // 위에서 차례로 내려온다 (reduced-motion이면 그냥 나타남 — CSS)
  $('achv-drop').replaceChildren(...r.newAchievements.map((a, i) => {
    const icon = el('span', { class: 'achv-icon' });
    icon.innerHTML = iconSvg('trophy');
    return el('div', { class: 'achv-card', style: { '--i': String(i) } },
      icon,
      el('div', { class: 'achv-text' }, el('small', {}, '도전과제 달성'), el('b', {}, a.name), el('span', {}, a.desc)));
  }));
}
