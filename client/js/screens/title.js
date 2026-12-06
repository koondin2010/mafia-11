// 타이틀: 좌측 로고/설명, 우측 닉네임 + 방 만들기 + 4칸 코드 입장.
import { C2S, LIMITS } from '/shared/constants.js';
import { themeSummary } from '/shared/theme.js';
import { $, el, show } from '../dom.js';

const NAME_KEY = 'mafia11.name';
const len = (s) => [...s].length;
let boxes = [];
let inviteCode = '';

function setError(field, text) {
  $(`${field}-error`).textContent = text ?? '';
  if (field === 'name') $('name-input').classList.toggle('is-error', !!text);
  else boxes.forEach((b) => b.classList.toggle('is-error', !!text));
}

/** 서버 에러를 알맞은 필드 아래에 표시 */
let keepMessage = false;
export function showMessage(text, code) {
  if (code === 'RESUME') keepMessage = true; // 재접속 실패 안내는 화면 전환 뒤에도 남긴다
  const nameCodes = ['INVALID_NAME'];
  setError(nameCodes.includes(code) ? 'name' : 'code', text);
}

function readName() {
  const name = $('name-input').value.trim();
  if (len(name) < LIMITS.NAME_MIN || len(name) > LIMITS.NAME_MAX) {
    setError('name', `${LIMITS.NAME_MIN}~${LIMITS.NAME_MAX}자로 입력해 주세요.`);
    $('name-input').focus();
    return null;
  }
  setError('name', '');
  localStorage.setItem(NAME_KEY, name);
  return name;
}

const readCode = () => boxes.map((b) => b.value).join('');

function setupCodeBoxes(onComplete) {
  boxes = [...document.querySelectorAll('.code-box')];
  boxes.forEach((box, i) => {
    box.addEventListener('input', () => {
      const chars = box.value.toUpperCase().replace(/[^A-Z]/g, '');
      // 붙여넣기 등으로 여러 글자가 들어오면 뒤 칸으로 분배
      [...chars].slice(0, boxes.length - i).forEach((c, k) => { boxes[i + k].value = c; });
      if (!chars) box.value = '';
      const next = Math.min(i + Math.max(chars.length, 0), boxes.length - 1);
      if (chars) boxes[next].focus();
      setError('code', '');
      if (readCode().length === LIMITS.ROOM_CODE_LENGTH && chars) onComplete?.();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !box.value && i > 0) { boxes[i - 1].focus(); boxes[i - 1].value = ''; e.preventDefault(); }
      else if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
      else if (e.key === 'ArrowRight' && i < boxes.length - 1) boxes[i + 1].focus();
      else if (e.key === 'Enter') $('btn-join').click();
    });
    box.addEventListener('focus', () => box.select());
  });
}

export function init(ctx) {
  ctxRef = ctx;
  $('btn-rooms-refresh').addEventListener('click', refreshRooms);
  $('title-theme').textContent = themeSummary();
  $('name-input').value = localStorage.getItem(NAME_KEY) ?? '';
  $('title-form').addEventListener('submit', (e) => e.preventDefault());

  $('btn-create').addEventListener('click', () => {
    const name = readName();
    if (name) ctx.send(C2S.CREATE_ROOM, { name, token: ctx.token(), account: ctx.account() });
  });

  setupCodeBoxes();
  $('btn-join').addEventListener('click', () => {
    const name = readName();
    if (!name) return;
    const code = readCode();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) {
      setError('code', `영문 ${LIMITS.ROOM_CODE_LENGTH}자리를 입력해 주세요.`);
      boxes[Math.min(code.length, boxes.length - 1)].focus();
      return;
    }
    setError('code', '');
    ctx.send(C2S.JOIN_ROOM, { name, code, token: ctx.token(), account: ctx.account() });
  });
  // 초대 링크(?room=ABCD): 코드를 채워 두고 닉네임만 넣으면 바로 입장
  const invited = String(new URLSearchParams(location.search).get('room') ?? '').toUpperCase();
  if (new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(invited)) {
    inviteCode = invited;
    [...invited].forEach((c, i) => { boxes[i].value = c; });
    const note = $('invite-note');
    note.textContent = `초대받은 방 ${invited} · 닉네임을 넣고 입장하세요`;
    show(note, true);
    $('btn-join').classList.replace('btn-secondary', 'btn-primary');
    $('btn-create').classList.replace('btn-primary', 'btn-secondary'); // 초대받았으면 입장이 주 동작
  }
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') (inviteCode ? $('btn-join') : $('btn-create')).click(); });
  $('name-input').addEventListener('input', () => setError('name', ''));
}

/* ───── 열린 방 목록: 코드를 치지 않고 골라서 입장 ───── */

let ctxRef = null;
let pollTimer = 0;
const POLL_MS = 3000;

async function refreshRooms() {
  const list = $('room-list');
  let rooms = [];
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    rooms = (await res.json()).rooms ?? [];
  } catch {
    list.replaceChildren(el('li', { class: 'room-empty' }, '목록을 불러오지 못했어요'));
    return;
  }
  if (!rooms.length) {
    list.replaceChildren(el('li', { class: 'room-empty' }, '지금 열린 방이 없어요. 방을 만들어 보세요'));
    return;
  }
  list.replaceChildren(...rooms.map((r) => el('li', {},
    el('button', {
      type: 'button', class: 'room-item', disabled: !r.joinable,
      onclick: () => joinListed(r.code),
    },
    el('span', { class: 'room-item-code num' }, r.code),
    el('span', { class: 'room-item-host' }, `${r.host}의 방`),
    el('span', { class: 'room-item-count num' }, `${r.players}/${r.max}`),
    el('span', { class: 'room-item-state' }, r.playing ? '게임 중' : r.locked ? '잠김' : r.joinable ? '입장' : '가득 참')))));
}

function joinListed(code) {
  const name = readName();
  if (!name) return;
  ctxRef.send(C2S.JOIN_ROOM, { name, code, token: ctxRef.token(), account: ctxRef.account() });
}

export function enter() {
  if (!keepMessage) { setError('name', ''); setError('code', ''); }
  keepMessage = false;
  if (inviteCode) setTimeout(() => $('name-input').focus(), 50);
  refreshRooms();
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (!document.hidden) refreshRooms(); }, POLL_MS);
}

export function leave() {
  clearInterval(pollTimer);
}
