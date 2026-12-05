// 게임 중 채팅 — 유령끼리(channel 'ghost', 회의 채팅과 하나로 이어지는 기록) · 배 속(channel 'belly', 아옵과 삼켜진 사람만).
// 보낼 채널은 서버가 내 상태로 정한다(유령 → ghost, 배 속 무리 → belly). 여기서는 보여 주기만 한다.
//   · 버튼 옆 빨간 숫자 = 패널을 닫아 둔 동안 온 안 읽은 메시지 수
//   · 패널은 반투명 판(뒤 게임 화면이 비친다). 회의 채팅과 같은 줄 모양(mc-item)
// ★ 사용자 글은 textContent로만 넣는다.
import { C2S, LIMITS, PHASE } from '/shared/constants.js';
import { $, el, show } from './dom.js';
import { colorHex } from './render/character.js';
import { sfx } from './sound.js';

const KEEP = 80;
let ctx = null;
let open = false;
let unread = 0;
let mode = null; // 'ghost' | 'belly' | null
const logs = { ghost: [], belly: [] };

export function init(c) {
  ctx = c;
  $('btn-side-chat').addEventListener('click', () => setOpen(!open));
  $('btn-side-chat-close').addEventListener('click', () => setOpen(false));
  $('side-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('side-chat-input');
    const text = input.value.trim();
    if (!text) return;
    if (ctx.send(C2S.CHAT, { text: text.slice(0, LIMITS.CHAT_MAX) })) { input.value = ''; sfx('send'); }
  });
  // 입력 중 키가 게임 이동·단축키로 새지 않게
  $('side-chat').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { setOpen(false); $('side-chat-input').blur(); }
  });
  $('side-chat').addEventListener('keyup', (e) => e.stopPropagation());
}

function setOpen(on) {
  open = !!on && !!mode;
  show($('side-chat'), open);
  $('btn-side-chat').setAttribute('aria-expanded', String(open));
  $('screen-game').classList.toggle('side-chat-open', open); // 낮은 화면(폰)에서는 미션 목록과 겹치지 않게 목록을 잠시 숨긴다
  if (open) { unread = 0; renderBadge(); renderList(); $('side-chat-input').focus({ preventScroll: true }); }
}

function renderBadge() {
  const b = $('side-chat-badge');
  b.textContent = unread > 99 ? '99+' : String(unread);
  show(b, unread > 0 && !open);
}

function item(x, { old = false } = {}) {
  const mine = x.from?.id === ctx.state.you;
  return el('li', { class: `mc-item${x.channel === 'ghost' ? ' is-ghost' : ''}${x.channel === 'belly' ? ' is-belly' : ''}${mine ? ' is-mine' : ''}${old ? ' is-old' : ''}` },
    el('span', { class: 'mc-dot', style: { background: colorHex(x.from?.color) } }),
    el('b', { class: 'mc-name' }, x.from?.name ?? ''),
    el('span', { class: 'mc-text' }, x.text));
}

function renderList() {
  const list = $('side-chat-list');
  list.replaceChildren(...(logs[mode] ?? []).map((x) => item(x)));
  list.scrollTop = list.scrollHeight;
}

/** 서버 CHAT_MSG (channel ghost|belly). 회의 중 유령 말도 여기로 함께 쌓는다(기록이 이어진다) */
export function onChat(_c, msg) {
  const ch = msg.channel;
  if (ch !== 'ghost' && ch !== 'belly') return;
  const log = logs[ch];
  for (const x of msg.messages) {
    if (log.some((y) => y.id === x.id)) continue;
    log.push(x);
    if (msg.meeting || msg.quiet) continue;
    const mine = x.from?.id === ctx.state.you;
    if (ch === mode && open) {
      $('side-chat-list').append(item(x));
      $('side-chat-list').scrollTop = $('side-chat-list').scrollHeight;
    } else if (!mine) unread += 1;
    if (!mine) sfx('chat');
  }
  while (log.length > KEEP) log.shift();
  renderBadge();
}

/** 재접속: fullState의 ghostChat / bellyChat */
export function restore(st) {
  logs.ghost = [...(st.ghostChat ?? [])];
  logs.belly = [...(st.bellyChat ?? [])];
  if (open) renderList();
}

/** 유령 기록(회의 화면이 이어서 보여 줄 때) */
export const ghostLog = () => logs.ghost.slice(-30);

/** 새 게임: 기록 비움 */
export function reset() {
  logs.ghost = []; logs.belly = [];
  unread = 0; mode = null;
  setOpen(false);
  update({ phase: null });
}

/** 매 프레임(game.js): 지금 쓸 수 있는 채팅 — 배 속이 먼저, 아니면 유령 */
export function update({ phase, alive, eaten, belly }) {
  const next = phase === PHASE.PLAYING ? (eaten || belly > 0 ? 'belly' : alive === false ? 'ghost' : null) : null;
  if (next === mode) return;
  const prev = mode;
  mode = next;
  if (prev === 'belly' && next !== 'belly') logs.belly = []; // 배 속 채팅은 매번 새로(소화·탈출)
  if (next === 'belly' && prev !== 'belly') unread = logs.belly.filter((x) => x.from?.id !== ctx.state.you).length;
  if (next === 'ghost' && prev !== 'ghost') unread = 0;
  const btn = $('btn-side-chat');
  show(btn, !!mode);
  btn.classList.toggle('is-belly', mode === 'belly');
  const label = mode === 'belly' ? '배 속 채팅' : '유령 채팅';
  btn.setAttribute('aria-label', label);
  $('side-chat').setAttribute('aria-label', label);
  $('side-chat').classList.toggle('is-belly', mode === 'belly');
  $('side-chat-title').textContent = label;
  $('side-chat-note').textContent = mode === 'belly' ? '아옵과 배 속 사람만 보여요 · 회의가 열리면 사라져요' : '유령끼리만 보여요 · 회의 채팅과 이어져요';
  $('side-chat-input').placeholder = mode === 'belly' ? '배 속에서 말하기' : '유령끼리 말하기';
  if (!mode) setOpen(false);
  else if (open) renderList();
  renderBadge();
}
