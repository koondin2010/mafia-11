// 대기실: 좌측 참가자/색상/준비, 우측 상단 설정(그룹 탭), 우측 하단 채팅.
import { C2S, COLORS, LIMITS, SETTINGS_SCHEMA, SETTINGS_GROUPS, resolveMafiaCount } from '/shared/constants.js';
import { $, el, show } from '../dom.js';
import { characterCanvas, colorHex } from '../render/character.js';
import { iconSvg } from '../icons.js';
import { sfx } from '../sound.js';
import { preferredColor, COLOR_KEY } from './title.js';
import { mountMapTitle, mapTitleText } from '../render/mapTitles.js';
import { setStarsMap } from '../render/stars.js';
import { reducedMotion } from '../audio.js';
import { getPref } from '../prefs.js';

/* ───── 맵 띠: 고른 맵의 이름 로고 + 배경 장면(대기실이 어느 맵인지 한눈에) ───── */
const MAP_SFX = { ship: 'mapShip', greenhouse: 'mapGreenhouse', desert: 'mapDesert', canyon: 'mapCanyon', temple: 'mapTemple' };
let mapTitle = null, shownMap = null, shownRoom = null, cycleTimer = 0;
const REAL_MAPS = SETTINGS_SCHEMA.map.options.map((o) => o.value).filter((v) => v !== 'random');
const CYCLE_MS = 2600; // "무작위": 맵 로고·장면이 차례로 넘어간다
function showMapLook(id) { mapTitle.setMap(id, { play: true }); setStarsMap(id); }
function renderMap(state) {
  const id = state.settings?.map ?? state.room?.settings?.map ?? 'ship';
  mapTitle ??= mountMapTitle($('room-map-title'), { still: () => reducedMotion() || getPref('lowSpec') });
  const first = shownRoom !== state.room?.code;
  if (!first && shownMap === id) return;
  const opt = SETTINGS_SCHEMA.map.options.find((o) => o.value === id);
  $('room-map-name').textContent = opt?.label ?? '';
  clearInterval(cycleTimer); cycleTimer = 0;
  if (id === 'random') {
    $('room-map-title').setAttribute('aria-label', opt?.label ?? '');
    let i = Math.max(0, REAL_MAPS.indexOf(shownMap));
    showMapLook(REAL_MAPS[i]);
    if (!reducedMotion()) cycleTimer = setInterval(() => { i = (i + 1) % REAL_MAPS.length; showMapLook(REAL_MAPS[i]); }, CYCLE_MS);
    if (!first) sfx('slideIn');
  } else {
    $('room-map-title').setAttribute('aria-label', `${mapTitleText(id)} · ${opt?.label ?? ''}`);
    showMapLook(id);
    if (!first) sfx(MAP_SFX[id] ?? 'mapShip'); // 처음 들어온 순간은 도킹 소리가 대신
  }
  shownMap = id; shownRoom = state.room?.code;
}
/** 대기실을 떠날 때: 로고 움직임 멈춤 */
export function leave() { mapTitle?.stop(); clearInterval(cycleTimer); cycleTimer = 0; }

const rows = {}; // 설정 key → { row, render(value, editable) }
let activeGroup = SETTINGS_GROUPS[0].id;
let lastChatSent = 0;

const isHost = (state) => state.room?.hostId === state.you;

function formatValue(key, v) {
  const s = SETTINGS_SCHEMA[key];
  if (key === 'mafiaCount' && v === 0) return '자동';
  if (key === 'emergencyPerPlayer' && v === 0) return '무제한';
  if (s.type === 'float') return `${v.toFixed(2).replace(/0$/, '')}${s.unit ?? ''}`;
  return `${v}${s.unit ?? ''}`;
}

/* ───── 설정: 스키마 → 컨트롤 자동 생성 ───── */

function iconButton(name, label, onclick) {
  const b = el('button', { type: 'button', class: 'step', 'aria-label': label, onclick });
  b.innerHTML = iconSvg(name);
  return b;
}

function buildControl(ctx, key, s) {
  const send = (v) => ctx.send(C2S.SET_SETTINGS, { settings: { [key]: v } });
  if (s.type === 'int' || s.type === 'float') {
    const value = el('span', { class: 'setting-value' });
    let current = s.default;
    const round = (v) => Math.round(v * 100) / 100;
    const dec = iconButton('minus', `${s.label} 줄이기`, () => send(round(Math.max(s.min, current - s.step))));
    const inc = iconButton('plus', `${s.label} 늘리기`, () => send(round(Math.min(s.max, current + s.step))));
    return {
      node: el('div', { class: 'stepper' }, dec, value, inc),
      render(v, editable) {
        current = v;
        value.textContent = formatValue(key, v);
        dec.disabled = !editable || v <= s.min;
        inc.disabled = !editable || v >= s.max;
      },
    };
  }
  const options = s.type === 'bool' ? [{ value: false, label: '끔' }, { value: true, label: '켬' }] : s.options;
  const btns = options.map((o) => el('button', { type: 'button', onclick: () => send(o.value) }, o.label));
  return {
    node: el('div', { class: 'seg', role: 'group', 'aria-label': s.label }, btns),
    render(v, editable) {
      btns.forEach((b, i) => {
        b.setAttribute('aria-pressed', String(options[i].value === v));
        b.disabled = !editable;
      });
    },
  };
}

function buildSettings(ctx) {
  const tabs = $('settings-tabs');
  const form = $('settings-form');
  for (const group of SETTINGS_GROUPS) {
    tabs.append(el('button', {
      type: 'button', class: 'tab', role: 'tab', 'data-group': group.id,
      onclick: () => { activeGroup = group.id; renderSettings(ctx.state); },
    }, group.label));
    // sections가 있으면 소제목(팀) 아래에 묶는다 (예: 직업 탭 — 마피아팀 / 시민팀)
    const sections = group.sections ?? [{ keys: group.keys }];
    for (const sec of sections) {
      if (sec.label) {
        const noteKind = sec.keys.includes('mafiaCount') ? 'base' : sec.detail ? sec.team : 'static';
        const head = el('div', { class: `setting-section is-${sec.team ?? 'none'}`, 'data-group': group.id, 'data-detail': sec.detail ? '1' : '' },
          el('span', {}, sec.label),
          sec.note ? el('small', { class: 'setting-section-note', 'data-team': noteKind }, sec.note) : null);
        form.append(head);
        sectionHeads.push(head);
      }
      for (const key of sec.keys) {
        const s = SETTINGS_SCHEMA[key];
        const control = buildControl(ctx, key, s);
        const row = el('div', { class: 'setting-row', 'data-group': group.id, 'data-detail': sec.detail ? '1' : '' },
          el('div', { class: 'setting-label' }, s.label, s.hint ? el('small', {}, s.hint) : null),
          control.node);
        form.append(row);
        rows[key] = { row, render: control.render };
      }
    }
  }
}

const sectionHeads = [];

/** 직업 탭: 현재 인원 기준 마피아 수 · 특수 직업 · 일반 시민 수 안내 */
function roleSummary(state) {
  const n = state.room?.players.length ?? 0;
  const st = state.settings ?? {};
  const mafia = resolveMafiaCount(Math.max(n, 3), st.mafiaCount ?? 0);
  const citizenSlots = Math.max(0, Math.max(n, 3) - mafia);
  // 특수 직업 인원은 설정 탭의 소제목(sections)에서 읽는다 — 마피아팀은 mafiaCount 제외, 시민팀 자리는 시민 + 중립
  // 세부 설정이 꺼져 있으면 팀 직업은 무작위라 중립만 센다
  const detailOn = st.roleDetail === true;
  const replaced = new Set(Object.entries(SETTINGS_SCHEMA).filter(([k, d]) => d.replaces && Number(st[k] ?? 0) > 0).map(([, d]) => d.replaces));
  const sum = (team) => (SETTINGS_GROUPS.find((g) => g.id === 'roles')?.sections ?? [])
    .filter((sec) => sec.team === team && (!sec.detail || detailOn)).flatMap((sec) => sec.keys).filter((k) => k !== 'mafiaCount')
    .filter((k) => !replaced.has(k))
    .reduce((a, k) => a + Number(st[k] ?? 0) * (SETTINGS_SCHEMA[k]?.seats ?? 1), 0); // bool 인원 설정은 0|1 × seats(사이코소시오패스 2명)
  const neutral = sum('neutral');
  const special = sum('citizen') + neutral;
  const plain = Math.max(0, citizenSlots - special);
  const over = special > citizenSlots;
  const mafiaSpecial = sum('mafia');
  return { n, mafia, neutral, detailOn, citizenSlots, plain, over, plainMafia: Math.max(0, mafia - mafiaSpecial), mafiaOver: mafiaSpecial > mafia };
}

function renderSettings(state) {
  const editable = isHost(state);
  $('settings-owner').textContent = editable ? '' : '방장만 변경';
  for (const tab of $('settings-tabs').children) tab.setAttribute('aria-selected', String(tab.dataset.group === activeGroup));
  const detailOn = state.settings?.roleDetail === true;
  const visible = (node) => node.dataset.group === activeGroup && (!node.dataset.detail || detailOn);
  for (const [key, { row, render }] of Object.entries(rows)) {
    show(row, visible(row));
    if (state.settings?.[key] !== undefined) render(state.settings[key], editable);
  }
  const sum = roleSummary(state);
  for (const head of sectionHeads) {
    show(head, visible(head));
    const note = head.querySelector('.setting-section-note');
    if (!note) continue;
    if (note.dataset.team === 'base') {
      const crew = Math.max(0, sum.citizenSlots - sum.neutral);
      note.textContent = sum.detailOn
        ? `지금 ${sum.n}명 기준 · 마피아 ${sum.mafia}명`
        : `지금 ${sum.n}명 기준 · 마피아 ${sum.mafia}명 · 시민 ${crew}명 (직업은 무작위)`;
      note.classList.remove('is-warn');
    } else if (note.dataset.team === 'citizen') {
      note.textContent = sum.over
        ? `시민팀 자리 ${sum.citizenSlots}개보다 많아요 · 앞에서부터 채워요`
        : `지금 ${sum.n}명 기준 · 일반 시민 ${sum.plain}명`;
      note.classList.toggle('is-warn', sum.over);
    } else if (note.dataset.team === 'mafia') {
      note.textContent = sum.mafiaOver
        ? `마피아 자리 ${sum.mafia}개보다 많아요 · 앞에서부터 채워요`
        : `지금 ${sum.n}명 기준 · 마피아 ${sum.mafia}명 (일반 마피아 ${sum.plainMafia}명)`;
      note.classList.toggle('is-warn', sum.mafiaOver);
    }
  }
}

export function onSettings(ctx, msg) {
  renderSettings(ctx.state);
  renderMap(ctx.state);
  for (const key of msg.corrected ?? []) {
    const row = rows[key]?.row;
    if (!row) continue;
    row.classList.add('is-flash');
    setTimeout(() => row.classList.remove('is-flash'), 900);
  }
  if (msg.corrected?.length && isHost(ctx.state)) ctx.toast('허용 범위에 맞게 보정했어요.');
}

/* ───── 참가자 / 색상 / 준비 ───── */

let lastRoster = null;
function renderPlayers(ctx) {
  const { state } = ctx;
  const { room } = state;
  const host = isHost(state);
  $('player-count').textContent = `${room.players.length} / ${room.settings.maxPlayers}`;
  // 누가 들어오거나 나가면 짧은 소리 (방에 처음 들어온 순간은 도킹 소리가 대신)
  const ids = room.players.map((p) => p.id).join(',');
  if (lastRoster && lastRoster.code === room.code && lastRoster.ids !== ids) sfx(room.players.length > lastRoster.n ? 'join' : room.players.length < lastRoster.n ? 'leave' : 'click');
  lastRoster = { code: room.code, ids, n: room.players.length };
  const ch = Math.round(Math.min(60, Math.max(30, window.innerHeight / 14)));
  const now = performance.now() / 1000;
  const bob = (cv, i) => { cv.classList.add('bob'); cv.style.animationDelay = `${-((now + i * 0.41) % 2.4).toFixed(2)}s`; return cv; };
  const empty = Math.max(0, room.settings.maxPlayers - room.players.length);
  const seats = Array.from({ length: empty }, (_, i) => el('li', { class: 'player-item is-empty', 'aria-hidden': 'true' },
    el('span', { class: 'seat-ghost', style: { width: `${ch}px`, height: `${ch}px` } }),
    el('div', { class: 'player-meta' }, el('span', { class: 'player-name' }, '빈 자리'), el('span', { class: 'player-state' }, ''))));
  $('player-list').replaceChildren(...room.players.map((p, idx) => {
    const name = el('span', { class: 'player-name' }, p.name);
    if (p.isHost) name.insertAdjacentHTML('beforeend', iconSvg('host'));
    const stateText = p.offline ? ['연결 끊김 · 기다리는 중', 'is-offline'] : p.isHost ? ['방장', 'is-host'] : p.ready ? ['준비 완료', 'is-ready'] : ['대기 중', ''];
    let kick = null;
    if (host && p.id !== state.you) {
      const btn = el('button', {
        type: 'button', class: 'icon-btn kick-btn', 'aria-label': `${p.name} 강퇴`, title: '강퇴',
        onclick: () => { if (confirm(`${p.name}님을 강퇴할까요? 이 방에 다시 들어올 수 없어요.`)) ctx.send(C2S.KICK, { playerId: p.id }); },
      });
      btn.innerHTML = iconSvg('kick');
      // 방장 넘기기 — 연결이 끊긴 사람에게는 넘길 수 없다(서버도 막음)
      const give = p.offline ? null : el('button', {
        type: 'button', class: 'icon-btn host-btn', 'aria-label': `${p.name}에게 방장 넘기기`, title: '방장 넘기기',
        onclick: () => { if (confirm(`${p.name}님에게 방장을 넘길까요?`)) ctx.send(C2S.TRANSFER_HOST, { playerId: p.id }); },
      });
      if (give) give.innerHTML = iconSvg('host');
      kick = el('span', { class: 'player-actions' }, give, btn);
    }
    if (p.id === state.you) name.append(el('span', { class: 'me-tag' }, '나'));
    return el('li', { class: `player-item${p.id === state.you ? ' is-me' : ''}${p.offline ? ' is-offline' : ''}${p.ready || p.isHost ? ' is-ready' : ''}` },
      bob(characterCanvas(p.color, ch), idx),
      el('div', { class: 'player-meta' }, name, p.title ? el('span', { class: 'title-tag' }, p.title) : null, el('span', { class: `player-state ${stateText[1]}` }, stateText[0])),
      kick);
  }), ...seats);
}

function renderColors(ctx) {
  const { room, you } = ctx.state;
  const mine = room.players.find((p) => p.id === you)?.color;
  const taken = new Set(room.players.filter((p) => p.id !== you).map((p) => p.color));
  $('color-picker').replaceChildren(...COLORS.map((c) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(c.id === mine),
    class: `color-swatch${c.id === mine ? ' is-mine' : ''}`,
    style: { background: c.hex },
    title: taken.has(c.id) ? `${c.name} (사용 중)` : c.name,
    'aria-label': c.name,
    disabled: taken.has(c.id),
    onclick: () => { if (c.id === mine) return; try { localStorage.setItem(COLOR_KEY, c.id); } catch { /* 무시 */ } ctx.send(C2S.SET_COLOR, { color: c.id }); },
  })));
  // 내 승무원 크게 + 색 이름
  const key = `${mine}`;
  const box = $('my-crew');
  if (box.dataset.color !== key) {
    box.dataset.color = key;
    const cv = characterCanvas(mine, Math.round(Math.min(64, Math.max(44, window.innerHeight / 13))));
    cv.classList.add('bob');
    box.replaceChildren(cv);
  }
  $('my-color-name').textContent = COLORS.find((c) => c.id === mine)?.name ?? '';
  // 첫 화면에서 고른 선호 색: 방에 들어왔을 때 한 번, 비어 있으면 자동으로
  const pref = preferredColor();
  if (pref && pref !== mine && !taken.has(pref) && prefTried !== room.code) ctx.send(C2S.SET_COLOR, { color: pref });
  prefTried = room.code;
}
let prefTried = null;

function renderActions(state) {
  const { room, you } = state;
  const host = isHost(state);
  const me = room.players.find((p) => p.id === you);
  const ready = $('btn-ready');
  show(ready, !host);
  ready.textContent = me?.ready ? '준비 완료' : '준비';
  ready.classList.toggle('is-on', !!me?.ready);

  const start = $('btn-start');
  show(start, host);
  const notReady = room.players.filter((p) => !p.isHost && !p.ready).length;
  const enough = room.players.length >= LIMITS.MIN_PLAYERS;
  start.disabled = !(enough && notReady === 0);
  // 준비 게이지: 방장은 항상 준비된 것으로
  const readyN = room.players.filter((p) => p.isHost || p.ready).length;
  const pips = $('ready-pips');
  pips.replaceChildren(...room.players.map((p) => el('i', { class: p.isHost || p.ready ? 'is-on' : '' })));
  $('ready-count').textContent = `${readyN} / ${room.players.length}`;
  pips.classList.toggle('is-full', readyN === room.players.length && enough);
  $('start-hint').textContent = !enough
    ? `최소 ${LIMITS.MIN_PLAYERS}명 필요 (현재 ${room.players.length}명)`
    : notReady > 0 ? `${notReady}명 준비 대기 중` : host ? '전원 준비 완료' : '방장의 시작을 기다리는 중';
}

/* ───── 채팅 ───── */

function chatItem(m) {
  if (m.system) return el('li', { class: 'sys' }, m.text);
  return el('li', {}, el('span', { class: 'chat-name', style: { color: colorHex(m.from.color) } }, m.from.name), el('span', {}, m.text));
}

export function onChat(ctx, msg) {
  const log = $('chat-log');
  if (msg.history) log.replaceChildren(...ctx.state.chat.map(chatItem));
  else log.append(...msg.messages.map(chatItem));
  while (log.children.length > 100) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

/* ───── 생명주기 ───── */

export function init(ctx) {
  buildSettings(ctx);
  $('btn-ready').addEventListener('click', () => {
    const me = ctx.state.room?.players.find((p) => p.id === ctx.state.you);
    ctx.send(C2S.SET_READY, { ready: !me?.ready });
    sfx('ready');
  });
  $('btn-start').addEventListener('click', () => ctx.send(C2S.START_GAME));
  $('btn-leave').addEventListener('click', () => ctx.send(C2S.LEAVE_ROOM));
  $('btn-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(ctx.state.room.code); ctx.toast('방 코드를 복사했어요'); } catch { ctx.toast('복사할 수 없어요. 직접 입력해 주세요'); }
  });
  // 초대 링크: 받은 사람은 닉네임만 넣으면 바로 입장
  $('btn-invite').addEventListener('click', async () => {
    const url = `${location.origin}/?room=${ctx.state.room.code}`;
    try { await navigator.clipboard.writeText(url); ctx.toast('초대 링크를 복사했어요'); } catch { ctx.toast(`복사할 수 없어요 · ${url}`); }
  });
  $('btn-lock').addEventListener('click', () => ctx.send(C2S.SET_LOCK, { locked: !ctx.state.room?.locked }));
  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('chat-input');
    const text = input.value.trim();
    if (!text) return;
    if (Date.now() - lastChatSent < LIMITS.CHAT_INTERVAL_MS) { ctx.toast('채팅은 1초에 한 번 보낼 수 있어요'); return; }
    lastChatSent = Date.now();
    if (ctx.send(C2S.CHAT, { text: text.slice(0, LIMITS.CHAT_MAX) })) { input.value = ''; sfx('send'); }
  });
}

export function enter(ctx) {
  onChat(ctx, { history: true });
  mapTitle?.resume();
}

export function render(ctx) {
  const { state } = ctx;
  if (!state.room) return;
  const codeEl = $('room-code');
  if (codeEl.dataset.code !== state.room.code) {
    codeEl.dataset.code = state.room.code;
    codeEl.setAttribute('aria-label', state.room.code);
    codeEl.replaceChildren(...[...state.room.code].map((c) => el('span', { class: 'code-char' }, c)));
  }
  const host = isHost(state);
  const lock = $('btn-lock');
  show(lock, host);
  lock.setAttribute('aria-pressed', String(!!state.room.locked));
  lock.querySelector('.lock-icon').innerHTML = iconSvg(state.room.locked ? 'lock' : 'unlock');
  lock.querySelector('.lock-text').textContent = state.room.locked ? '잠금 해제' : '방 잠금';
  show($('lock-badge'), !host && !!state.room.locked);
  renderPlayers(ctx);
  renderColors(ctx);
  renderActions(state);
  renderSettings(state);
  renderMap(state);
}
