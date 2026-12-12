// 효과음 — 파일 없이 WebAudio로 합성한다. 음소거 설정(prefs 'muted')을 따른다.
// 브라우저 정책상 첫 사용자 입력 전에는 소리가 나지 않으므로, 첫 클릭/키 입력에서 컨텍스트를 연다.
// 이름 목록은 아래 SOUNDS 객체. 배경 음악은 music.js(같은 오디오 출력을 쓴다).
import { bindAudio, canPlay } from './audio.js';

let ac = null;
let master = null;
let sfxBus = null; // 효과음 → sfxBus(효과음 볼륨) → master(전체 볼륨·음소거). 배경 음악은 master로 바로
let gainMul = 1; // sfx(name, { volume }) — 거리에 따라 작게 (총소리)

function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = 0.5;
  sfxBus = ac.createGain();
  sfxBus.connect(master);
  const comp = ac.createDynamicsCompressor();
  master.connect(comp).connect(ac.destination);
  bindAudio(ac, master, sfxBus);
  return ac;
}

/** music.js용: 열린 오디오 컨텍스트와 마스터 출력 (아직 첫 입력 전이면 null) */
export function audioOut() {
  const a = ctx();
  return a ? { ac: a, master } : null;
}

const unlockListeners = new Set();
export function onAudioUnlock(fn) { unlockListeners.add(fn); }

let unlocked = false;
const fireUnlock = () => { if (unlocked) return; unlocked = true; for (const fn of unlockListeners) fn(); };
function unlock() {
  const a = ctx();
  if (!a) return;
  if (a.state === 'suspended') a.resume().then(fireUnlock).catch(() => {});
  else if (a.state === 'running') fireUnlock();
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { capture: true, passive: true });

/** 톤 하나: 주파수 f0 → f1, 길이 dur(초), 파형, 음량 v, 시작 지연 at */
function tone(a, { f0, f1 = f0, dur = 0.15, type = 'sine', v = 0.3, at = 0, attack = 0.005 }) {
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const gn = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * gainMul), t + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(sfxBus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise(a, { dur = 0.2, v = 0.3, at = 0, freq = 1200, q = 0.8, type = 'bandpass', sweep = null }) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * gainMul), t + 0.01);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gn).connect(sfxBus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const SOUNDS = {
  click: (a) => tone(a, { f0: 900, f1: 700, dur: 0.05, type: 'triangle', v: 0.12 }),
  tick: (a) => tone(a, { f0: 1300, dur: 0.04, type: 'square', v: 0.05 }),
  chat: (a) => tone(a, { f0: 760, f1: 980, dur: 0.07, type: 'sine', v: 0.1 }),
  deny: (a) => { tone(a, { f0: 220, dur: 0.09, type: 'square', v: 0.08 }); tone(a, { f0: 180, dur: 0.12, type: 'square', v: 0.08, at: 0.1 }); },
  kill: (a) => {
    noise(a, { dur: 0.25, v: 0.45, freq: 2200, sweep: 300, q: 1.2 });
    tone(a, { f0: 160, f1: 50, dur: 0.3, type: 'sawtooth', v: 0.25 });
  },
  death: (a) => {
    tone(a, { f0: 440, f1: 110, dur: 0.9, type: 'triangle', v: 0.25 });
    tone(a, { f0: 220, f1: 55, dur: 1.1, type: 'sine', v: 0.25, at: 0.08 });
  },
  report: (a) => {
    for (let i = 0; i < 3; i++) tone(a, { f0: 880, f1: 660, dur: 0.16, type: 'square', v: 0.14, at: i * 0.2 });
    noise(a, { dur: 0.5, v: 0.12, freq: 600, sweep: 2400, at: 0 });
  },
  alarm: (a) => {
    for (let i = 0; i < 3; i++) tone(a, { f0: 520, f1: 1040, dur: 0.32, type: 'sawtooth', v: 0.12, at: i * 0.36 });
  },
  vote: (a) => { tone(a, { f0: 600, dur: 0.06, type: 'triangle', v: 0.18 }); tone(a, { f0: 900, dur: 0.1, type: 'triangle', v: 0.18, at: 0.07 }); },
  voteIn: (a) => tone(a, { f0: 520, f1: 560, dur: 0.08, type: 'sine', v: 0.1 }),
  eject: (a) => {
    noise(a, { dur: 1.4, v: 0.3, freq: 300, sweep: 4000, q: 0.6, type: 'lowpass' });
    tone(a, { f0: 300, f1: 70, dur: 1.2, type: 'sine', v: 0.2, at: 0.1 });
  },
  // 추방 문구 타자: 낮은 사각파 세 번이 빠르게 떨리는 '뜨드득' + 아주 짧은 지직 — 방송 텔레타이프 느낌
  type: (a) => {
    const f = 150 + Math.random() * 40;
    for (let i = 0; i < 3; i++) tone(a, { f0: f - i * 12, dur: 0.014, type: 'square', v: 0.06, at: i * 0.016, attack: 0.002 });
    noise(a, { dur: 0.03, v: 0.035, freq: 2400, q: 1.4 });
  },
  noEject: (a) => { tone(a, { f0: 392, dur: 0.18, type: 'triangle', v: 0.15 }); tone(a, { f0: 330, dur: 0.3, type: 'triangle', v: 0.15, at: 0.2 }); },
  step: (a) => tone(a, { f0: 660, f1: 880, dur: 0.09, type: 'triangle', v: 0.14 }),
  mission: (a) => [523, 659, 784, 1047].forEach((f, i) => tone(a, { f0: f, dur: 0.16, type: 'triangle', v: 0.16, at: i * 0.07 })),
  vent: (a) => {
    noise(a, { dur: 0.22, v: 0.35, freq: 500, sweep: 140, q: 2, type: 'bandpass' });
    tone(a, { f0: 140, f1: 70, dur: 0.18, type: 'square', v: 0.08 });
  },
  // ── 상호작용 (5단계 추가) ──
  select: (a) => tone(a, { f0: 720, f1: 820, dur: 0.06, type: 'triangle', v: 0.12 }),
  unselect: (a) => tone(a, { f0: 700, f1: 560, dur: 0.06, type: 'triangle', v: 0.1 }),
  voteStart: (a) => { tone(a, { f0: 196, dur: 0.6, type: 'triangle', v: 0.2 }); tone(a, { f0: 294, dur: 0.6, type: 'triangle', v: 0.14, at: 0.12 }); tone(a, { f0: 392, dur: 0.7, type: 'sine', v: 0.12, at: 0.24 }); },
  skipReq: (a) => { tone(a, { f0: 520, dur: 0.07, type: 'triangle', v: 0.13 }); tone(a, { f0: 780, dur: 0.09, type: 'triangle', v: 0.13, at: 0.07 }); },
  skipCancel: (a) => { tone(a, { f0: 780, dur: 0.07, type: 'triangle', v: 0.11 }); tone(a, { f0: 520, dur: 0.09, type: 'triangle', v: 0.11, at: 0.07 }); },
  skipIn: (a) => tone(a, { f0: 640, f1: 700, dur: 0.06, type: 'sine', v: 0.08 }),
  modalOpen: (a) => { tone(a, { f0: 330, f1: 660, dur: 0.12, type: 'triangle', v: 0.13 }); noise(a, { dur: 0.1, v: 0.06, freq: 3000, q: 1 }); },
  modalClose: (a) => tone(a, { f0: 600, f1: 300, dur: 0.1, type: 'triangle', v: 0.1 }),
  wireGrab: (a) => tone(a, { f0: 420, dur: 0.04, type: 'square', v: 0.06 }),
  wireOk: (a) => { tone(a, { f0: 880, dur: 0.05, type: 'square', v: 0.07 }); noise(a, { dur: 0.06, v: 0.12, freq: 5000, q: 2 }); },
  wireBad: (a) => { noise(a, { dur: 0.14, v: 0.2, freq: 1800, q: 4 }); tone(a, { f0: 140, dur: 0.12, type: 'sawtooth', v: 0.07 }); },
  // 삼키기(꿀꺽): 낮게 떨어지는 사인 + 젖은 저역 잡음
  gulp: (a) => { tone(a, { f0: 260, f1: 70, dur: 0.32, type: 'sine', v: 0.32 }); noise(a, { dur: 0.25, v: 0.22, freq: 380, sweep: 120, q: 3, type: 'lowpass' }); tone(a, { f0: 140, f1: 60, dur: 0.18, type: 'triangle', v: 0.18, at: 0.22 }); },
  // 휘파람: 위로 미끄러지는 두 음 (휘슬블로어 — 범인을 알게 된 한 명에게만)
  whistle: (a) => { tone(a, { f0: 1500, f1: 2300, dur: 0.22, type: 'sine', v: 0.16, attack: 0.02 }); tone(a, { f0: 1700, f1: 2900, dur: 0.38, type: 'sine', v: 0.18, at: 0.26, attack: 0.02 }); noise(a, { dur: 0.6, v: 0.03, freq: 2600, q: 6 }); },
  // 스위치(딸깍)·필터 뽑기(쉭) — 미니게임
  switchOn: (a) => { tone(a, { f0: 1500, dur: 0.025, type: 'square', v: 0.07 }); tone(a, { f0: 700, dur: 0.05, type: 'triangle', v: 0.08, at: 0.02 }); },
  switchOff: (a) => { tone(a, { f0: 1100, dur: 0.025, type: 'square', v: 0.06 }); tone(a, { f0: 420, dur: 0.05, type: 'triangle', v: 0.07, at: 0.02 }); },
  filterPull: (a) => { noise(a, { dur: 0.22, v: 0.22, freq: 900, sweep: 3200, q: 1.2 }); tone(a, { f0: 260, f1: 520, dur: 0.12, type: 'triangle', v: 0.08 }); },
  holdTick: (a) => tone(a, { f0: 300 + Math.random() * 20, dur: 0.05, type: 'sine', v: 0.06 }),
  ventIn: (a) => { noise(a, { dur: 0.25, v: 0.35, freq: 600, sweep: 120, q: 2 }); tone(a, { f0: 220, f1: 60, dur: 0.25, type: 'square', v: 0.08 }); },
  ventOut: (a) => { noise(a, { dur: 0.25, v: 0.35, freq: 150, sweep: 700, q: 2 }); tone(a, { f0: 70, f1: 220, dur: 0.22, type: 'square', v: 0.08 }); },
  ventMove: (a) => { noise(a, { dur: 0.35, v: 0.18, freq: 300, sweep: 900, q: 1.5, type: 'lowpass' }); tone(a, { f0: 120, f1: 160, dur: 0.3, type: 'triangle', v: 0.1 }); },
  ability: (a) => { noise(a, { dur: 0.12, v: 0.2, freq: 3500, sweep: 800, q: 1 }); },
  press: (a) => { tone(a, { f0: 180, dur: 0.08, type: 'square', v: 0.12 }); noise(a, { dur: 0.05, v: 0.12, freq: 2500 }); },
  prompt: (a) => tone(a, { f0: 1200, dur: 0.05, type: 'sine', v: 0.04 }),
  // 내 발소리(나에게만): 바닥에 닿는 낮은 쿵 + 신발 끌림. 걸음마다 높이·세기가 조금씩 다르다
  foot: (a) => {
    const k = 0.85 + Math.random() * 0.3;
    tone(a, { f0: 105 * k, f1: 52, dur: 0.075, type: 'sine', v: 0.1 * k });
    noise(a, { dur: 0.06, v: 0.07 + Math.random() * 0.03, freq: 380 + Math.random() * 160, q: 0.9, type: 'lowpass' });
  },
  // 복도(철망 바닥): 쿵 + 금속 철망이 살짝 울리는 소리
  footMetal: (a) => {
    const k = 0.85 + Math.random() * 0.3;
    tone(a, { f0: 120 * k, f1: 60, dur: 0.07, type: 'sine', v: 0.09 * k });
    noise(a, { dur: 0.05, v: 0.06, freq: 520, q: 0.9, type: 'lowpass' });
    noise(a, { dur: 0.09, v: 0.022 + Math.random() * 0.012, freq: 2300 + Math.random() * 700, q: 5, type: 'bandpass', at: 0.004 });
  },
  send: (a) => tone(a, { f0: 600, f1: 900, dur: 0.06, type: 'sine', v: 0.08 }),
  ready: (a) => { tone(a, { f0: 660, dur: 0.07, type: 'triangle', v: 0.12 }); tone(a, { f0: 990, dur: 0.1, type: 'triangle', v: 0.12, at: 0.08 }); },
  reveal: (a) => { tone(a, { f0: 110, f1: 55, dur: 1.2, type: 'sine', v: 0.3 }); noise(a, { dur: 0.9, v: 0.12, freq: 200, sweep: 3000, q: 0.8 }); },
  // 총소리: 날카로운 파열 + 낮은 쿵 + 짧은 잔향(먼 거리에서는 volume으로 작게)
  gunshot: (a) => {
    noise(a, { dur: 0.09, v: 0.9, freq: 2600, q: 0.6, type: 'highpass' });
    noise(a, { dur: 0.35, v: 0.55, freq: 900, sweep: 160, q: 0.7, type: 'lowpass' });
    tone(a, { f0: 140, f1: 38, dur: 0.3, type: 'sine', v: 0.6 });
    noise(a, { dur: 0.5, v: 0.12, freq: 600, sweep: 200, q: 0.6, type: 'lowpass', at: 0.12 });
  },
  infect: (a) => { [0, 0.07, 0.15].forEach((at, i) => tone(a, { f0: 180 + i * 60, f1: 90, dur: 0.12, type: 'sine', v: 0.14, at })); noise(a, { dur: 0.3, v: 0.12, freq: 500, sweep: 250, q: 3, type: 'lowpass' }); },
  plague: (a) => { tone(a, { f0: 220, f1: 110, dur: 0.8, type: 'sawtooth', v: 0.08 }); tone(a, { f0: 233, f1: 104, dur: 0.8, type: 'sawtooth', v: 0.08 }); noise(a, { dur: 0.6, v: 0.1, freq: 400, q: 2, type: 'lowpass' }); },
  // ── 게임 시작 ~ 인게임 들어가기 사이 전환 ──
  // 출발: 선체 전원이 올라가는 낮은 스웰 + 공기 흐름
  launch: (a) => { tone(a, { f0: 55, f1: 110, dur: 1.1, type: 'sawtooth', v: 0.07, attack: 0.25 }); tone(a, { f0: 110, f1: 220, dur: 0.9, type: 'triangle', v: 0.1, attack: 0.2, at: 0.1 }); noise(a, { dur: 1.0, v: 0.08, freq: 300, sweep: 1800, q: 0.7, type: 'lowpass' }); },
  // 실루엣이 하나씩 켜질 때 — 순서(opt.i)에 따라 조금씩 높아지는 작은 점등음
  lineup: (a, o) => tone(a, { f0: 420 + (o?.i ?? 0) * 38, dur: 0.05, type: 'sine', v: 0.06 }),
  // 카운트다운 숫자: 계기판 삑(마지막은 한 음 높게)
  count: (a, o) => { const last = o?.last; tone(a, { f0: last ? 988 : 660, dur: last ? 0.16 : 0.1, type: 'square', v: 0.06 }); tone(a, { f0: last ? 494 : 330, dur: 0.12, type: 'triangle', v: 0.08 }); },
  // 직업 카드가 열릴 때 팀별 짧은 화음(본인 화면에서만 — 이미 받은 정보)
  stingCrew: (a) => [392, 494, 587, 784].forEach((f, i) => tone(a, { f0: f, dur: 0.5, type: 'triangle', v: 0.1, at: i * 0.05, attack: 0.01 })),
  stingMafia: (a) => { [98, 117, 139].forEach((f, i) => tone(a, { f0: f, dur: 1.0, type: 'sawtooth', v: 0.07, at: i * 0.06, attack: 0.03 })); tone(a, { f0: 49, dur: 1.2, type: 'sine', v: 0.22 }); },
  stingNeutral: (a) => [440, 554, 622, 784].forEach((f, i) => tone(a, { f0: f, f1: f * 0.98, dur: 0.45, type: 'sine', v: 0.1, at: i * 0.09 })),
  mate: (a) => tone(a, { f0: 640, f1: 720, dur: 0.07, type: 'triangle', v: 0.08 }),
  // 게임 화면으로 들어갈 때: 에어록 쉭 + 철컥
  enterGame: (a) => { noise(a, { dur: 0.55, v: 0.18, freq: 4000, sweep: 600, q: 0.8 }); tone(a, { f0: 160, f1: 70, dur: 0.16, type: 'square', v: 0.1, at: 0.42 }); noise(a, { dur: 0.06, v: 0.14, freq: 2200, q: 2, at: 0.42 }); },
  // 방(대기실)에 들어감: 짧은 도킹 철컥
  dock: (a) => { tone(a, { f0: 240, f1: 120, dur: 0.12, type: 'square', v: 0.08 }); noise(a, { dur: 0.08, v: 0.12, freq: 2600, q: 2, at: 0.02 }); tone(a, { f0: 520, f1: 780, dur: 0.1, type: 'triangle', v: 0.08, at: 0.12 }); },
  join: (a) => { tone(a, { f0: 520, dur: 0.06, type: 'triangle', v: 0.09 }); tone(a, { f0: 780, dur: 0.08, type: 'triangle', v: 0.09, at: 0.06 }); },
  leave: (a) => { tone(a, { f0: 700, dur: 0.06, type: 'triangle', v: 0.08 }); tone(a, { f0: 470, dur: 0.09, type: 'triangle', v: 0.08, at: 0.06 }); },
  // 판이 옆으로 쓱 들어오고/빠짐 (체험 직업 바꾸기·지도·시트)
  slideIn: (a) => noise(a, { dur: 0.28, v: 0.12, freq: 700, sweep: 3200, q: 0.9 }),
  slideOut: (a) => noise(a, { dur: 0.24, v: 0.1, freq: 3000, sweep: 600, q: 0.9 }),
  // 체험 봇 리셋: 불이 꺼졌다가 다시 켜짐
  powerDown: (a) => { tone(a, { f0: 220, f1: 40, dur: 0.6, type: 'sawtooth', v: 0.07 }); noise(a, { dur: 0.5, v: 0.08, freq: 1200, sweep: 150, q: 1, type: 'lowpass' }); },
  powerUp: (a) => { tone(a, { f0: 60, f1: 240, dur: 0.5, type: 'sawtooth', v: 0.06 }); [0.32, 0.4].forEach((at) => noise(a, { dur: 0.04, v: 0.12, freq: 3000, q: 3, at })); tone(a, { f0: 880, dur: 0.12, type: 'sine', v: 0.06, at: 0.46 }); },
  // 결과 무대에 한 명씩 올라설 때
  stand: (a, o) => tone(a, { f0: 330 + (o?.i ?? 0) * 45, f1: 400 + (o?.i ?? 0) * 45, dur: 0.08, type: 'triangle', v: 0.08 }),
  rolePop: (a) => tone(a, { f0: 880, f1: 1320, dur: 0.08, type: 'triangle', v: 0.1 }),
  win: (a) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, { f0: f, dur: 0.35, type: 'triangle', v: 0.16, at: i * 0.11 })),
  lose: (a) => [392, 349, 311, 262].forEach((f, i) => tone(a, { f0: f, dur: 0.45, type: 'triangle', v: 0.16, at: i * 0.18 })),
};

/**
 * 효과음 재생. 음소거·볼륨 0·같은 소리 60ms 이내·동시 재생 8개 초과면 건너뛴다(audio.js canPlay).
 * @param {{ volume?: number, i?: number, last?: boolean }} [opt] volume 0~1 (기본 1) · i/last = 소리별 변형(순서·마지막)
 */
export function sfx(name, opt) {
  const fn = SOUNDS[name];
  if (!fn) return;
  const a = ctx();
  if (!a || a.state !== 'running') return;
  if (!canPlay(name)) return;
  gainMul = Math.max(0, Math.min(1, opt?.volume ?? 1));
  try { fn(a, opt); } catch { /* 오디오 실패는 게임에 영향 없음 */ }
  gainMul = 1;
}
