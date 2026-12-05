// 사용자 환경설정(localStorage). 게임 규칙이 아니라 이 기기에서의 표시 방식만 담는다.
const KEY = 'mafia11.prefs';
const DEFAULTS = { lowSpec: false, minimap: true, rotate: false, muted: false, music: true, volMaster: 0.8, volSfx: 1, volMusic: 0.8 };
let prefs = { ...DEFAULTS };
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* 손상된 값 무시 */ }
const listeners = new Set();

export function getPref(k) { return prefs[k]; }
export function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* 저장 불가 무시 */ }
  for (const fn of listeners) fn(k, v);
}
export function onPrefChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** 저사양 모드의 캔버스 내부 해상도 배율 — CSS 크기보다 작게 그려서 늘린다(칠할 픽셀 수 ≈ 0.36배) */
export const LOW_SPEC_SCALE = 0.6;

/** 캔버스 DPR: 최대 2, 저사양 모드에서는 0.6 (그래픽 가속이 약한 노트북에서 픽셀 채우기가 가장 비싸다) */
export function canvasDpr() {
  return prefs.lowSpec ? LOW_SPEC_SCALE : Math.min(window.devicePixelRatio || 1, 2);
}
