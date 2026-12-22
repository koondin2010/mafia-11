// 회의 화면 — 게임 화면 위에 덮는 오버레이. 서버가 보낸 것만 보여 준다(판정은 전부 서버).
//   meetingStart → 배너("시체 발견" / "긴급 회의", 2초 미만) → 카드 + 채팅 + 페이즈/타이머
//   DISCUSS: 대화만 · VOTE: 카드 선택 → 투표(변경 불가) 또는 건너뛰기 · voteStatus: 누가 투표했는지만
//   meetingResult → 카드에 표 칩 → 추방 연출 + 문구 → PLAYING으로 돌아가면 페이드아웃
// 회의 중 능력(phases에 'meeting'이 있는 anyAlivePlayer 능력)은 직업 메타로 카드에 버튼을 자동으로 붙인다.
import { C2S, PHASE, LIMITS } from '/shared/constants.js';
import { $, el, show } from '../dom.js';
import { iconSvg } from '../icons.js';
import { characterCanvas, colorHex } from '../render/character.js';
import { sfx } from '../sound.js';
import * as sideChat from '../sideChat.js';
import { teamColor } from '../hud.js';
import { rolesList } from '../help.js';
import { setLettering } from '../render/lettering.js';

const BANNER_MS = 1700;
const CHIPS_MS = 2000; // 결과: 표 칩을 먼저 보여 주고, 그 뒤 추방 연출
// 추방 문구 타자 연출(방송 느낌): 글자마다 짧은 '뜨드득' 소리, 문장 중간·줄 사이에 숨 고르기
const TYPE_MS = 62; // 글자 간격 (효과음 같은 이름 최소 간격 60ms보다 길게)
const TYPE_BEAT_MS = 520; // "마피아가 … 아니었습니다" 사이 쉼
const TYPE_LINE_MS = 640; // 두 줄 사이 쉼
const REASON_TEXT = {
  tie: '동점',
  skip: '건너뛰기가 더 많았습니다',
  none: '아무도 투표하지 않았습니다',
};
const TEAM_LABEL = { mafia: '마피아', citizen: '시민', neutral: '중립' };

let ctx = null;
let m = null; // 현재 회의 상태
let bannerTimer = 0, resultTimer = 0, closeTimer = 0, raf = 0, typeTimer = 0;

const inMeeting = (phase) => phase === PHASE.MEETING_DISCUSS || phase === PHASE.MEETING_VOTE || phase === PHASE.MEETING_RESULT;

/* ───── 공개 API (main.js / game.js가 부른다) ───── */

export function init(c) {
  ctx = c;
  $('meeting-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('meeting-chat-input');
    const text = input.value.trim();
    if (!text) return;
    if (ctx.send(C2S.CHAT, { text: text.slice(0, LIMITS.CHAT_MAX) })) { input.value = ''; sfx('send'); }
  });
  $('discuss-skip').addEventListener('click', toggleDiscussSkip);
  $('vote-skip').addEventListener('click', () => select('skip'));
  $('vote-confirm').addEventListener('click', confirmVote);
  $('meeting-roles-btn').addEventListener('click', () => toggleRoles());
  $('snipe-btn').addEventListener('click', toggleSnipe);
  $('meeting-map-btn').addEventListener('click', () => ctx.toggleMap?.());
  $('meeting-map-btn').insertAdjacentHTML('afterbegin', iconSvg('map')); // 코드에 고정된 SVG
  $('snipe-pick-close').addEventListener('click', () => { m && (m.snipeTarget = null, m.sniping = false); renderCards(); });
  $('meeting-roles-close').addEventListener('click', () => toggleRoles(false));
  $('meeting-roles-btn').insertAdjacentHTML('afterbegin', iconSvg('list')); // 코드에 고정된 SVG
  // 회의 중 키 입력이 게임 이동으로 새지 않도록 (input 포커스 시)
  $('meeting-overlay').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !$('meeting-roles').classList.contains('hidden')) toggleRoles(false);
    else if (e.key === 'Escape' && !$('map-overlay').classList.contains('hidden')) ctx.toggleMap?.();
  });
}

export function onStart(c, msg) {
  ctx = c;
  clearTimeout(bannerTimer); clearTimeout(resultTimer); clearTimeout(closeTimer); clearTimeout(typeTimer);
  const meIn = msg.players.find((p) => p.id === c.state.you);
  m = {
    ...msg,
    voted: new Set(),
    selected: null,
    myVote: null,
    result: null,
    usedAbilities: new Set(),
    abilityUses: { ...(c.state.selfUses ?? {}) },
    meAlive: !!meIn?.alive,
    guessRoles: msg.guessRoles ?? null, // 저격수: 고를 수 있는 직업(마피아팀 아님)
    sniping: false, snipeTarget: null, snipePending: false, sniped: new Map(), // 저격: 모드 · 고른 사람 · 응답 대기 · 맞은 카드
    skipIds: new Set(), // 토론 건너뛰기를 누른 사람
    skipNeeded: msg.skipNeeded ?? Math.max(1, msg.players.filter((p) => p.alive).length - 1),
    lastPhase: null,
    // meetingStart는 phaseChange보다 먼저 도착한다. 회의 페이즈를 한 번 본 뒤에만 "회의 끝"으로 닫는다
    sawPhase: inMeeting(c.state.phase),
  };
  const ov = $('meeting-overlay');
  ov.classList.remove('is-closing');
  show(ov, true);
  show($('meeting-result'), false);
  $('meeting-chat-list').replaceChildren();
  $('meeting-chat-input').value = '';
  const chatInput = $('meeting-chat-input');
  chatInput.placeholder = m.muted ? '이번 회의에서는 말할 수 없어요' : m.meAlive ? '메시지' : '유령 채팅';
  chatInput.disabled = !!m.muted;
  $('meeting-chat-form').querySelector('button').disabled = !!m.muted;
  show($('meeting-chat-form'), !c.state.spectating); // 관전자는 읽기만
  // 배너
  const report = msg.kind === 'report';
  const banner = $('meeting-banner');
  banner.className = `meeting-banner ${report ? 'is-report' : 'is-emergency'}`;
  banner.replaceChildren(
    el('span', { class: 'mb-icon' }),
    el('p', { class: 'mb-title' }, report ? '시체 발견' : '긴급 회의'),
    el('p', { class: 'mb-sub' }, `${msg.callerName || '누군가'}님이 ${report ? '신고했어요' : '회의를 소집했어요'}`),
  );
  banner.querySelector('.mb-icon').innerHTML = iconSvg(report ? 'report' : 'alarm');
  if (!msg.resumed) setLettering(banner.querySelector('.mb-title'), report ? '시체 발견' : '긴급 회의', { tone: report ? 'red' : 'amber' });
  // 재접속 복구(resumed)면 배너·소리 없이 바로 회의 화면
  show(banner, !msg.resumed);
  $('meeting-panel').classList.toggle('is-waiting', !msg.resumed);
  if (!msg.resumed) sfx(report ? 'report' : 'alarm');
  if (!msg.resumed) bannerTimer = setTimeout(() => {
    show(banner, false);
    $('meeting-panel').classList.remove('is-waiting');
  }, BANNER_MS);
  $('meeting-title').textContent = report ? '시체 발견 회의' : '긴급 회의';
  const where = msg.bodyRoomName ? ` · 발견 장소: ${msg.bodyRoomName}` : '';
  $('meeting-where').textContent = `소집: ${msg.callerName || '-'}${where}`;
  // 역병으로 쓰러진 사람 — 채팅 맨 위 시스템 줄(이름은 textContent)
  for (const d of msg.plagueDeaths ?? []) {
    $('meeting-chat-list').append(el('li', { class: 'mc-item is-system' }, el('span', { class: 'mc-text' }, `${d.name}님이 역병으로 쓰러졌어요`)));
  }
  if (msg.plagueDeaths?.length && !msg.resumed) setTimeout(() => sfx('plague'), BANNER_MS);
  // 유령: 게임 중 유령 채팅이 회의 채팅으로 이어진다(앞 기록은 흐리게)
  if (!m.meAlive) {
    const old = sideChat.ghostLog();
    if (old.length) {
      onChat(c, { meeting: true, messages: old, quiet: true, old: true });
      $('meeting-chat-list').append(el('li', { class: 'mc-item is-divider' }, el('span', { class: 'mc-text' }, '회의 시작')));
    }
  }
  renderCards();
  sync(c);
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tickTimer);
}

/** 재접속: fullState.meeting으로 회의 화면 복구 (투표 여부·내 표·건너뛰기·채팅·결과) */
export function restore(c, st) {
  onStart(c, { ...st.start, resumed: true });
  m.voted = new Set(st.votedIds ?? []);
  m.myVote = st.myVote ?? null;
  m.skipIds = new Set(st.skipIds ?? []);
  if (st.skipNeeded) m.skipNeeded = st.skipNeeded;
  m.sawPhase = true;
  if (st.chat?.length) onChat(c, { meeting: true, messages: st.chat.filter((x) => !sideChat.ghostLog().some((y) => y.id === x.id)), quiet: true });
  if (st.whistle) onWhistle(c, { ...st.whistle, quiet: true });
  renderCards();
  renderFoot();
  if (st.result) onResult(c, st.result);
}

export function onVoteStatus(_c, msg) {
  if (!m) return;
  const before = m.voted.size;
  m.voted = new Set(msg.votedIds ?? []);
  if (msg.denied) {
    if (msg.denied === 'already') ctx.toast('이미 투표했어요');
    else if (msg.denied !== 'phase') ctx.toast('투표할 수 없어요');
    if (!m.voted.has(ctx.state.you)) m.myVote = null;
  }
  if (m.voted.size > before && !msg.denied) sfx('voteIn');
  renderCards();
}

export function onResult(_c, msg) {
  if (!m) return;
  m.result = msg;
  m.selected = null;
  renderCards();
  renderFoot();
  clearTimeout(resultTimer);
  const chipsMs = Math.min(CHIPS_MS, (m.resultMs ?? 7000) * 0.4);
  resultTimer = setTimeout(showEject, chipsMs);
}

export function onChat(_c, msg) {
  if (!m) return;
  const list = $('meeting-chat-list');
  for (const x of msg.messages) {
    const mine = x.from?.id === ctx.state.you;
    const item = el('li', { class: `mc-item${x.channel === 'ghost' ? ' is-ghost' : ''}${mine ? ' is-mine' : ''}${msg.old ? ' is-old' : ''}` },
      el('span', { class: 'mc-dot', style: { background: colorHex(x.from?.color) } }),
      el('b', { class: 'mc-name' }, x.from?.name ?? ''),
      x.channel === 'ghost' ? el('span', { class: 'mc-tag' }, '유령') : null,
      el('span', { class: 'mc-text' }, x.text)); // textContent → 이스케이프
    list.append(item);
    if (!mine && !msg.quiet) sfx('chat');
  }
  while (list.children.length > 80) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
}

/** 범인 카드에 박힌 화살 + 튄 초록 피 + 흘러내리는 피 (그림은 코드에 고정된 SVG) */
const ARROW_SVG = '<svg viewBox="0 0 96 64" aria-hidden="true">'
  // 튄 피: 박힌 자리의 덩어리 + 화살 반대쪽(왼쪽 아래)으로 뻗은 줄기 + 방울
  + '<path class="arrow-splat" d="M24 46.5L9 55l.6-1.6zM23 43.2L6.5 45.6l.9-1.4zM26.5 47.5L19 60l-.4-1.7zM29 46l4.5 9-1.3-.6z"/>'
  + '<path class="arrow-splat" transform="translate(26 44) scale(1.35) translate(-22 -40)" d="M22 32.5c1.6 0 1.8 2.6 3.2 2.9 1.5.3 3.3-1.6 4.3-.5 1 1.1-1 2.7-.6 4.1.4 1.4 3.3 1.9 3 3.4-.3 1.5-3 .9-4 2.1-1 1.2.4 3.9-1 4.6-1.4.7-2.6-1.8-4.1-1.8s-2.4 2.6-3.9 2c-1.5-.6-.3-3.3-1.3-4.4-1-1.1-3.9-.6-4.2-2.1-.3-1.5 2.6-2.2 2.9-3.6.3-1.4-1.6-3.2-.6-4.2 1-1 2.9.9 4.3.4 1.4-.5 1.5-2.9 3-2.9z"/>'
  + '<circle class="arrow-splat" cx="13" cy="39.5" r="1.7"/><circle class="arrow-splat" cx="37" cy="36" r="1.2"/><circle class="arrow-splat" cx="12" cy="58" r="1.4"/><circle class="arrow-splat" cx="36.5" cy="54" r="1"/>'
  + '<ellipse class="arrow-hole" cx="26" cy="44" rx="3.4" ry="2.2" transform="rotate(-30 26 44)"/>'
  // 화살대(어두운 테두리 + 금속색 + 윗면 빛) · 깃 두 장 · 오늬
  + '<path class="arrow-shaft-edge" d="M27.5 43.1L92 6"/><path class="arrow-shaft" d="M27.5 43.1L92 6"/><path class="arrow-shaft-hi" d="M34 38.6L72 16.8"/>'
  + '<path class="arrow-vane" d="M73 17Q85 15.6 92.4 12.4L89.4 7.4z"/><path class="arrow-vane" d="M73 17Q79.4 7.8 86.6 2.4L89.4 7.4z"/>'
  + '<path class="arrow-vane-line" d="M78.5 15.4l2.4-4.2M83.5 13.8l2.2-3.8M78.6 10.6l1.6 2.6M83 6.6l1.6 2.6"/>'
  + '<path class="arrow-nock" d="M90.4 3.4l3.2 5.4"/>'
  + '</svg>';
// 저격당한 카드: 가운데 총알 구멍 + 사방으로 갈라진 금(정적 SVG, 색은 CSS currentColor)
const CRACK_SVG = '<svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="58" cy="28" r="4.5" fill="currentColor" stroke="none"/><circle cx="58" cy="28" r="7.5" stroke-width="1.4"/><path d="M58 28L30 8L18 3M58 28L24 34L6 44M58 28L46 56M58 28L84 52L96 58M58 28L88 18L99 12M58 28L66 2M38 20l-4 8M74 44l6-6M45 32l-3 9M70 15l9 2" stroke-width="1.3"/></g></svg>';
function crackEl() {
  const box = el('span', { class: 'mcard-crack', 'aria-label': '저격당함' });
  box.innerHTML = CRACK_SVG;
  return box;
}

function arrowEl() {
  const box = el('span', { class: 'mcard-arrow', 'aria-label': '휘슬블로어가 알려 준 범인' });
  box.innerHTML = ARROW_SVG;
  box.append(el('span', { class: 'blood-drip d1' }), el('span', { class: 'blood-drip d2' }), el('span', { class: 'blood-drip d3' }));
  return box;
}

/** 휘슬블로어: 투표가 시작될 때 나에게만 — 휘파람 + 휘슬 그림, 범인 카드에 초록 피 화살 */
export function onWhistle(_c, msg) {
  if (!m) return;
  m.whistle = { killerId: msg.killerId, victimId: msg.victimId };
  renderCards();
  if (msg.quiet) return;
  sfx('whistle');
  const killer = m.players.find((p) => p.id === msg.killerId);
  const pop = el('div', { class: 'whistle-pop', role: 'alert' },
    el('span', { class: 'whistle-pop-icon' }),
    el('p', { class: 'whistle-pop-title' }, '휘슬'),
    el('p', { class: 'whistle-pop-sub' }, '범인 ', el('b', {}, killer?.name ?? '?')));
  pop.querySelector('.whistle-pop-icon').innerHTML = iconSvg('roleWhistle');
  $('meeting-panel').append(pop);
  setTimeout(() => pop.classList.add('is-out'), 4200);
  setTimeout(() => pop.remove(), 4700);
}

/** 회의 중 능력 결과(본인에게만). 직업 ID 대신 결과 필드로 표시한다 */
export function onAbilityResult(_c, msg) {
  if (msg.ability === 'deduce') { ctx.toast('추리에 성공했습니다'); sfx('rolePop'); return; }
  const target = m?.players.find((p) => p.id === msg.targetId);
  if (msg.team) ctx.toast(`${target?.name ?? '대상'}: ${TEAM_LABEL[msg.team] ?? msg.team} 팀이에요`);
}

/** 능력 거부(회의 중 능력) */
export function onAbilityDenied(_c, msg) {
  if (!m) return false;
  m.snipePending = false;
  if (m.usedAbilities.has(msg.id)) m.usedAbilities.delete(msg.id);
  renderCards();
  return true;
}

/** 서버: 토론 건너뛰기 현황 { ids, needed } */
export function onDiscussSkip(_c, msg) {
  if (!m) return;
  const before = m.skipIds.size;
  m.skipIds = new Set(msg.ids ?? []);
  m.skipNeeded = msg.needed ?? m.skipNeeded;
  if (m.skipIds.size > before && !m.skipIds.has(ctx.state.you)) sfx('skipIn');
  else if (m.skipIds.size > before && m.skipIds.size >= m.skipNeeded) sfx('skipIn');
  renderCards();
  renderFoot();
}

function toggleDiscussSkip() {
  if (!m || !m.meAlive || ctx.state.phase !== PHASE.MEETING_DISCUSS) return;
  const on = !m.skipIds.has(ctx.state.you);
  if (!ctx.send(C2S.SKIP_DISCUSS, { on })) return;
  // 서버 응답(discussSkip) 전에 바로 반영 — 서버가 진실이고 곧 덮어쓴다
  if (on) m.skipIds.add(ctx.state.you); else m.skipIds.delete(ctx.state.you);
  sfx(on ? 'skipReq' : 'skipCancel');
  renderCards();
  renderFoot();
}

/** 페이즈 변화마다 game.render가 부른다 */
export function sync(c) {
  ctx = c;
  const phase = c.state.phase;
  const ov = $('meeting-overlay');
  if (!inMeeting(phase)) {
    if (m && !m.sawPhase) return; // 아직 회의 페이즈 전환을 받기 전
    if (!ov.classList.contains('hidden') && !ov.classList.contains('is-closing')) close(phase !== PHASE.PLAYING);
    return;
  }
  if (!m) return;
  m.sawPhase = true;
  if (phase !== m.lastPhase) {
    if (phase === PHASE.MEETING_VOTE && m.lastPhase !== null) sfx('voteStart'); // 투표 시작 (토론 시간 종료 또는 건너뛰기)
    if (phase === PHASE.MEETING_VOTE && m.lastPhase === null && m.discussMs === 0) sfx('voteStart');
    m.lastPhase = phase;
  }
  $('meeting-panel').dataset.phase = phase;
  renderCards();
  renderFoot();
}

/** 즉시/페이드로 닫기 */
// 회의 중 직업 목록(팀별 아이콘·이름·설명) — 누가 무슨 직업일 수 있는지 떠올리며 토론하게
function toggleRoles(open) {
  const box = $('meeting-roles');
  const next = open ?? box.classList.contains('hidden');
  if (next) {
    const fill = () => $('meeting-roles-body').replaceChildren(rolesList(fill));
    fill();
  }
  show(box, next);
  $('meeting-roles-btn').setAttribute('aria-expanded', String(next));
  sfx(next ? 'slideIn' : 'slideOut');
}

export function close(immediate = true) {
  const ov = $('meeting-overlay');
  if (!$('meeting-roles').classList.contains('hidden')) { show($('meeting-roles'), false); $('meeting-roles-btn').setAttribute('aria-expanded', 'false'); }
  clearTimeout(bannerTimer); clearTimeout(resultTimer); clearTimeout(closeTimer); clearTimeout(typeTimer);
  cancelAnimationFrame(raf);
  if (immediate) { show(ov, false); ov.classList.remove('is-closing'); m = null; return; }
  ov.classList.add('is-closing');
  closeTimer = setTimeout(() => { show(ov, false); ov.classList.remove('is-closing'); }, 360);
  m = null;
}

export const isOpen = () => !!m;

/* ───── 투표 ───── */

function canVoteNow() {
  return m && m.canVote && m.meAlive && ctx.state.phase === PHASE.MEETING_VOTE && !m.myVote && !m.result;
}

function select(target) {
  if (!canVoteNow()) return;
  m.selected = m.selected === target ? null : target;
  sfx(m.selected ? 'select' : 'unselect');
  renderCards();
  renderFoot();
}

function cancelSelect() {
  if (!m?.selected) return;
  m.selected = null;
  sfx('unselect');
  renderCards();
  renderFoot();
}

function confirmVote() {
  if (!canVoteNow() || !m.selected) return;
  if (!ctx.send(C2S.VOTE, { target: m.selected })) return;
  m.myVote = m.selected;
  m.selected = null;
  sfx('vote');
  renderCards();
  renderFoot();
}

function useMeetingAbility(a, targetId) {
  if (!m || m.usedAbilities.has(a.id)) return;
  m.usedAbilities.add(a.id);
  ctx.send(C2S.USE_ABILITY, { id: a.id, targetId });
  sfx('ability');
  renderCards();
}

function meetingAbilities() {
  return (ctx.state.role?.abilities ?? []).filter((a) => a.target === 'anyAlivePlayer' && (a.phases ?? []).includes('meeting') && !a.guessRoles);
}

/* ───── 저격(능력 속성 guessRoles — 투표 시간에 아래 [저격] → 카드 → 직업 목록) ───── */

const snipeAbility = () => (ctx.state.role?.abilities ?? []).find((a) => a.guessRoles);
function snipeLeft() {
  const a = snipeAbility();
  return a ? (m.abilityUses?.[a.id] ?? a.uses ?? 0) : 0;
}
const canSnipeNow = () => !!m && !!snipeAbility() && m.meAlive && !m.result && ctx.state.phase === PHASE.MEETING_VOTE && !m.snipePending && !m.snipedNow && snipeLeft() > 0; // 회의마다 한 발

function toggleSnipe() {
  if (!canSnipeNow()) return;
  m.sniping = !m.sniping;
  m.snipeTarget = null;
  m.selected = null;
  sfx(m.sniping ? 'select' : 'unselect');
  renderCards();
}

function pickSnipe(id) {
  m.snipeTarget = id;
  sfx('select');
  renderCards();
}

function fireSnipe(roleId) {
  const a = snipeAbility();
  if (!a || !m.snipeTarget || !canSnipeNow()) return;
  m.snipePending = true;
  ctx.send(C2S.USE_ABILITY, { id: a.id, targetId: m.snipeTarget, guess: roleId });
  m.sniping = false; m.snipeTarget = null;
  renderCards();
}

function renderSnipe() {
  const btn = $('snipe-btn');
  const has = !!snipeAbility() && m.meAlive && !m.result && ctx.state.phase === PHASE.MEETING_VOTE;
  show(btn, has);
  if (has) {
    const left = snipeLeft();
    const a = snipeAbility();
    btn.disabled = !canSnipeNow();
    btn.classList.toggle('is-on', m.sniping);
    btn.setAttribute('aria-pressed', String(m.sniping));
    btn.setAttribute('aria-label', `저격 (총알 ${left}발)`);
    const bullets = $('snipe-bullets');
    const key = `${left}/${a.uses}`;
    if (bullets.dataset.k !== key) {
      bullets.dataset.k = key;
      bullets.replaceChildren(...Array.from({ length: a.uses ?? 0 }, (_, i) => {
        const b = el('span', { class: i < left ? 'snipe-bullet' : 'snipe-bullet is-spent' });
        b.innerHTML = iconSvg('bullet');
        return b;
      }));
    }
  }
  const pick = $('snipe-pick');
  const target = m.snipeTarget ? m.players.find((p) => p.id === m.snipeTarget) : null;
  show(pick, !!target && m.sniping);
  if (target && m.sniping) {
    $('snipe-pick-title').textContent = `${target.name}의 직업은?`;
    const list = $('snipe-pick-list');
    const key = target.id;
    if (list.dataset.k !== key) {
      list.dataset.k = key;
      list.replaceChildren(...(m.guessRoles ?? []).map((r) => {
        const b = el('button', { type: 'button', class: 'btn btn-secondary snipe-role', 'data-quiet': true, onclick: () => fireSnipe(r.id) });
        const ic = el('span', { class: 'snipe-role-icon', style: { color: teamColor(r.team) } });
        ic.innerHTML = iconSvg(r.iconId ?? 'roleCitizen');
        b.append(ic, el('span', {}, r.name));
        return b;
      }));
    }
  } else $('snipe-pick-list').dataset.k = '';
}

/** 서버(모두에게): 저격 결과 { ok, deadId } — 맞으면 카드에 총알 자국, 틀리면 "저격수가 저격에 실패했습니다..." */
export function onSnipe(c, msg) {
  if (!m) return;
  const dead = m.players.find((p) => p.id === msg.deadId);
  if (dead) dead.alive = false;
  if (msg.deadId === c.state.you) m.meAlive = false;
  if (m.snipePending) {
    m.snipePending = false;
    const a = snipeAbility();
    if (a) m.abilityUses[a.id] = Math.max(0, snipeLeft() - 1);
    m.snipedNow = true;
  }
  if (msg.ok) m.sniped.set(msg.deadId, true);
  m.voted.delete(msg.deadId);
  sfx('gunshot', { volume: 0.8 });
  const text = msg.ok ? `${dead?.name ?? '누군가'}님이 저격당했습니다.` : '저격수가 저격에 실패했습니다...';
  $('meeting-chat-list').append(el('li', { class: 'mc-item is-system' }, el('span', { class: 'mc-text' }, text)));
  const pop = el('div', { class: `snipe-pop${msg.ok ? '' : ' is-fail'}`, role: 'alert' }, el('p', { class: 'snipe-pop-title' }, text));
  $('meeting-panel').append(pop);
  setTimeout(() => pop.classList.add('is-out'), 2600);
  setTimeout(() => pop.remove(), 3100);
  if (!m.meAlive) { m.sniping = false; m.snipeTarget = null; m.selected = null; }
  renderCards();
}

/* ───── 그리기 ───── */

function renderCards() {
  if (!m) return;
  const you = ctx.state.you;
  const phase = ctx.state.phase;
  const voting = canVoteNow();
  const r = m.result;
  // 결과: 대상별 투표자(voteMap이 있으면 색 칩, 익명이면 개수만)
  const votersOf = new Map();
  if (r?.voteMap) for (const [voter, target] of Object.entries(r.voteMap)) {
    if (!votersOf.has(target)) votersOf.set(target, []);
    votersOf.get(target).push(voter);
  }
  const colorOf = (id) => m.players.find((p) => p.id === id)?.color;
  const chips = (target) => {
    if (!r) return null;
    const n = target === 'skip' ? r.skip : r.tally?.[target] ?? 0;
    if (!n) return null;
    const ids = votersOf.get(target);
    if (ids) return el('div', { class: 'vote-chips' }, ids.map((id) => el('span', { class: 'vote-chip', style: { background: colorHex(colorOf(id)) }, title: m.players.find((p) => p.id === id)?.name ?? '' })));
    return el('div', { class: 'vote-chips' }, el('span', { class: 'vote-count num' }, `${n}표`));
  };
  const abilities = m.meAlive && phase !== PHASE.MEETING_RESULT ? meetingAbilities() : [];
  // 카드 등장 연출은 회의마다 처음 한 번만 — 표·선택이 바뀔 때마다 다시 그리면 격자 전체가 사라졌다 나타나 깜빡였다
  const enter = !m.cardsShown;
  m.cardsShown = true;

  const cards = m.players.map((p, i) => {
    const isYou = p.id === you;
    const cls = ['meeting-card'];
    if (!p.alive) cls.push('is-dead');
    if (isYou) cls.push('is-you');
    if (m.selected === p.id) cls.push('is-selected');
    if (m.myVote === p.id) cls.push('is-my-vote');
    if (r?.ejectedId === p.id) cls.push('is-ejected');
    if (p.lover) cls.push('is-lover');
    const whistled = m.whistle?.killerId === p.id;
    if (whistled) cls.push('is-whistled');
    const snipeable = m.sniping && p.alive && !isYou && p.role?.team !== 'mafia';
    if ((voting && p.alive && !m.sniping) || snipeable) cls.push('is-pickable');
    if (snipeable) cls.push('is-snipe-pickable');
    if (m.snipeTarget === p.id) cls.push('is-snipe-target');
    if (m.sniped.has(p.id)) cls.push('is-sniped');
    if (!enter) cls.push('is-settled');
    const badges = el('div', { class: 'mcard-badges' });
    if (m.voted.has(p.id) && !r) badges.append(el('span', { class: 'mcard-voted', 'aria-label': '투표함' }));
    if (p.id === m.callerId) badges.append(el('span', { class: 'mcard-caller', title: '소집자' }));
    if (phase === PHASE.MEETING_DISCUSS && m.skipIds.has(p.id)) badges.append(el('span', { class: 'mcard-skip', title: '토론 건너뛰기' }));
    if (p.mark) badges.append(el('span', { class: 'mcard-mark', title: '군기 — 이번 회의 채팅 금지' }));
    if (p.lover) badges.append(el('span', { class: 'mcard-lover', title: '내 연인' }));
    for (const b of badges.children) {
      b.innerHTML = iconSvg(b.classList.contains('mcard-voted') ? 'check' : b.classList.contains('mcard-skip') ? 'skip' : b.classList.contains('mcard-mark') ? 'whistle' : b.classList.contains('mcard-lover') ? 'heart' : (m.kind === 'report' ? 'report' : 'alarm'));
    }
    const abilityBtns = p.alive && !isYou ? abilities.map((a) => {
      const left = a.uses === null || a.uses === undefined ? Infinity : (m.abilityUses?.[a.id] ?? a.uses);
      const used = m.usedAbilities.has(a.id) || left <= 0;
      return el('button', {
        type: 'button', class: 'btn btn-secondary btn-sm mcard-ability', disabled: used, 'data-quiet': true,
        onclick: (e) => { e.stopPropagation(); useMeetingAbility(a, p.id); },
      }, a.label);
    }) : [];
    const card = el('button', {
      type: 'button', class: cls.join(' '), disabled: m.sniping ? !snipeable : !(voting && p.alive),
      style: enter ? { animationDelay: `${Math.min(i, 12) * 30}ms` } : {},
      'aria-label': `${p.name}${p.alive ? '' : ' (사망)'}`,
      onclick: () => (m.sniping ? pickSnipe(p.id) : select(p.id)),
    },
    el('div', { class: 'mcard-avatar' }, characterCanvas(p.color, 40), p.alive ? null : el('span', { class: 'mcard-x', 'aria-hidden': 'true' })),
    el('div', { class: 'mcard-text' },
      el('span', { class: 'mcard-name', style: p.lover ? { color: 'var(--lover)' } : p.role && p.role.team !== 'citizen' ? { color: teamColor(p.role.team) } : {} }, p.name, isYou ? el('small', {}, ' (나)') : null),
      el('span', { class: 'mcard-sub' }, !p.alive ? '사망' : p.role && !isYou ? p.role.name : isYou && p.role ? p.role.name : '')),
    badges,
    chips(p.id),
    whistled ? arrowEl() : null,
    m.sniped.has(p.id) ? crackEl() : null);
    // 고르면 카드에서 떠오르는 말풍선: "OO에게 투표할까요?" + 초록 [투표] / 빨강 [취소] (다른 카드 위에 겹쳐 뜬다)
    const askBtn = (kind, label, icon, fn) => {
      const btn = el('button', { type: 'button', class: `vote-ask-btn is-${kind}`, 'data-quiet': true, 'aria-label': `${p.name} ${label}`, title: label, onclick: (e) => { e.stopPropagation(); fn(); } });
      btn.innerHTML = iconSvg(icon);
      btn.append(el('span', { class: 'vote-ask-label' }, label));
      return btn;
    };
    const askFresh = m.askShown !== p.id;
    if (voting && m.selected === p.id) m.askShown = p.id;
    const ask = voting && !m.sniping && m.selected === p.id ? el('div', { class: askFresh ? 'vote-ask' : 'vote-ask is-settled', role: 'group', 'aria-label': `${p.name}에게 투표할까요?` },
      el('p', { class: 'vote-ask-q' }, el('b', {}, p.name), '에게 투표할까요?'),
      el('div', { class: 'vote-ask-btns' }, askBtn('yes', '투표', 'check', confirmVote), askBtn('no', '취소', 'close', cancelSelect))) : null;
    if (abilityBtns.length || ask) return el('div', { class: 'mcard-wrap' }, card, ask, abilityBtns.length ? el('div', { class: 'mcard-actions' }, abilityBtns) : null);
    return card;
  });
  if (!voting || !m.selected) m.askShown = null;
  $('meeting-cards').replaceChildren(...cards);
  renderSnipe();
  // 건너뛰기 칩
  const skipBox = $('meeting-skip-chips');
  skipBox.replaceChildren(...(r ? [chips('skip') ?? el('span', { class: 'hint' }, '없음')].filter(Boolean) : []));
  show($('meeting-skip-row'), !!r);
}

function renderFoot() {
  if (!m) return;
  const phase = ctx.state.phase;
  const hint = $('meeting-hint');
  const skip = $('vote-skip'), conf = $('vote-confirm');
  const voting = canVoteNow();
  // 사람 투표는 카드 옆 확인으로, 건너뛰기만 여기서 확정
  show(skip, voting); show(conf, voting && m.selected === 'skip');
  skip.classList.toggle('is-on', m.selected === 'skip');
  skip.textContent = m.selected === 'skip' ? '취소' : '건너뛰기';
  conf.disabled = m.selected !== 'skip';
  conf.textContent = '건너뛰기로 투표';
  let text = '';
  if (!m.meAlive) text = '';
  else if (m.muted) text = '군기 · 이번 회의 발언 불가';
  else if (m.result) text = '';
  else if (phase === PHASE.MEETING_DISCUSS) text = '';
  else if (m.myVote) text = m.myVote === 'skip' ? '건너뛰기 투표 완료' : `${m.players.find((p) => p.id === m.myVote)?.name ?? ''}에게 투표 완료`;
  else if (phase === PHASE.MEETING_VOTE) text = '';
  hint.textContent = text;
  const ds = $('discuss-skip');
  const discussing = phase === PHASE.MEETING_DISCUSS && m.meAlive && !m.result;
  show(ds, discussing);
  if (discussing) {
    const mine = m.skipIds.has(ctx.state.you);
    ds.classList.toggle('is-on', mine);
    ds.setAttribute('aria-pressed', String(mine));
    const txt = `${mine ? '건너뛰기 취소' : '토론 건너뛰기'} ${m.skipIds.size}/${m.skipNeeded}`;
    if (ds.textContent !== txt) ds.textContent = txt;
  }
  const label = { [PHASE.MEETING_DISCUSS]: '토론', [PHASE.MEETING_VOTE]: '투표', [PHASE.MEETING_RESULT]: '결과' }[phase] ?? '';
  $('meeting-phase').textContent = label;
}

function tickTimer() {
  if (!m) return;
  raf = requestAnimationFrame(tickTimer);
  const { phase, phaseInfo } = ctx.state;
  const total = phase === PHASE.MEETING_DISCUSS ? m.discussMs : phase === PHASE.MEETING_VOTE ? m.voteMs : m.resultMs;
  const left = phaseInfo?.endsAt ? Math.max(0, phaseInfo.endsAt - ctx.serverNow()) : 0;
  const sec = String(Math.ceil(left / 1000));
  const t = $('meeting-timer');
  if (t.textContent !== sec) {
    t.textContent = sec;
    if (phase === PHASE.MEETING_VOTE && left > 0 && left <= 5000 && !m.myVote && m.meAlive) sfx('tick');
  }
  $('meeting-timebar').style.width = `${total ? Math.min(100, (left / total) * 100) : 0}%`;
  $('meeting-panel').classList.toggle('is-urgent', phase === PHASE.MEETING_VOTE && left <= 5000);
}

/* ───── 추방 연출 ───── */

/**
 * 타자 연출. 줄마다 [요소, 조각들] — 전체 문장을 미리 자리 잡아 두고(안 보이는 나머지) 한 글자씩 드러낸다.
 * 그래서 가운데 정렬된 글자가 타이핑 중에 옆으로 밀리지 않는다. 공백은 소리 없이 지나간다.
 */
function typeLines(rows, delay) {
  clearTimeout(typeTimer);
  const steps = []; // { shown, rest, full, upto, wait }
  rows.forEach(([elm, parts], li) => {
    const full = parts.join('');
    const shown = el('span'), rest = el('span', { class: 'type-rest' });
    rest.textContent = full;
    elm.replaceChildren(shown, rest);
    elm.classList.toggle('is-empty', !full);
    let at = 0;
    parts.forEach((part, pi) => {
      for (const ch of part) {
        at++;
        const wait = steps.length === 0 ? delay : (pi > 0 && at === parts.slice(0, pi).join('').length + 1) ? TYPE_BEAT_MS : (li > 0 && at === 1) ? TYPE_LINE_MS : TYPE_MS;
        steps.push({ shown, rest, full, upto: at, wait, ch });
      }
    });
  });
  let i = 0;
  const next = () => {
    const s = steps[i++];
    if (!s) return;
    s.shown.textContent = s.full.slice(0, s.upto);
    s.rest.textContent = s.full.slice(s.upto);
    if (s.ch.trim()) sfx('type');
    if (steps[i]) typeTimer = setTimeout(next, steps[i].wait);
  };
  if (steps.length) typeTimer = setTimeout(next, steps[0].wait);
}

/** 받침 있으면 '은', 없으면 '는'. 끝이 숫자·영문이면 읽는 소리로(1=일 → 은, 2=이 → 는, L=엘 → 은) */
function josaEun(word) {
  const w = String(word ?? '').trim();
  const last = w.slice(-1);
  const c = last.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0 ? '은' : '는';
  if (/[013678]/.test(last)) return '은'; // 영(십·백)·일·삼·육·칠·팔
  if (/[lmnr]/i.test(last)) return '은'; // 엘·엠·엔·알
  return '는';
}

function showEject() {
  if (!m?.result) return;
  const r = m.result;
  const box = $('meeting-result');
  const ejected = r.ejectedId ? m.players.find((p) => p.id === r.ejectedId) : null;
  const stage = $('eject-stage');
  stage.replaceChildren();
  if (ejected) stage.append(el('div', { class: 'eject-body' }, characterCanvas(ejected.color, 72)));
  const title = $('eject-title'), sub = $('eject-sub');
  const leftLine = typeof r.mafiaLeft === 'number' ? `마피아가 ${r.mafiaLeft}명 남았습니다.` : '';
  sub.style.color = 'var(--text-2)';
  // 각 줄 = 쉼으로 나뉜 조각들. 이름은 사용자 텍스트라 textContent로만 들어간다(typeLines)
  let lines;
  if (ejected) {
    const who = `${ejected.name}${josaEun(ejected.name)}`;
    if (typeof r.ejectedRoleName === 'string' && r.ejectedRoleName) {
      const n = r.ejectedRoleName;
      lines = [[`${who} ${n}`, josaEun(n) === '은' ? '이었습니다.' : '였습니다.'], leftLine ? [leftLine] : []];
    } else if (typeof r.ejectedMafia === 'boolean') {
      lines = [r.ejectedMafia ? [`${who} 마피아`, '였습니다.'] : [`${who} 마피아가`, ' 아니었습니다.'], leftLine ? [leftLine] : []];
    } else {
      lines = [[who, ' 우주로 추방되었습니다.'], []];
    }
    sfx('eject');
  } else if (r.immune) {
    lines = [[`${r.immune.roleName}${josaEun(r.immune.roleName)}`, ' 추방되지 않았습니다.'], leftLine ? [leftLine] : []];
    sfx('noEject');
  } else {
    const why = REASON_TEXT[r.reason] ?? '';
    lines = [['아무도 추방되지 않았습니다.'], why ? [why] : []];
    sfx('noEject');
  }
  typeLines([[title, lines[0]], [sub, lines[1]]], ejected ? 900 : 250);
  box.classList.toggle('has-body', !!ejected);
  show(box, false);
  void box.offsetWidth;
  show(box, true);
}
