// 타이틀: 좌측 로고/설명, 우측 닉네임 + 방 만들기 + 4칸 코드 입장.
import { C2S, LIMITS } from '/shared/constants.js';
import { themeSummary } from '/shared/theme.js';
import { $ } from '../dom.js';

const NAME_KEY = 'mafia11.name';
const len = (s) => [...s].length;
let boxes = [];

function setError(field, text) {
  $(`${field}-error`).textContent = text ?? '';
  if (field === 'name') $('name-input').classList.toggle('is-error', !!text);
  else boxes.forEach((b) => b.classList.toggle('is-error', !!text));
}

/** 서버 에러를 알맞은 필드 아래에 표시 */
export function showMessage(text, code) {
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
  $('title-theme').textContent = themeSummary();
  $('name-input').value = localStorage.getItem(NAME_KEY) ?? '';
  $('title-form').addEventListener('submit', (e) => e.preventDefault());

  $('btn-create').addEventListener('click', () => {
    const name = readName();
    if (name) ctx.send(C2S.CREATE_ROOM, { name, token: ctx.token() });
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
    ctx.send(C2S.JOIN_ROOM, { name, code, token: ctx.token() });
  });
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-create').click(); });
  $('name-input').addEventListener('input', () => setError('name', ''));
}

export function enter() {
  setError('name', '');
  setError('code', '');
}
