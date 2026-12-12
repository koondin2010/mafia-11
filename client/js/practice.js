// 체험 모드 HUD — 왼쪽 위 작은 줄: [체험] [직업] [봇 리셋] [나가기].
// [직업]을 누르면 아래에 직업 목록(/api/roles, 팀별)이 펼쳐지고, 고르면 서버가 직업을 바꾼 뒤 직업 공개가 게임 위로 다시 나온다.
// 판정은 전부 서버(server/practice.js) — 여기는 요청과 표시만.
import { C2S, PHASE } from '/shared/constants.js';
import { $, el, show } from './dom.js';
import { iconSvg } from './icons.js';
import { teamColor } from './hud.js';

const TEAM_ORDER = [['citizen', '시민팀'], ['mafia', '마피아팀'], ['neutral', '중립']];
let roles = null; // [{id,name,team,description,iconId}]
let loading = null;
let ctxRef = null;

function loadRoles() {
  loading ??= fetch('/api/roles').then((r) => r.json()).then((d) => { roles = d.roles ?? []; return roles; }).catch(() => { loading = null; return []; });
  return loading;
}

function setOpen(open) {
  show($('practice-roles'), open);
  $('btn-practice-role').setAttribute('aria-expanded', String(open));
  if (open) renderRoles();
}

function renderRoles() {
  const box = $('practice-roles');
  if (!roles) { box.replaceChildren(el('span', { class: 'practice-roles-head' }, '불러오는 중')); loadRoles().then(() => { if (!$('practice-roles').classList.contains('hidden')) renderRoles(); }); return; }
  const cur = ctxRef?.state.role?.id;
  const nodes = [];
  for (const [team, label] of TEAM_ORDER) {
    const list = roles.filter((r) => (r.team === team) || (team === 'citizen' && !TEAM_ORDER.some(([t]) => t === r.team)));
    if (!list.length) continue;
    nodes.push(el('span', { class: 'practice-roles-head' }, label));
    for (const r of list) {
      const b = el('button', { type: 'button', class: `practice-role${r.id === cur ? ' is-current' : ''}`, title: r.description ?? '', 'data-role': r.id, 'data-quiet': '' });
      b.style.setProperty('--role-c', teamColor(r.team));
      b.insertAdjacentHTML('afterbegin', iconSvg(r.iconId ?? 'dot'));
      b.append(el('span', {}, r.name));
      nodes.push(b);
    }
  }
  box.replaceChildren(...nodes);
}

export function init(ctx) {
  ctxRef = ctx;
  $('btn-practice-role').addEventListener('click', () => setOpen($('practice-roles').classList.contains('hidden')));
  $('practice-roles').addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-role]');
    if (!b) return;
    setOpen(false);
    ctx.send(C2S.PRACTICE_ROLE, { roleId: b.dataset.role });
  });
  $('btn-practice-reset').addEventListener('click', () => { setOpen(false); ctx.send(C2S.PRACTICE_RESET, {}); });
  $('btn-practice-leave').addEventListener('click', () => { setOpen(false); ctx.send(C2S.LEAVE_ROOM, {}); });
  // 바깥을 누르면 목록 닫기
  document.addEventListener('pointerdown', (e) => {
    if (!$('practice-roles').classList.contains('hidden') && !e.target.closest?.('#practice-bar')) setOpen(false);
  });
}

/** 화면 전환·페이즈마다: 체험 방의 PLAYING에서만 보인다 */
export function sync(ctx) {
  const on = !!ctx.state.room?.practice && ctx.state.phase === PHASE.PLAYING;
  show($('practice-bar'), on);
  if (!on) setOpen(false);
  if (on && !roles) loadRoles();
}
