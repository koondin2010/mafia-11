// "게임 방법" 모달(타이틀·대기실, 4페이지) + 게임 중 F1/? 간단 조작 도움말.
// 직업 페이지는 서버 레지스트리(/api/roles)의 name/description을 그대로 나열한다 — 직업을 추가해도 이 파일은 고칠 필요가 없다.
import { introDone } from './intro.js';
import { LIMITS } from '/shared/constants.js';
import { $, el, show } from './dom.js';
import { iconSvg } from './icons.js';
import { teamColor } from './hud.js';
import { sfx } from './sound.js';

const SEEN_KEY = 'mafia11.helpSeen';
const TEAM_NAME = { mafia: '마피아팀', citizen: '시민팀', neutral: '중립' };

let page = 0;
let roles = null;

const p = (text) => el('p', {}, text);
const li = (...kids) => el('li', {}, ...kids);
const kbd = (k) => el('kbd', {}, k);

const PAGES = [
  {
    title: '목표',
    body: () => el('div', { class: 'help-cols' },
      el('section', { class: 'help-card team-citizen' },
        el('h3', {}, '시민팀'),
        el('ul', {},
          li('맵 곳곳의 미션을 모두 끝내면 승리'),
          li('또는 회의 투표로 마피아를 전부 추방하면 승리'),
          li('시체를 발견하면 바로 신고해 회의를 열 수 있어요'),
          li('경보가 울리는 사보타주는 시간 안에, 시야가 어두워지는 사보타주는 수리 지점에서 고치세요'),
          li('사막 기지: 바깥은 산소 장비실(상부·하부)에서 산소통을 끼워야 나가요. 산소 100초 안에 아무 해치로나 돌아오세요'),
          li('협곡 기지: 가운데 메사(긴급 버튼)는 케이블카 승강장에서 E로 건너가요. 양쪽 절벽은 위쪽 터널로, 메사는 아래쪽 바위 길로 걸어서도 가요'),
          li('고대 사원: 긴 회랑엔 돌이 굴러올 수 있어요. 땅이 울리면 옆 방이나 옆길로 비키세요'))),
      el('section', { class: 'help-card team-mafia' },
        el('h3', {}, '마피아팀'),
        el('ul', {},
          li('쿨타임마다 승무원을 한 명씩 제거'),
          li('살아 있는 마피아 수가 시민팀 수 이상이 되면 승리'),
          li('미션은 가짜 목록이에요. 하는 척하며 섞이세요'),
          li('지도를 열면 사보타주: 맵마다 시야를 어둡게 하는 것 하나와 시간 안에 못 고치면 승리하는 것 하나. 문도 잠글 수 있어요'))),
      el('section', { class: 'help-card team-neutral' },
        el('h3', {}, '중립'),
        el('ul', {},
          li('자기만의 승리 조건이 있어요'),
          li('아옵: 산 사람을 통째로 삼키고, 혼자 남으면 승리'),
          li('직업 페이지에서 확인하세요')),
        el('h3', { class: 'help-sub-lover' }, '연인 (특수)'),
        el('ul', {},
          li('둘은 서로를 알아요(분홍 이름). 한 명이 죽으면 함께 죽어요'),
          li('원래 팀으로 이기거나, 둘 다 마지막 3명 안이면 연인 승리')))),
  },
  {
    title: '조작',
    body: () => el('div', { class: 'help-cols' },
      el('section', { class: 'help-card' },
        el('h3', {}, '키보드'),
        el('ul', { class: 'help-keys' },
          li(kbd('WASD'), ' / ', kbd('방향키'), ' 이동'),
          li(kbd('E'), ' 미션 · 긴급 버튼 · 벤트'),
          li(kbd('Q'), ' / ', kbd('F'), ' 직업 능력'),
          li(kbd('R'), ' 시체 신고'),
          li(kbd('M'), ' 전체 지도 (마피아팀은 사보타주)'),
          li(kbd('F1'), ' 조작 도움말'))),
      el('section', { class: 'help-card' },
        el('h3', {}, '터치'),
        el('ul', {},
          li('왼쪽 아래 아무 곳이나 끌면 조이스틱'),
          li('오른쪽 아래 [사용] · [신고] · 능력 버튼'),
          li('왼쪽 아래 직업 아이콘을 누르면 내 직업 설명'),
          li('세로로 들고 있으면 가로 보기 버튼이 나와요')))),
  },
  {
    title: '회의',
    body: () => el('div', { class: 'help-cols' },
      el('section', { class: 'help-card' },
        el('h3', {}, '회의 여는 법'),
        el('ul', {},
          li('시체 근처에서 [신고] — 언제든 가능'),
          li('맵 가운데 긴급 버튼 — 모두가 함께 쓰는 쿨타임이 있어요'),
          li('긴급 버튼 쿨타임은 게임 시작 직후와, 회의가 끝날 때마다 다시 시작돼요'),
          li('한 사람이 한 판에 누를 수 있는 횟수가 정해져 있어요(기본 3번, 시체 신고는 횟수 없음)'))),
      el('section', { class: 'help-card' },
        el('h3', {}, '회의 진행'),
        el('ul', {},
          li('토론 → 투표 → 결과 순서'),
          li('살아 있는 사람 중 한 명만 빼고 모두 [토론 건너뛰기]를 누르면 바로 투표'),
          li('가장 많은 표를 받고, 건너뛰기보다 많아야 추방'),
          li('추방되면 마피아였는지만 알려 줘요 (방 설정으로 끌 수 있어요)'),
          li(`채팅은 ${LIMITS.CHAT_MAX}자까지. 유령의 말은 유령에게만 보여요`),
          li('회의 중에는 능력 쿨타임이 멈춰요')))),
  },
  {
    title: '직업',
    body: () => rolesList(),
  },
];

// 팀별 직업 목록(아이콘·이름·설명) — 도움말 직업 페이지와 회의 중 직업 목록이 같이 쓴다.
export function rolesList(onReady) {
  const box = el('div', { class: 'help-roles' });
  if (!roles) { box.append(p('직업 목록을 불러오는 중…')); loadRoles().then(() => onReady?.()); return box; }
  for (const team of ['mafia', 'citizen', 'neutral']) {
    const list = roles.filter((r) => r.team === team);
    if (!list.length) continue;
    box.append(el('h3', { class: 'help-roles-team', style: { color: teamColor(team) } }, TEAM_NAME[team] ?? team));
    for (const r of list) {
      const icon = el('span', { class: 'help-role-icon', style: { color: teamColor(team) } });
      icon.innerHTML = iconSvg(r.iconId ?? 'dot'); // 코드에 고정된 SVG
      box.append(el('div', { class: 'help-role' }, icon, el('b', {}, r.name), el('span', {}, r.description)));
    }
  }
  return box;
}

async function loadRoles() {
  try {
    const res = await fetch('/api/roles', { cache: 'no-cache' });
    roles = (await res.json()).roles ?? [];
  } catch {
    roles = [];
  }
  if (!$('help-overlay').classList.contains('hidden') && page === 3) renderPage();
}

function renderPage() {
  const tabs = $('help-tabs');
  for (const [i, b] of [...tabs.children].entries()) b.setAttribute('aria-selected', String(i === page));
  $('help-body').replaceChildren(PAGES[page].body());
  $('help-page').textContent = `${page + 1} / ${PAGES.length}`;
  $('btn-help-prev').disabled = page === 0;
  $('btn-help-next').textContent = page === PAGES.length - 1 ? '닫기' : '다음';
}

export function openHelp(start = 0) {
  page = start;
  renderPage();
  if ($('help-overlay').classList.contains('hidden')) sfx('slideIn');
  show($('help-overlay'), true);
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* 무시 */ }
}

function closeHelp() {
  if (!$('help-overlay').classList.contains('hidden')) sfx('slideOut');
  show($('help-overlay'), false);
}

/* ───── 게임 중 F1 조작 도움말 ───── */

function keysBody(touch) {
  const rows = touch
    ? [['조이스틱', '왼쪽 아래를 끌어서 이동'], ['사용', '미션 · 긴급 버튼 · 벤트'], ['신고', '가까운 시체 신고'], ['능력', '오른쪽 아래 능력 버튼'], ['지도', '오른쪽 위 미니맵을 누르기']]
    : [['WASD · 방향키', '이동'], ['E', '미션 · 긴급 버튼 · 벤트'], ['Q · F', '직업 능력'], ['R', '시체 신고'], ['M', '지도 (마피아팀은 사보타주)'], ['Esc', '미션 창 닫기']];
  return el('dl', { class: 'keys-list' }, ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
}

export function toggleKeys(open) {
  const ov = $('keys-overlay');
  const next = open ?? ov.classList.contains('hidden');
  if (next) $('keys-body').replaceChildren(keysBody(document.getElementById('hud')?.classList.contains('is-touch')));
  show(ov, next);
}

export function init(ctx) {
  $('help-tabs').replaceChildren(...PAGES.map((pg, i) => el('button', {
    type: 'button', class: 'tab', role: 'tab', onclick: () => { page = i; renderPage(); },
  }, pg.title)));
  $('btn-help-close').addEventListener('click', closeHelp);
  $('btn-help-prev').addEventListener('click', () => { if (page > 0) { page -= 1; renderPage(); } });
  $('btn-help-next').addEventListener('click', () => { if (page < PAGES.length - 1) { page += 1; renderPage(); } else closeHelp(); });
  $('help-overlay').addEventListener('click', (e) => { if (e.target.id === 'help-overlay') closeHelp(); });
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-action="help"]')) openHelp(0); });

  $('btn-help').addEventListener('click', () => toggleKeys());
  $('btn-keys-close').addEventListener('click', () => toggleKeys(false));
  $('keys-overlay').addEventListener('click', (e) => { if (e.target.id === 'keys-overlay') toggleKeys(false); });
  window.addEventListener('keydown', (e) => {
    const inGame = ctx.state.current === 'game';
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
    if (e.key === 'F1' || (e.key === '?' && !typing)) {
      e.preventDefault();
      if (inGame) toggleKeys();
      else openHelp(1);
    } else if (e.key === 'Escape') {
      if (!$('help-overlay').classList.contains('hidden')) closeHelp();
      if (!$('keys-overlay').classList.contains('hidden')) toggleKeys(false);
    }
  });

  // 첫 접속이면 한 번만 자동으로 (초대 링크로 들어온 경우도 포함)
  let seen = false;
  try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* 무시 */ }
  if (!seen) introDone.then(() => setTimeout(() => { if (ctx.state.current !== 'game') openHelp(0); }, 400)); // 오프닝이 끝난 뒤
}
