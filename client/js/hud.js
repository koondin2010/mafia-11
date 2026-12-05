// 게임 HUD — 현재 방 라벨, 직업 배지, 상호작용 프롬프트, 지도/설정 오버레이, 터치/키 안내.
// 미션 진행 바와 긴급 회의 쿨타임 표시는 자리만 만들어 숨겨 둔다(4·5단계에서 채움).
import { $, show } from './dom.js';
import { setIcon } from './icons.js';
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

export function setRoleBadge(role) {
  const b = $('hud-role');
  if (!role) { b.textContent = ''; return; }
  b.textContent = role.name;
  b.style.color = role.team === 'mafia' ? 'var(--mafia)' : 'var(--crew)';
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
  setTouchMode(isTouch());
  $('btn-map').addEventListener('click', onMapToggle);
  $('btn-map-close').addEventListener('click', onMapToggle);
  $('minimap').addEventListener('click', onMapToggle);
  $('map-overlay').addEventListener('click', (e) => { if (e.target.id === 'map-overlay') onMapToggle(); });

  const menu = $('menu-overlay');
  $('btn-settings').addEventListener('click', () => show(menu, true));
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

  const mute = $('btn-mute');
  const syncMute = () => { setIcon(mute, getPref('muted') ? 'mute' : 'sound'); mute.setAttribute('aria-label', getPref('muted') ? '소리 켜기' : '음소거'); };
  syncMute();
  mute.addEventListener('click', () => { setPref('muted', !getPref('muted')); syncMute(); });

  $('btn-back').addEventListener('click', onBack);
  $('btn-back-2').addEventListener('click', onBack);
  for (const b of document.querySelectorAll('[data-debug]')) b.addEventListener('click', () => { show(menu, false); onDebug(b.dataset.debug); });
}
