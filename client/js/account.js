// 계정(선택) — 첫 화면의 작은 로그인(아이디·비밀번호 / 구글), 통계 창, 도전과제 칭호 장착, 비밀번호 바꾸기.
// 로그인하지 않아도 게임은 지금과 똑같다. 서버 저장소가 꺼져 있으면(`passwordLogin:false`, 구글도 없음) 로그인 칸 자체가 안 보인다.
// 계정 토큰은 localStorage(`mafia11.account`)에만 두고, 방 만들기/입장 때 함께 보낸다(서버가 통계를 기록).
import { ACHIEVEMENTS, WIN_STATS } from '/shared/progress.js';
import { $, el, show } from './dom.js';
import { iconSvg } from './icons.js';

const KEY = 'mafia11.account';
const GSI_SRC = 'https://accounts.google.com/gsi/client';

let cfg = { googleClientId: null, devLogin: false, passwordLogin: false };
let me = null;
let toastFn = () => {};
let gsiLoaded = false;

export const accountToken = () => { try { return localStorage.getItem(KEY) || undefined; } catch { return undefined; } };
const saveToken = (t) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* 저장 불가 */ } };
export const getMe = () => me;

async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const tok = accountToken();
  if (tok) headers.authorization = `Bearer ${tok}`;
  if (body) headers['content-type'] = 'application/json';
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'http'), { status: res.status, data });
  return data;
}

const enabled = () => !!(cfg.googleClientId || cfg.devLogin || cfg.passwordLogin);

export async function initAccount({ toast } = {}) {
  if (toast) toastFn = toast;
  $('btn-stats').addEventListener('click', openStats);
  $('btn-logout').addEventListener('click', logout);
  $('btn-dev-login').addEventListener('click', devLogin);
  $('btn-stats-close').addEventListener('click', closeStats);
  $('stats-overlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeStats(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('login-overlay').classList.contains('hidden')) closeLogin();
    else if (!$('stats-overlay').classList.contains('hidden')) closeStats();
  });
  $('btn-login').addEventListener('click', () => openLogin('login'));
  $('btn-change-pw').addEventListener('click', () => openLogin('change'));
  $('btn-login-close').addEventListener('click', closeLogin);
  $('login-overlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeLogin(); });
  for (const b of $('login-tabs').querySelectorAll('button')) b.addEventListener('click', () => setLoginMode(b.dataset.mode));
  $('login-form').addEventListener('submit', (e) => { e.preventDefault(); submitLogin(); });
  try { cfg = await api('/api/config'); } catch { /* 서버 구버전 등 — 계정 없이 */ }
  if (accountToken()) {
    try { me = (await api('/api/me')).me; } catch (e) { if (e.status === 401) saveToken(null); }
  }
  renderBox();
}

/* ───── 첫 화면 로그인 칸 ───── */

function renderBox() {
  show($('account-box'), enabled() || !!me);
  const on = !!me;
  show($('account-in'), on);
  show($('account-out'), !on);
  if (on) {
    $('account-name').textContent = me.name;
    $('account-level').textContent = `Lv.${me.level}`;
    const title = ACHIEVEMENTS.find((a) => a.id === me.title)?.name ?? '';
    $('account-title').textContent = title;
    show($('account-title'), !!title);
  } else {
    show($('btn-login'), !!cfg.passwordLogin);
    show($('btn-dev-login'), !!cfg.devLogin && !cfg.googleClientId);
    show($('gsi-btn'), !!cfg.googleClientId);
    if (!$('account-hint').textContent || $('account-hint').dataset.default) {
      $('account-hint').textContent = '로그인하면 전적이 기록돼요 (선택)';
      $('account-hint').dataset.default = '1';
    }
    if (cfg.googleClientId) loadGsi();
  }
}

function loadGsi() {
  const g = window.google?.accounts?.id;
  if (g) { renderGsiButton(g); return; }
  if (gsiLoaded) return;
  gsiLoaded = true;
  const s = document.createElement('script');
  s.src = GSI_SRC;
  s.async = true;
  s.addEventListener('load', () => { const id = window.google?.accounts?.id; if (id) renderGsiButton(id); });
  s.addEventListener('error', () => { gsiLoaded = false; delete $('account-hint').dataset.default; $('account-hint').textContent = '구글 로그인을 불러오지 못했어요'; });
  document.head.append(s);
}

function renderGsiButton(id) {
  id.initialize({ client_id: cfg.googleClientId, callback: onGoogleCredential, auto_select: false, cancel_on_tap_outside: true });
  const box = $('gsi-btn');
  box.replaceChildren();
  id.renderButton(box, { type: 'standard', theme: 'filled_black', size: 'small', text: 'signin_with', shape: 'rectangular', locale: 'ko' });
}

async function onGoogleCredential(resp) {
  try {
    const r = await api('/api/auth/google', { method: 'POST', body: { credential: resp.credential } });
    loggedIn(r);
  } catch {
    toastFn('로그인하지 못했어요. 잠시 뒤 다시 해 주세요');
  }
}

async function devLogin() {
  try {
    const r = await api('/api/auth/dev', { method: 'POST', body: { name: $('name-input').value.trim() || '개발자' } });
    loggedIn(r);
  } catch {
    toastFn('로그인하지 못했어요');
  }
}

function loggedIn(r) {
  saveToken(r.token);
  me = r.me;
  closeLogin();
  renderBox();
  toastFn(`${me.name}님, 기록이 저장돼요`);
}

/* ───── 아이디·비밀번호 창 (로그인 / 가입 / 비밀번호 바꾸기) ───── */

let loginMode = 'login';
let loginBusy = false;
const LOGIN_TEXT = {
  login: { head: '로그인', submit: '로그인', pw: '비밀번호' },
  register: { head: '가입', submit: '가입하기', pw: '비밀번호 (6자 이상)' },
  change: { head: '비밀번호 바꾸기', submit: '바꾸기', pw: '새 비밀번호 (6자 이상)' },
};
const REASON_TEXT = {
  'username:length': '아이디는 2~12자로 해 주세요',
  'username:chars': '아이디는 한글·영문·숫자·_만 쓸 수 있어요',
  'password:short': '비밀번호는 6자 이상이에요',
  'password:long': '비밀번호는 64자까지예요',
  'password:same': '아이디와 다른 비밀번호를 써 주세요',
};

function setLoginMode(mode) {
  loginMode = mode;
  const t = LOGIN_TEXT[mode];
  $('login-head').textContent = t.head;
  $('btn-login-submit').textContent = t.submit;
  $('login-pw-label').textContent = t.pw;
  for (const b of $('login-tabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  show($('login-tabs'), mode !== 'change');
  show($('login-user-field'), mode !== 'change');
  show($('login-old-field'), mode === 'change');
  show($('login-pw2-field'), mode !== 'login');
  show($('login-note'), mode === 'register');
  $('login-pw').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('login-error').textContent = '';
  for (const id of ['login-old', 'login-pw', 'login-pw2']) $(id).value = '';
}

function openLogin(mode) {
  setLoginMode(mode);
  show($('login-overlay'), true);
  (mode === 'change' ? $('login-old') : $('login-user')).focus();
}

function closeLogin() {
  show($('login-overlay'), false);
  for (const id of ['login-old', 'login-pw', 'login-pw2']) $(id).value = '';
}

function errorText(e) {
  const code = e.data?.error ?? e.message;
  if (e.status === 503) return '지금은 기록 저장소에 연결할 수 없어요. 잠시 뒤 다시 해 주세요';
  if (code === 'locked') return `여러 번 틀려서 잠겼어요. ${Math.max(1, Math.ceil((e.data?.retrySec ?? 600) / 60))}분 뒤 다시 해 주세요`;
  if (code === 'rate') return '너무 자주 시도했어요. 잠시 뒤 다시 해 주세요';
  if (code === 'taken') return '이미 있는 아이디예요';
  if (code === 'username' || code === 'password') return REASON_TEXT[`${code}:${e.data?.reason}`] ?? '입력을 다시 확인해 주세요';
  if (code === 'invalid') return loginMode === 'change' ? '지금 비밀번호가 맞지 않아요' : '아이디 또는 비밀번호가 맞지 않아요';
  if (code === 'login') return '다시 로그인해 주세요';
  return '잠시 뒤 다시 해 주세요';
}

async function submitLogin() {
  if (loginBusy) return;
  const user = $('login-user').value.trim();
  const pw = $('login-pw').value;
  const err = (m) => { $('login-error').textContent = m; };
  if (loginMode !== 'change' && !user) return err('아이디를 입력해 주세요');
  if (loginMode === 'change' && !$('login-old').value) return err('지금 비밀번호를 입력해 주세요');
  if (!pw) return err('비밀번호를 입력해 주세요');
  if (loginMode !== 'login' && pw !== $('login-pw2').value) return err('비밀번호가 서로 달라요');
  loginBusy = true;
  $('btn-login-submit').disabled = true;
  err('');
  try {
    if (loginMode === 'change') {
      await api('/api/me/password', { method: 'POST', body: { old: $('login-old').value, new: pw } });
      closeLogin();
      toastFn('비밀번호를 바꿨어요. 다른 기기는 로그아웃돼요');
    } else {
      const r = await api(loginMode === 'register' ? '/api/auth/register' : '/api/auth/password', { method: 'POST', body: { username: user, password: pw } });
      loggedIn(r);
    }
  } catch (e) {
    err(errorText(e));
  } finally {
    loginBusy = false;
    $('btn-login-submit').disabled = false;
  }
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* 토큰만 지운다 */ }
  saveToken(null);
  me = null;
  window.google?.accounts?.id?.disableAutoSelect?.();
  closeStats();
  renderBox();
}

/** 게임이 끝나 서버가 보낸 accountResult로 내 정보 갱신 */
export function applyAccountResult(r) {
  if (!me) return;
  me = { ...me, ...Object.fromEntries(Object.entries(r).filter(([k]) => k in me)) };
  renderBox();
}

/* ───── 통계 창 ───── */

function closeStats() { show($('stats-overlay'), false); }

async function openStats() {
  if (!me) return;
  try { me = (await api('/api/me')).me; } catch { /* 가진 값으로 */ }
  renderStats();
  show($('btn-change-pw'), !!me.hasPassword);
  show($('stats-overlay'), true);
  $('btn-stats-close').focus();
}

function tile(label, value, tone = '') {
  return el('div', { class: `stat-tile${tone ? ` tone-${tone}` : ''}` }, el('span', { class: 'stat-label' }, label), el('b', { class: 'stat-value num' }, String(value)));
}

function renderStats() {
  const title = ACHIEVEMENTS.find((a) => a.id === me.title)?.name ?? '';
  const pct = Math.max(0, Math.min(100, Math.round((me.levelXp / me.levelNeed) * 100)));
  $('stats-profile').replaceChildren(
    el('div', { class: 'stats-level num' }, el('small', {}, 'Lv'), String(me.level)),
    el('div', { class: 'stats-who' },
      el('b', { class: 'stats-name' }, me.name),
      title ? el('span', { class: 'title-tag' }, title) : null,
      el('div', { class: 'xp-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(me.levelNeed), 'aria-valuenow': String(me.levelXp), 'aria-label': '다음 레벨까지 경험치' },
        el('i', { style: { width: `${pct}%` } })),
      el('span', { class: 'stats-xp num' }, `${me.levelXp} / ${me.levelNeed} XP`)));
  const rate = me.plays ? Math.round((me.totalWins / me.plays) * 100) : 0;
  $('stats-grid').replaceChildren(
    tile('총 플레이', me.plays),
    tile('총 승리', `${me.totalWins}`, 'accent'),
    tile('승률', `${rate}%`),
    ...WIN_STATS.map((w) => tile(w.label, me.wins?.[w.key] ?? 0, w.tone)));
  $('achv-list').replaceChildren(...ACHIEVEMENTS.map((a) => {
    const got = me.unlocked.includes(a.id);
    const worn = me.title === a.id;
    const icon = el('span', { class: 'achv-icon' });
    icon.innerHTML = iconSvg(got ? 'trophy' : 'lock');
    const btn = got
      ? el('button', { type: 'button', class: `btn btn-sm ${worn ? 'btn-secondary' : 'btn-primary'}`, onclick: () => setTitle(worn ? null : a.id) }, worn ? '해제' : '장착')
      : el('span', { class: 'achv-progress num' }, `${Math.min(me.totalWins, a.wins)} / ${a.wins}`);
    return el('li', { class: `achv-item${got ? ' is-got' : ''}${worn ? ' is-worn' : ''}` },
      icon, el('div', { class: 'achv-text' }, el('b', {}, a.name), el('span', {}, a.desc)), btn);
  }));
}

async function setTitle(id) {
  try {
    me = (await api('/api/me/title', { method: 'POST', body: { title: id } })).me;
    renderStats();
    renderBox();
  } catch {
    toastFn('칭호를 바꾸지 못했어요');
  }
}
