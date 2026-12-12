// 타이틀: 좌측 로고/설명 + 메뉴 타일(게임 방법·직업 도감·설정·새 소식) + 서버 상태,
// 우측 내 승무원 미리보기(선호 색) + 닉네임(주사위) + 방 만들기 + 4칸 코드 입장 + 열린 방 목록.
import { C2S, LIMITS, COLORS } from '/shared/constants.js';
import { themeSummary } from '/shared/theme.js';
import { $, el, show } from '../dom.js';
import { drawCharacterPose, colorHex } from '../render/character.js';
import { openHelp } from '../help.js';
import { getPref, setPref, canvasDpr } from '../prefs.js';
import { reducedMotion } from '../audio.js';
import { sfx } from '../sound.js';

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
  initCrew();
  initMenu();
  $('btn-rooms-refresh').addEventListener('click', refreshRooms);
  $('title-theme').textContent = themeSummary();
  $('name-input').value = localStorage.getItem(NAME_KEY) ?? '';
  $('title-form').addEventListener('submit', (e) => e.preventDefault());

  $('btn-create').addEventListener('click', () => {
    const name = readName();
    if (name) ctx.send(C2S.CREATE_ROOM, { name, token: ctx.token(), account: ctx.account() });
  });

  // 체험 모드: 대기실 없이 바로 시작(혼자 + 가만히 있는 봇). 닉네임이 비어 있어도 된다
  $('btn-practice').addEventListener('click', () => {
    const raw = $('name-input').value.trim();
    const name = len(raw) >= LIMITS.NAME_MIN && len(raw) <= LIMITS.NAME_MAX ? raw : '체험';
    setError('name', '');
    ctx.send(C2S.CREATE_PRACTICE, { name, token: ctx.token(), account: ctx.account() });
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
    el('span', { class: 'room-item-count num' }, el('span', { class: 'room-pips', 'aria-hidden': 'true' }, ...Array.from({ length: Math.min(r.max, 15) }, (_, i) => el('i', { class: i < r.players ? 'is-on' : '' }))), `${r.players}/${r.max}`),
    el('span', { class: 'room-item-state' }, r.playing ? '게임 중' : r.locked ? '잠김' : r.joinable ? '입장' : '가득 참')))));
}

function joinListed(code) {
  const name = readName();
  if (!name) return;
  ctxRef.send(C2S.JOIN_ROOM, { name, code, token: ctxRef.token(), account: ctxRef.account() });
}

export function enter() {
  startCrew();
  if (!keepMessage) { setError('name', ''); setError('code', ''); }
  keepMessage = false;
  if (inviteCode) setTimeout(() => $('name-input').focus(), 50);
  refreshRooms();
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (!document.hidden) refreshRooms(); }, POLL_MS);
}

export function leave() {
  clearInterval(pollTimer);
  stopCrew();
}

/* ───── 내 승무원 미리보기: 선호 색(localStorage) — 대기실에서 비어 있으면 자동으로 고른다 ───── */

export const COLOR_KEY = 'mafia11.color';
export function preferredColor() {
  try { const c = localStorage.getItem(COLOR_KEY); return COLORS.some((x) => x.id === c) ? c : null; } catch { return null; }
}
let crewColor = 'crimson', crewRaf = 0, crewT0 = 0, crewHop = 0;

function drawCrew(t) {
  const cv = $('crew-canvas');
  const dpr = canvasDpr();
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const r = Math.min(w, h) * 0.26;
  const hop = crewHop ? Math.max(0, 1 - (t - crewHop) / 0.35) : 0;
  const bob = Math.sin(t * 2.2) * r * 0.05 - Math.sin(hop * Math.PI) * r * 0.25;
  // 발판(납작한 타원 + 테두리) — 그림자 대신 바닥 표시
  g.fillStyle = getComputedStyle(cv).getPropertyValue('--bg-2'); g.beginPath(); g.ellipse(w / 2, h * 0.8, r * 1.3, r * 0.28, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = getComputedStyle(cv).getPropertyValue('--line-strong'); g.lineWidth = 1; g.stroke();
  drawCharacterPose(g, w / 2, h * 0.55 + bob, r, colorHex(crewColor), 1, false, 0, 'alive', t);
}
function crewLoop(now) { drawCrew((now - crewT0) / 1000); crewRaf = requestAnimationFrame(crewLoop); }
function startCrew() {
  cancelAnimationFrame(crewRaf);
  crewT0 = performance.now();
  if (reducedMotion() || getPref('lowSpec')) requestAnimationFrame(() => drawCrew(0));
  else crewRaf = requestAnimationFrame(crewLoop);
}
function stopCrew() { cancelAnimationFrame(crewRaf); crewRaf = 0; }

function setCrewColor(id) {
  crewColor = id;
  $('crew-color-name').textContent = COLORS.find((c) => c.id === id)?.name ?? '';
  try { localStorage.setItem(COLOR_KEY, id); } catch { /* 무시 */ }
  crewHop = (performance.now() - crewT0) / 1000;
  if (!crewRaf) drawCrew(0);
}

/** 무작위 닉네임: 형용사 + 명사 (2~8자) */
const NICK_A = ['수상한', '졸린', '용감한', '조용한', '배고픈', '느긋한', '재빠른', '엉뚱한', '깐깐한', '겁많은', '씩씩한', '심심한'];
const NICK_B = ['선장', '정비사', '항해사', '요리사', '통신병', '감자', '펭귄', '고양이', '우주인', '탐사대', '로봇', '부엉이'];
function randomNick() {
  for (let i = 0; i < 20; i++) {
    const n = NICK_A[Math.floor(Math.random() * NICK_A.length)] + NICK_B[Math.floor(Math.random() * NICK_B.length)];
    if (len(n) <= LIMITS.NAME_MAX) return n;
  }
  return '승무원';
}

function initCrew() {
  setCrewColor(preferredColor() ?? COLORS[Math.floor(Math.random() * COLORS.length)].id);
  crewHop = 0;
  const step = (d) => { const i = COLORS.findIndex((c) => c.id === crewColor); setCrewColor(COLORS[(i + d + COLORS.length) % COLORS.length].id); };
  $('crew-prev').addEventListener('click', () => step(-1));
  $('crew-next').addEventListener('click', () => step(1));
  $('crew-canvas').addEventListener('click', () => step(1));
  $('btn-dice').addEventListener('click', () => {
    $('name-input').value = randomNick();
    setError('name', '');
    $('btn-dice').classList.remove('is-roll'); void $('btn-dice').offsetWidth; $('btn-dice').classList.add('is-roll');
  });
}

/* ───── 메뉴 타일: 직업 도감 · 설정 · 새 소식 ───── */

const NEWS = [
  { tag: '10', title: '오프닝 · 로딩 · 메뉴 · 대기실을 새로 꾸몄어요', body: '방마다 벽시계·포스터·소화기·의자 같은 생활 소품이 생겼어요.' },
  { tag: '9', title: '결과 화면에 이긴 사람이 무대에 서요', body: '유령은 유령인 채로 둥실. 전체 기록은 버튼으로 볼 수 있어요.' },
  { tag: '8', title: '미니게임 4종 · 정전 · 유령 채팅', body: '아옵·연인·휘슬블로어가 추가됐어요.' },
  { tag: '7', title: '사보타주와 새 직업 5종', body: '전력·산소 위기, 문 닫기. 장의사·정치인·영매사·스파이·군기반장.' },
];

function openSheet(title, body) {
  $('title-sheet-head').textContent = title;
  $('title-sheet-body').replaceChildren(body);
  show($('title-sheet'), true);
}
function closeSheet() { show($('title-sheet'), false); }

function settingsBody() {
  const slider = (label, key) => {
    const v = el('span', { class: 'num sheet-v' });
    const input = el('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label });
    input.value = String(Math.round((getPref(key) ?? 1) * 100)); v.textContent = `${input.value}%`;
    input.addEventListener('input', () => { setPref(key, Number(input.value) / 100); v.textContent = `${input.value}%`; });
    input.addEventListener('change', () => sfx('click'));
    return el('label', { class: 'volume-row' }, el('span', {}, label), input, v);
  };
  const toggle = (label, key, note, invert = false) => {
    const input = el('input', { type: 'checkbox' });
    input.checked = invert ? getPref(key) === false : getPref(key) !== false && !!getPref(key);
    input.addEventListener('change', () => setPref(key, invert ? !input.checked : input.checked));
    return el('label', { class: 'toggle' }, input, el('span', {}, label), note ? el('small', {}, note) : null);
  };
  const replay = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { try { sessionStorage.removeItem('mafia11.intro'); } catch { /* 무시 */ } location.reload(); } }, '오프닝 다시 보기');
  return el('div', { class: 'sheet-settings' },
    el('div', { class: 'volume-rows' }, slider('전체 볼륨', 'volMaster'), slider('효과음', 'volSfx'), slider('배경 음악', 'volMusic')),
    toggle('소리 끄기', 'muted'),
    toggle('배경 음악', 'music', '투표 중엔 잠시 멈춰요'),
    toggle('저사양 모드', 'lowSpec', '화질을 낮춰 더 부드럽게 돌아가요'),
    el('div', { class: 'sheet-foot' }, replay));
}

function newsBody() {
  return el('ol', { class: 'news-list' }, ...NEWS.map((n, i) => el('li', { class: `news-item${i === 0 ? ' is-new' : ''}` },
    el('span', { class: 'news-tag num' }, `${n.tag}단계`),
    el('div', {}, el('b', {}, n.title), el('p', {}, n.body)))));
}

function initMenu() {
  $('news-latest').textContent = `${NEWS[0].tag}단계 업데이트`;
  $('btn-roles').addEventListener('click', () => openHelp(3));
  $('btn-title-settings').addEventListener('click', () => openSheet('설정', settingsBody()));
  $('btn-news').addEventListener('click', () => openSheet('새 소식', newsBody()));
  $('btn-title-sheet-close').addEventListener('click', closeSheet);
  $('title-sheet').addEventListener('click', (e) => { if (e.target.id === 'title-sheet') closeSheet(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('title-sheet').classList.contains('hidden')) closeSheet(); });
  fetch('/api/roles').then((r) => (r.ok ? r.json() : null)).then((d) => {
    const n = (d?.roles ?? d)?.length;
    if (n) $('roles-count').textContent = `직업 ${n}개`;
  }).catch(() => {});
}

/** 서버 상태 줄: 'connecting' | 'waking' | 'open' | 'lost' + 왕복 지연(ms) */
export function setServerStatus(status, rtt) {
  const dot = $('title-status-dot'), text = $('title-status');
  if (!dot) return;
  dot.dataset.state = status;
  text.textContent = status === 'open' ? `서버 연결됨${rtt ? ` · ${Math.round(rtt)}ms` : ''}` : status === 'waking' ? '서버를 깨우는 중' : status === 'lost' ? '연결이 끊겼어요 · 다시 연결하는 중' : '서버에 연결하는 중';
}
