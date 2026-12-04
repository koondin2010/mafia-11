// 가로 화면 관리 — 세로 안내, 강제 회전(fallback), 가로 잠금 시도, 전체화면.
// ★ 포인터/터치 좌표를 쓰는 코드는 반드시 toLocalPoint()를 거친다(강제 회전 시 좌표 변환).
import { getPref, setPref } from './prefs.js';

const html = document.documentElement;
const portraitMQ = matchMedia('(orientation: portrait)');
const listeners = new Set();

export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
export const isRotated = () => html.classList.contains('rotated');

/**
 * 화면 좌표(clientX/Y) → #app 내부(가로 UI 기준) 좌표.
 * 강제 회전은 translateX(100vw) rotate(90deg) 이므로 역변환: x = clientY, y = W - clientX
 */
export function toLocalPoint(clientX, clientY) {
  if (!isRotated()) return { x: clientX, y: clientY };
  return { x: clientY, y: window.innerWidth - clientX };
}

/** #app 내부(가로 UI) 기준 뷰포트 크기 */
export function localViewport() {
  return isRotated()
    ? { w: window.innerHeight, h: window.innerWidth }
    : { w: window.innerWidth, h: window.innerHeight };
}

/** 요소의 로컬 좌표계 기준 위치(회전 무관) */
export function localRect(el) {
  let x = 0, y = 0;
  for (let n = el; n && n.id !== 'app'; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

export function onLayoutChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function apply() {
  const portrait = portraitMQ.matches && isTouch();
  const rotate = portrait && getPref('rotate');
  html.classList.toggle('rotated', rotate);
  document.getElementById('rotate-overlay')?.classList.toggle('hidden', !portrait || rotate);
  for (const fn of listeners) fn();
}

export function setForceRotate(on) {
  setPref('rotate', on);
  apply();
}

/* ── 전체화면 / 가로 잠금 ── */

export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export async function toggleFullscreen() {
  try {
    if (isFullscreen()) await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
    else await enterFullscreen();
  } catch { /* 지원 안 함 */ }
}

async function enterFullscreen() {
  const el = document.documentElement;
  await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
  try { await screen.orientation?.lock?.('landscape'); } catch { /* iOS 등: 조용히 무시 */ }
}

function firstTouchLock() {
  // 안드로이드 크롬: 첫 터치 때 전체화면 + 가로 잠금 시도. 실패해도 조용히 무시.
  if (!isTouch() || !screen.orientation?.lock || !document.fullscreenEnabled) return;
  enterFullscreen().catch(() => {});
}

export function initOrientation() {
  portraitMQ.addEventListener?.('change', apply);
  window.addEventListener('resize', apply);
  document.getElementById('btn-force-rotate')?.addEventListener('click', () => setForceRotate(true));
  window.addEventListener('pointerdown', firstTouchLock, { once: true, capture: true });
  const fsChange = () => { for (const fn of listeners) fn(); };
  document.addEventListener('fullscreenchange', fsChange);
  document.addEventListener('webkitfullscreenchange', fsChange);
  apply();
}
