// 대기실: 참가자 목록, 색상, 준비/시작, 방장 설정 패널, 채팅.
import { C2S, COLORS, LIMITS, SETTINGS_SCHEMA } from '/shared/constants.js';
import { themeSummary } from '/shared/theme.js';
import { $, el, show } from '../dom.js';
import { characterCanvas, colorHex } from '../character.js';

const inputs = {}; // 설정 key → { row, input, value }
let lastChatSent = 0;

function isHost(state) {
  return state.room?.hostId === state.you;
}

function formatValue(key, v) {
  const s = SETTINGS_SCHEMA[key];
  if (key === 'mafiaCount' && v === 0) return '자동';
  if (s.type === 'enum') return s.options.find((o) => o.value === v)?.label ?? v;
  if (s.type === 'bool') return v ? '켜짐' : '꺼짐';
  return `${v}${s.unit ?? ''}`;
}

/* ───── 설정 패널 (스키마로 자동 생성) ───── */

function buildSettingsForm(ctx) {
  const form = $('settings-form');
  for (const [key, s] of Object.entries(SETTINGS_SCHEMA)) {
    const value = el('span', { class: 'value' });
    let input;
    const sendValue = (v) => ctx.send(C2S.SET_SETTINGS, { settings: { [key]: v } });
    if (s.type === 'int' || s.type === 'float') {
      input = el('input', { type: 'range', min: s.min, max: s.max, step: s.step, id: `set-${key}` });
      input.addEventListener('input', () => { value.textContent = formatValue(key, Number(input.value)); });
      input.addEventListener('change', () => sendValue(Number(input.value)));
    } else if (s.type === 'enum') {
      input = el('select', { id: `set-${key}` }, s.options.map((o) => el('option', { value: o.value }, o.label)));
      input.addEventListener('change', () => sendValue(input.value));
    } else {
      input = el('input', { type: 'checkbox', id: `set-${key}` });
      input.addEventListener('change', () => sendValue(input.checked));
    }
    const row = el('div', { class: 'setting-row' },
      el('label', { for: `set-${key}` }, s.label),
      s.type === 'int' || s.type === 'float' ? value : input,
      s.type === 'int' || s.type === 'float' ? input : null,
      s.hint ? el('p', { class: 'hint' }, s.hint) : null,
    );
    form.append(row);
    inputs[key] = { row, input, value, schema: s };
  }
}

function renderSettings(state) {
  const host = isHost(state);
  $('settings-owner').textContent = host ? '(방장)' : '(방장만 변경 가능)';
  for (const [key, { input, value, schema }] of Object.entries(inputs)) {
    const v = state.settings?.[key];
    if (v === undefined) continue;
    input.disabled = !host;
    if (document.activeElement === input && host) continue; // 조작 중이면 덮어쓰지 않음
    if (schema.type === 'bool') input.checked = v;
    else input.value = String(v);
    value.textContent = formatValue(key, v);
  }
}

export function onSettings(ctx, msg) {
  renderSettings(ctx.state);
  for (const key of msg.corrected ?? []) {
    const row = inputs[key]?.row;
    if (!row) continue;
    row.classList.remove('flash');
    void row.offsetWidth;
    row.classList.add('flash');
  }
  if (msg.corrected?.length && isHost(ctx.state)) ctx.toast('허용 범위에 맞게 설정이 보정됐어요.');
}

/* ───── 참가자 / 색상 / 준비 ───── */

function renderPlayers(state) {
  const { room } = state;
  $('player-count').textContent = `${room.players.length} / ${room.settings.maxPlayers}`;
  const list = $('player-list');
  list.replaceChildren(...room.players.map((p) => el('li', { class: `player-item${p.id === state.you ? ' me' : ''}` },
    characterCanvas(p.color, 38),
    el('div', { class: 'player-meta' },
      el('span', { class: 'player-name' }, p.name),
      el('span', { class: 'player-tags' },
        p.isHost ? el('span', { class: 'tag-host' }, '★ 방장') : p.ready ? el('span', { class: 'tag-ready' }, '✓ 준비') : '대기 중'),
    ),
  )));
}

function renderColors(ctx) {
  const { room, you } = ctx.state;
  const mine = room.players.find((p) => p.id === you)?.color;
  const taken = new Set(room.players.filter((p) => p.id !== you).map((p) => p.color));
  $('color-picker').replaceChildren(...COLORS.map((c) => el('button', {
    class: `color-swatch${c.id === mine ? ' mine' : ''}`,
    style: { background: c.hex },
    title: taken.has(c.id) ? `${c.name} (사용 중)` : c.name,
    'aria-label': c.name,
    disabled: taken.has(c.id),
    onclick: () => c.id !== mine && ctx.send(C2S.SET_COLOR, { color: c.id }),
  })));
}

function renderActions(state) {
  const { room, you } = state;
  const host = isHost(state);
  const me = room.players.find((p) => p.id === you);
  const ready = $('btn-ready');
  show(ready, !host);
  ready.textContent = me?.ready ? '✓ 준비 완료 (취소)' : '준비';
  ready.classList.toggle('on', !!me?.ready);

  const start = $('btn-start');
  show(start, host);
  const notReady = room.players.filter((p) => !p.isHost && !p.ready).length;
  const enough = room.players.length >= LIMITS.MIN_PLAYERS;
  start.disabled = !(enough && notReady === 0);
  $('start-hint').textContent = !enough
    ? `최소 ${LIMITS.MIN_PLAYERS}명이 필요해요. (현재 ${room.players.length}명)`
    : notReady > 0
      ? `${notReady}명이 아직 준비하지 않았어요.`
      : host ? '모두 준비됐어요! 출발할까요?' : '방장이 게임을 시작하길 기다리는 중…';
}

/* ───── 채팅 ───── */

function chatItem(m) {
  if (m.system) return el('li', { class: 'sys' }, m.text);
  return el('li', {},
    el('span', { class: 'chat-name', style: { color: colorHex(m.from.color) } }, m.from.name),
    el('span', {}, m.text));
}

export function onChat(ctx, msg) {
  const log = $('chat-log');
  if (msg.history) log.replaceChildren(...ctx.state.chat.map(chatItem));
  else log.append(...msg.messages.map(chatItem));
  while (log.children.length > 100) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

/* ───── 화면 생명주기 ───── */

export function init(ctx) {
  buildSettingsForm(ctx);
  $('room-theme').textContent = themeSummary();

  $('btn-ready').addEventListener('click', () => {
    const me = ctx.state.room?.players.find((p) => p.id === ctx.state.you);
    ctx.send(C2S.SET_READY, { ready: !me?.ready });
  });
  $('btn-start').addEventListener('click', () => ctx.send(C2S.START_GAME));
  $('btn-leave').addEventListener('click', () => ctx.send(C2S.LEAVE_ROOM));
  $('room-code').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ctx.state.room.code);
      ctx.toast('방 코드를 복사했어요.');
    } catch { /* 클립보드 권한 없음: 무시 */ }
  });
  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('chat-input');
    const text = input.value.trim();
    if (!text) return;
    if (Date.now() - lastChatSent < LIMITS.CHAT_INTERVAL_MS) {
      ctx.toast('채팅은 1초에 한 번만 보낼 수 있어요.');
      return;
    }
    lastChatSent = Date.now();
    if (ctx.send(C2S.CHAT, { text: text.slice(0, LIMITS.CHAT_MAX) })) input.value = '';
  });
}

export function enter(ctx) {
  onChat(ctx, { history: true });
}

export function render(ctx) {
  const { state } = ctx;
  if (!state.room) return;
  $('room-code').textContent = state.room.code;
  renderPlayers(state);
  renderColors(ctx);
  renderActions(state);
  renderSettings(state);
}
