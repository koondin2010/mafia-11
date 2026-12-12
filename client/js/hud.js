// 게임 HUD — 현재 방 라벨, 직업 배지, 상호작용 프롬프트, 지도/설정 오버레이, 터치/키 안내.
// 미션 진행 바와 긴급 회의 쿨타임 표시는 자리만 만들어 숨겨 둔다(4·5단계에서 채움).
import { $, show } from './dom.js';
import { setIcon, iconSvg } from './icons.js';
import { sfx } from './sound.js';
import { getPref, setPref } from './prefs.js';
import { isTouch, setForceRotate } from './orientation.js';
import { worldToScreen } from './render/camera.js';

let lastRoomLabel = null;
let fadeTimer = null;

export function setRoomLabel(text) {
  if (text === lastRoomLabel) return;
  const elRoom = $('hud-room');
  if (lastRoomLabel === null) { elRoom.textContent = text; lastRoomLabel = text; return; }
  lastRoomLabel = text;
  elRoom.classList.add('is-fade');
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => { elRoom.textContent = text; elRoom.classList.remove('is-fade'); }, 160);
}

export function resetHud() {
  lastRoomLabel = null;
  $('hud-room').textContent = '';
  show($('prompt'), false);
}

/** 팀 → 색 토큰 (마피아 빨강 · 시민 청록 · 중립 노랑) */
export function teamColor(team) {
  return team === 'mafia' ? 'var(--mafia)' : team === 'neutral' ? 'var(--neutral)' : 'var(--crew)';
}

let badgeRole = null;
/**
 * 왼쪽 아래 직업 아이콘. 새 직업(게임)마다 느낌표가 뜨고, 누르면 "직업 이름 : 설명"이 열리며 느낌표가 사라진다.
 * 다시 누르거나 바깥을 누르면 닫힌다.
 */
export function setRoleBadge(role) {
  const b = $('hud-role');
  show(b, !!role);
  if (role === badgeRole) return;
  badgeRole = role;
  show($('role-pop'), false);
  b.setAttribute('aria-expanded', 'false');
  if (!role) return;
  b.classList.remove('is-seen', 'team-mafia', 'team-neutral', 'team-citizen');
  b.classList.add(`team-${role.team}`);
  b.querySelector('.role-btn-icon').innerHTML = iconSvg(role.iconId ?? 'dot');
  b.setAttribute('aria-label', `내 직업 보기 (${role.name})`);
  $('role-pop-name').textContent = role.name;
  $('role-pop-name').style.color = teamColor(role.team);
  $('role-pop-desc').textContent = role.description ?? '';
  $('role-pop').style.color = teamColor(role.team);
}

function toggleRolePop(open) {
  const pop = $('role-pop');
  const was = !pop.classList.contains('hidden');
  const next = open ?? !was;
  show(pop, next);
  if (was && !next) sfx('unselect');
  $('hud-role').setAttribute('aria-expanded', String(next));
  if (next) { $('hud-role').classList.add('is-seen'); sfx('rolePop'); }
}

/** 터치 기기면 조이스틱/액션 버튼, 아니면 키 안내 */
export function setTouchMode(on) {
  $('hud').classList.toggle('is-touch', on);
  show($('joystick-zone'), on);
  show($('key-hints'), !on);
}

/** 가까운 상호작용 대상 위에 프롬프트 */
export function setPrompt(cam, target) {
  const p = $('prompt');
  const use = $('act-use');
  use.classList.toggle('is-ready', !!target);
  if (!target) { show(p, false); return; }
  const s = worldToScreen(cam, target.x, target.y - 26);
  p.style.left = `${s.x}px`;
  p.style.top = `${s.y}px`;
  $('prompt-text').textContent = target.label;
  show(p, true);
}

export function isOverlayOpen(id) {
  return !$(id).classList.contains('hidden');
}

export function initHud({ onMapToggle, onLowSpec, onBack, onDebug }) {
  $('hud-role').addEventListener('click', (e) => { e.stopPropagation(); toggleRolePop(); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#hud-role, #role-pop')) toggleRolePop(false); });
  setTouchMode(isTouch());
  $('btn-map').addEventListener('click', onMapToggle);
  $('btn-map-close').addEventListener('click', onMapToggle);
  $('minimap').addEventListener('click', onMapToggle);
  $('map-overlay').addEventListener('click', (e) => { if (e.target.id === 'map-overlay') onMapToggle(); });

  const menu = $('menu-overlay');
  $('btn-settings').addEventListener('click', () => { syncMenu(); show(menu, true); });
  $('btn-menu-close').addEventListener('click', () => show(menu, false));
  menu.addEventListener('click', (e) => { if (e.target === menu) show(menu, false); });

  const low = $('pref-lowspec'), mini = $('pref-minimap'), rot = $('pref-rotate');
  low.checked = getPref('lowSpec');
  mini.checked = getPref('minimap');
  rot.checked = getPref('rotate');
  show($('minimap'), mini.checked);
  low.addEventListener('change', () => { setPref('lowSpec', low.checked); onLowSpec(); });
  mini.addEventListener('change', () => { setPref('minimap', mini.checked); show($('minimap'), mini.checked); });
  rot.addEventListener('change', () => setForceRotate(rot.checked));
  const music = $('pref-music');
  music.checked = getPref('music') !== false;
  music.addEventListener('change', () => setPref('music', music.checked));

  // 볼륨 슬라이더 (전체 · 효과음 · 배경 음악) — localStorage에 저장, audio.js가 바로 반영
  for (const [id, key] of [['vol-master', 'volMaster'], ['vol-sfx', 'volSfx'], ['vol-music', 'volMusic']]) {
    const input = $(id), label = $(`${id}-v`);
    const sync = () => { input.value = String(Math.round((getPref(key) ?? 1) * 100)); label.textContent = `${input.value}%`; };
    sync();
    input.addEventListener('input', () => { setPref(key, Number(input.value) / 100); label.textContent = `${input.value}%`; });
    input.addEventListener('change', () => sfx('click'));
  }
  // 첫 화면 설정에서 바꾼 값도 메뉴를 열 때 다시 맞춘다
  const syncMenu = () => {
    low.checked = getPref('lowSpec'); mini.checked = getPref('minimap'); music.checked = getPref('music') !== false;
    for (const [id, key] of [['vol-master', 'volMaster'], ['vol-sfx', 'volSfx'], ['vol-music', 'volMusic']]) { $(id).value = String(Math.round((getPref(key) ?? 1) * 100)); $(`${id}-v`).textContent = `${$(id).value}%`; }
  };

  const mute = $('btn-mute');
  const syncMute = () => { setIcon(mute, getPref('muted') ? 'mute' : 'sound'); mute.setAttribute('aria-label', getPref('muted') ? '소리 켜기' : '음소거'); };
  syncMute();
  mute.addEventListener('click', () => { setPref('muted', !getPref('muted')); syncMute(); });

  $('btn-back').addEventListener('click', () => onBack('menu'));
  $('btn-back-2').addEventListener('click', () => onBack('over'));
  for (const b of document.querySelectorAll('[data-debug]')) b.addEventListener('click', () => { show(menu, false); onDebug(b.dataset.debug); });
}
