// 사용자 환경설정(localStorage). 게임 규칙이 아니라 이 기기에서의 표시 방식만 담는다.
const KEY = 'mafia11.prefs';
const DEFAULTS = { lowSpec: false, minimap: true, rotate: false, muted: false, music: true };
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

/** 캔버스 DPR: 최대 2, 저사양 모드에서는 1 */
export function canvasDpr() {
  return prefs.lowSpec ? 1 : Math.min(window.devicePixelRatio || 1, 2);
}
