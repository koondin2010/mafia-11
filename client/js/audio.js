// 오디오 중앙 관리 — 기존 sound.js(효과음)·music.js(배경 음악) 위에 얹는 얇은 층. 재생 코드는 그대로 둔다.
//  - 첫 터치/키 입력에서 오디오 컨텍스트 잠금 해제(iOS·크롬 자동재생 정책) — sound.js의 unlock이 이 모듈을 통해 묶인다
//  - 마스터 · 효과음 · 배경 음악 볼륨(0~1) + 음소거 (prefs: volMaster · volSfx · volMusic · muted, localStorage)
//  - 탭이 숨겨지면 오디오 컨텍스트를 멈추고 돌아오면 재개
//  - 같은 소리 최소 간격(60ms) + 동시 재생 수 상한(8)으로 중첩 폭주 방지
//  - 연출 강도: 저사양 모드·prefers-reduced-motion에 따라 화면 흔들림·파티클·큰 섬광을 끈다(effects())
import { getPref, onPrefChange } from './prefs.js';

const MIN_GAP_MS = 60;
const MAX_VOICES = 8;
const VOICE_MS = 450; // 효과음 하나가 울린다고 보는 시간(동시 재생 수 계산용)
const MASTER_BASE = 0.5; // 기존 sound.js 마스터 레벨

let bound = null; // { ac, master, sfxBus }
const lastPlayed = new Map();
let active = []; // 재생 중으로 보는 효과음의 끝 시각

const vol = (k, d) => {
  const v = Number(getPref(k));
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d;
};
export const volumes = () => ({ master: vol('volMaster', 0.8), sfx: vol('volSfx', 1), music: vol('volMusic', 0.8) });

function applyGains() {
  if (!bound) return;
  const { ac, master, sfxBus } = bound;
  const v = volumes();
  const muted = !!getPref('muted');
  master.gain.setTargetAtTime(muted ? 0 : MASTER_BASE * v.master, ac.currentTime, 0.03);
  sfxBus.gain.setTargetAtTime(v.sfx, ac.currentTime, 0.03);
}

/** sound.js가 컨텍스트를 만들 때 한 번 부른다 */
export function bindAudio(ac, master, sfxBus) {
  bound = { ac, master, sfxBus };
  applyGains();
}

/** 효과음을 지금 울려도 되는가 (음소거·간격·동시 재생 상한) */
export function canPlay(name, now = performance.now()) {
  if (getPref('muted') || volumes().master === 0 || volumes().sfx === 0) return false;
  if (now - (lastPlayed.get(name) ?? -1e9) < MIN_GAP_MS) return false;
  active = active.filter((t) => t > now);
  if (active.length >= MAX_VOICES) return false;
  lastPlayed.set(name, now);
  active.push(now + VOICE_MS);
  return true;
}

/* ───── 연출 강도 (접근성·저사양) ───── */

const reducedQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const reducedMotion = () => !!reducedQuery?.matches;

/** 화면 흔들림·큰 섬광은 reduced-motion이나 저사양이면 끄고, 파티클(튀김 방울·감염 방울)은 저사양이면 끈다 */
export function effects() {
  const low = !!getPref('lowSpec');
  const reduced = reducedMotion();
  return { shake: !low && !reduced, particles: !low, bigFlash: !reduced };
}

onPrefChange((k) => { if (['muted', 'volMaster', 'volSfx'].includes(k)) applyGains(); });

// 탭이 숨겨지면 멈춘다(배터리·다른 탭 방해 방지). 돌아오면 재개
document.addEventListener('visibilitychange', () => {
  if (!bound) return;
  if (document.hidden) bound.ac.suspend?.().catch(() => {});
  else bound.ac.resume?.().catch(() => {});
});
