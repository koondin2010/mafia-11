// 자리표시 게임 화면: 내 직업 배지 + 페이즈/타이머 + 대기실 복귀 + 디버그 패널(개발 모드).
// 맵·이동·회의 UI는 다음 단계에서 이 화면을 대체한다.
import { C2S, PHASE, PHASE_LABEL } from '/shared/constants.js';
import { $, el, show } from '../dom.js';

let tick = null;

function secLeft(ctx, at) {
  return Math.max(0, Math.ceil((at - ctx.serverNow()) / 1000));
}

function updateTimers(ctx) {
  const { phaseInfo, phase } = ctx.state;
  $('game-timer').textContent = phaseInfo?.endsAt ? `다음 페이즈까지 ${secLeft(ctx, phaseInfo.endsAt)}초` : '';
  const readyAt = phaseInfo?.emergencyReadyAt;
  $('game-emergency').textContent = phase === PHASE.PLAYING && readyAt
    ? (secLeft(ctx, readyAt) > 0 ? `긴급 회의 버튼: ${secLeft(ctx, readyAt)}초 후 사용 가능 (전원 공용)` : '긴급 회의 버튼: 사용 가능')
    : '';
}

function renderGameOver(ctx) {
  const box = $('game-over');
  const { phase, phaseInfo, room } = ctx.state;
  if (phase !== PHASE.GAME_OVER) {
    show(box, false);
    return;
  }
  const winner = phaseInfo?.data?.winner;
  box.replaceChildren(
    el('h3', {}, winner === 'mafia' ? '마피아 팀 승리' : winner === 'citizen' ? '시민 팀 승리' : '게임 종료'),
    el('p', { class: 'hint' }, phaseInfo?.reasonText ?? ''),
    el('ul', {}, room.players.filter((p) => p.role).map((p) =>
      el('li', {}, `${p.name} — `, el('b', { style: { color: p.role.color } }, p.role.name)))),
  );
  show(box, true);
}

export function init(ctx) {
  $('btn-back').addEventListener('click', () => ctx.send(C2S.BACK_TO_LOBBY));
  for (const btn of document.querySelectorAll('[data-debug]')) {
    btn.addEventListener('click', () => ctx.send(C2S.DEBUG, { action: btn.dataset.debug }));
  }
}

export function enter(ctx) {
  tick = setInterval(() => updateTimers(ctx), 250);
}

export function leave() {
  clearInterval(tick);
  tick = null;
}

export function render(ctx) {
  const { state } = ctx;
  $('game-phase').textContent = PHASE_LABEL[state.phase] ?? state.phase;
  const badge = $('role-badge');
  if (state.role) {
    badge.textContent = state.role.name;
    badge.style.color = state.role.color;
  } else {
    badge.textContent = '직업 정보 없음';
  }
  // 능력 데이터 확인용 (능력 버튼 UI는 다음 단계에서 이 배열로 자동 생성)
  $('ability-list').replaceChildren(...(state.role?.abilities ?? []).map((a) =>
    el('li', {}, el('kbd', {}, a.key), ` ${a.name} — ${a.description}`)));

  const host = state.room?.hostId === state.you;
  const canBack = host || state.phase === PHASE.GAME_OVER;
  $('btn-back').disabled = !canBack;
  $('back-hint').textContent = canBack ? (host && state.phase !== PHASE.GAME_OVER ? '누르면 방 전체가 대기실로 돌아가요.' : '') : '게임 중에는 방장만 대기실 복귀를 결정할 수 있어요.';

  show($('debug-panel'), state.dev);
  renderGameOver(ctx);
  updateTimers(ctx);
}
