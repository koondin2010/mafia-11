// 타이틀/로비 화면: 닉네임, 방 만들기, 방 코드로 입장.
import { C2S, LIMITS } from '/shared/constants.js';
import { themeSummary } from '/shared/theme.js';
import { $ } from '../dom.js';

const NAME_KEY = 'mafia11.name';
const len = (s) => [...s].length;

export function showMessage(text) {
  $('title-msg').textContent = text ?? '';
}

function readName() {
  const name = $('name-input').value.trim();
  if (len(name) < LIMITS.NAME_MIN || len(name) > LIMITS.NAME_MAX) {
    showMessage(`닉네임은 ${LIMITS.NAME_MIN}~${LIMITS.NAME_MAX}자로 입력해 주세요.`);
    $('name-input').focus();
    return null;
  }
  localStorage.setItem(NAME_KEY, name);
  return name;
}

export function init(ctx) {
  $('title-theme').textContent = themeSummary();
  $('name-input').value = localStorage.getItem(NAME_KEY) ?? '';

  $('btn-create').addEventListener('click', () => {
    const name = readName();
    if (!name) return;
    showMessage('');
    ctx.send(C2S.CREATE_ROOM, { name, token: ctx.token() });
  });

  const join = () => {
    const name = readName();
    if (!name) return;
    const code = $('code-input').value.trim().toUpperCase();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) {
      showMessage(`방 코드는 영문 대문자 ${LIMITS.ROOM_CODE_LENGTH}자리예요.`);
      $('code-input').focus();
      return;
    }
    showMessage('');
    ctx.send(C2S.JOIN_ROOM, { name, code, token: ctx.token() });
  };
  $('btn-join').addEventListener('click', join);
  $('code-input').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
  });
  $('code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-create').click(); });
}

export function enter() {
  showMessage('');
}
