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
// iOS 사파리는 pointerdown·touchstart를 "사용자 동작"으로 치지 않아 거기서 resume()하면 거부된다
// → 손을 뗄 때(touchend·pointerup·click)와 키 입력에서 다시 시도한다. 열릴 때까지 매번 시도하고,
//   탭 전환·전화 등으로 'suspended'·'interrupted'가 되면 다음 입력에서 다시 깨운다.
function unlock() {
  const a = ctx();
  if (!a) return;
  if (a.state !== 'running') a.resume().then(() => { if (a.state === 'running') fireUnlock(); }).catch(() => {});
  else fireUnlock();
}
for (const ev of ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
/** 오프닝 시작처럼 "이 입력에서 바로 소리를 열고, 열린 뒤에 시작해야 할 때" → Promise<열렸는지> (최대 0.5초 기다림) */
export function unlockAudio() {
  const a = ctx();
  if (!a) return Promise.resolve(false);
  if (a.state === 'running') { fireUnlock(); return Promise.resolve(true); }
  return new Promise((res) => {
    const to = setTimeout(() => res(a.state === 'running'), 500);
    a.resume().then(() => { clearTimeout(to); if (a.state === 'running') fireUnlock(); res(a.state === 'running'); })
      .catch(() => { clearTimeout(to); res(false); });
  });
}
export const audioRunning = () => !!ac && ac.state === 'running';

let out = null; // 잠깐 다른 출력으로 보낼 때(오프닝 악보 — 건너뛰면 한 번에 끈다). 기본은 sfxBus
const dest = () => out || sfxBus;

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
  o.connect(gn).connect(dest());
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise(a, { dur = 0.2, v = 0.3, at = 0, freq = 1200, q = 0.8, type = 'bandpass', sweep = null, attack = 0.01 }) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true; // 1초 버퍼 — 긴 바람 소리도 끊기지 않게
  const f = a.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * gainMul), t + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gn).connect(dest());
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** 안의 소리들을 포화(tanh) 한 단에 모아 보낸다 — 크고 꽉 찬 타격음용 */
function withDrive(a, drive, fn) {
  const n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(x * drive) / Math.tanh(drive); }
  const sh = a.createWaveShaper(); sh.curve = curve; sh.oversample = '2x';
  const prev = out;
  sh.connect(prev || sfxBus);
  out = sh;
  try { fn(); } finally { out = prev; }
}

/** 안의 소리들에 긴 울림(합성 잔향) — 시작 연출처럼 크고 넓은 장면용. 마른 소리도 그대로 함께 나간다 */
let verbIR = null;
function withVerb(a, wet, fn) {
  if (!verbIR) {
    const len = Math.floor(a.sampleRate * 2.8);
    verbIR = a.createBuffer(2, len, a.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = verbIR.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
  }
  const target = out || sfxBus;
  const input = a.createGain();
  const conv = a.createConvolver(); conv.buffer = verbIR;
  const wetG = a.createGain(); wetG.gain.value = wet;
  input.connect(target);
  input.connect(conv).connect(wetG).connect(target);
  const prev = out;
  out = input;
  try { fn(); } finally { out = prev; }
}

/** 금관 같은 화음: 음마다 톱니 세 겹(살짝 어긋나게) → 열렸다 닫히는 로우패스 → 부풀었다 사라지는 음량 */
function brass(a, notes, { at = 0, dur = 2, v = 0.05, attack = 0.5, open = 2600 }) {
  const t = a.currentTime + at;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.9;
  f.frequency.setValueAtTime(260, t);
  f.frequency.exponentialRampToValueAtTime(open, t + attack);
  f.frequency.exponentialRampToValueAtTime(700, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * gainMul), t + attack);
  g.gain.setValueAtTime(Math.max(0.0002, v * gainMul), t + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(dest());
  for (const fr of notes) for (const d of [-9, 0, 8]) {
    const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = d;
    o.connect(f); o.start(t); o.stop(t + dur + 0.05);
  }
}

/** 팀파니: 높게 때려서 떨어지는 사인 + 긴 몸통 + 가죽 노이즈 */
function timpani(a, { at = 0, f = 65, v = 0.32, dur = 1.4 }) {
  tone(a, { f0: f * 1.7, f1: f, dur: 0.11, type: 'sine', v, at, attack: 0.003 });
  tone(a, { f0: f, f1: f * 0.94, dur, type: 'sine', v: v * 0.85, at: at + 0.01, attack: 0.006 });
  tone(a, { f0: f * 1.5, f1: f * 1.45, dur: dur * 0.5, type: 'sine', v: v * 0.25, at: at + 0.01, attack: 0.006 });
  noise(a, { dur: 0.3, v: v * 0.45, freq: 320, q: 0.8, type: 'lowpass', at, attack: 0.003 });
}

/** 상승음: 노이즈가 위로 쓸려 올라가며 커진다(다음 타격 직전에 끝나게) */
function riser(a, { at = 0, dur = 1.2, v = 0.1, from = 400, to = 6000 }) {
  noise(a, { dur, v, freq: from, sweep: to, q: 1.4, type: 'bandpass', at, attack: dur * 0.9 });
  tone(a, { f0: from / 4, f1: to / 12, dur, type: 'sawtooth', v: v * 0.25, at, attack: dur * 0.85 });
}

/** 호루라기: 주파수 활공 + 28Hz 떨림(음높이·세기) + 입김 노이즈 */
function whistle(a, at = 0) {
  const t = a.currentTime + at, dur = 0.72, v = 0.26 * gainMul;
  const o = a.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(1700, t);
  o.frequency.exponentialRampToValueAtTime(3150, t + 0.16);
  o.frequency.setValueAtTime(3150, t + 0.5);
  o.frequency.exponentialRampToValueAtTime(3500, t + dur);
  const lfo = a.createOscillator(); lfo.frequency.value = 28;
  const fDepth = a.createGain(); fDepth.gain.value = 70; lfo.connect(fDepth).connect(o.frequency);
  const am = a.createGain(); am.gain.value = 1;
  const aDepth = a.createGain(); aDepth.gain.value = 0.35; lfo.connect(aDepth).connect(am.gain);
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(v, t + 0.04);
  env.gain.setValueAtTime(v, t + dur - 0.05);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(am).connect(env).connect(dest());
  const h = a.createOscillator(); h.type = 'sine'; // 2배음 살짝 — 쇳소리
  h.frequency.setValueAtTime(3400, t); h.frequency.exponentialRampToValueAtTime(6300, t + 0.16);
  const hg = a.createGain(); hg.gain.value = 0.12; h.connect(hg).connect(am);
  [o, lfo, h].forEach((x) => { x.start(t); x.stop(t + dur + 0.02); });
  noise(a, { dur, v: 0.07, freq: 1700, sweep: 3300, q: 3, at, attack: 0.03 }); // 입김
}

/** 짧은 "삐익" 호루라기(휘슬블로어): 3.1kHz 콩알 떨림 40Hz, 끝이 살짝 올라감 */
function peep(a, at = 0) {
  const t = a.currentTime + at, dur = 0.42, v = 0.2 * gainMul;
  const o = a.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(2900, t);
  o.frequency.exponentialRampToValueAtTime(3150, t + 0.05);
  o.frequency.setValueAtTime(3150, t + dur - 0.12);
  o.frequency.exponentialRampToValueAtTime(3450, t + dur);
  const lfo = a.createOscillator(); lfo.frequency.value = 40;
  const fDepth = a.createGain(); fDepth.gain.value = 110; lfo.connect(fDepth).connect(o.frequency);
  const am = a.createGain(); am.gain.value = 1;
  const aDepth = a.createGain(); aDepth.gain.value = 0.45; lfo.connect(aDepth).connect(am.gain);
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(v, t + 0.015);
  env.gain.setValueAtTime(v, t + dur - 0.04);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(am).connect(env).connect(dest());
  [o, lfo].forEach((x) => { x.start(t); x.stop(t + dur + 0.02); });
  noise(a, { dur, v: 0.05, freq: 3000, q: 4, at, attack: 0.01 }); // 입김
}

/** 총소리 앞의 "탁": 단단한 파열 — 14ms 꽉 유지했다가 70ms에 걸쳐 끊김(지수 감쇠보다 덩어리가 있어 또렷하게 들림) */
function crack(a, at = 0) {
  const t = a.currentTime + at, v = gainMul;
  if (!noiseBuf) noise(a, { dur: 0.001, v: 0.0001 }); // 노이즈 버퍼 준비
  const src = a.createBufferSource(); src.buffer = noiseBuf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 0.9;
  const hs = a.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 5500; hs.gain.value = 6;
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(2.6 * v, t + 0.0008);
  env.gain.setValueAtTime(2.6 * v, t + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
  src.connect(bp).connect(hs).connect(env).connect(dest());
  src.start(t, Math.random() * 0.5); src.stop(t + 0.1);
  const o = a.createOscillator(); o.type = 'triangle'; // 딱딱한 몸통(나무 두드림 같은 짧은 음)
  o.frequency.setValueAtTime(1750, t); o.frequency.exponentialRampToValueAtTime(820, t + 0.07);
  const og = a.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(0.7 * v, t + 0.001);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(og).connect(dest()); o.start(t); o.stop(t + 0.1);
}

/** 총소리 몸통 "탕": 로우패스 폭발 + 저음 펀치 두 겹 + 울림 꼬리, tanh 포화 한 단 */
function gunBoom(a, d = 0) {
  withDrive(a, 2.6, () => {
    noise(a, { dur: 0.05, v: 0.7, freq: 2000, q: 0.5, type: 'lowpass', at: d, attack: 0.001 });
    noise(a, { dur: 0.5, v: 1.0, freq: 1600, sweep: 120, q: 0.9, type: 'lowpass', at: d, attack: 0.001 });
    tone(a, { f0: 125, f1: 34, dur: 0.65, type: 'sine', v: 1.0, at: d, attack: 0.001 });
    tone(a, { f0: 72, f1: 26, dur: 0.85, type: 'triangle', v: 0.85, at: d, attack: 0.002 });
    noise(a, { dur: 1.6, v: 0.34, freq: 420, sweep: 60, q: 0.6, type: 'lowpass', at: d + 0.03, attack: 0.03 });
    noise(a, { dur: 0.8, v: 0.16, freq: 700, sweep: 180, q: 0.7, type: 'lowpass', at: d + 0.16, attack: 0.02 });
  });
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
  // ── 외계 온실·사막 기지 미니게임 ──
  pour: (a) => noise(a, { dur: 0.12, v: 0.1, freq: 1400 + Math.random() * 500, q: 3 }), // 물 붓기(누르는 동안 반복)
  snip: (a) => { noise(a, { dur: 0.04, v: 0.22, freq: 6000, q: 2 }); tone(a, { f0: 2400, f1: 1600, dur: 0.03, type: 'square', v: 0.05 }); },
  bloomNote: (a, o) => { const f = [392, 440, 523, 587, 659, 784][(o?.i ?? 0) % 6]; tone(a, { f0: f, dur: 0.32, type: 'sine', v: 0.16, attack: 0.01 }); tone(a, { f0: f * 2, dur: 0.18, type: 'triangle', v: 0.04 }); },
  seedDrop: (a) => { tone(a, { f0: 1100 + Math.random() * 300, f1: 700, dur: 0.05, type: 'triangle', v: 0.08 }); noise(a, { dur: 0.05, v: 0.06, freq: 4000, q: 2, at: 0.03 }); },
  drip: (a) => tone(a, { f0: 900, f1: 1500, dur: 0.07, type: 'sine', v: 0.1 }),
  pipeTurn: (a) => { tone(a, { f0: 260, dur: 0.05, type: 'square', v: 0.06 }); noise(a, { dur: 0.06, v: 0.08, freq: 1200, q: 3 }); },
  flow: (a) => { noise(a, { dur: 0.7, v: 0.16, freq: 500, sweep: 1400, q: 1, type: 'lowpass' }); tone(a, { f0: 330, f1: 660, dur: 0.4, type: 'sine', v: 0.06 }); },
  servo: (a) => tone(a, { f0: 520 + Math.random() * 60, dur: 0.06, type: 'sawtooth', v: 0.025 }),
  radio: (a) => noise(a, { dur: 0.08, v: 0.05, freq: 2200 + Math.random() * 1500, q: 1 }),
  roverStep: (a) => { tone(a, { f0: 180, dur: 0.04, type: 'square', v: 0.05 }); noise(a, { dur: 0.06, v: 0.05, freq: 700, q: 1.5 }); },
  scaleTip: (a) => { tone(a, { f0: 240, f1: 200, dur: 0.12, type: 'triangle', v: 0.1 }); noise(a, { dur: 0.05, v: 0.06, freq: 3000, q: 3 }); },
  fuseIn: (a) => { tone(a, { f0: 1600, dur: 0.02, type: 'square', v: 0.06 }); tone(a, { f0: 500, dur: 0.06, type: 'triangle', v: 0.08, at: 0.02 }); },
  // 사막 에어록: 해치(남이 지나갈 때도, 보이면) · 내 통과(압력 빠지는 쉭 + 철컥 + 바깥이면 바람) · 질식 3초 웅웅 · 모래 쏟아짐 · 산소통 미니게임
  hatch: (a) => { tone(a, { f0: 140, f1: 70, dur: 0.18, type: 'square', v: 0.07 }); noise(a, { dur: 0.6, v: 0.08, freq: 2200, sweep: 500, q: 0.9, at: 0.05 }); tone(a, { f0: 95, f1: 60, dur: 0.16, type: 'square', v: 0.06, at: 1.05 }); },
  airlock: (a, o) => withVerb(a, 0.3, () => {
    tone(a, { f0: 180, f1: 60, dur: 0.22, type: 'square', v: 0.08 }); noise(a, { dur: 0.08, v: 0.12, freq: 3000, q: 2 }); // 잠금 풀림 철컥
    noise(a, { dur: 0.75, v: 0.16, freq: o?.side === 'out' ? 5000 : 900, sweep: o?.side === 'out' ? 700 : 4500, q: 0.8, at: 0.12, attack: 0.08 }); // 기압 빠짐/참
    tone(a, { f0: 70, dur: 0.9, type: 'sawtooth', v: 0.05, at: 0.1, attack: 0.3 });
    tone(a, { f0: 120, f1: 55, dur: 0.25, type: 'square', v: 0.09, at: 0.85 }); noise(a, { dur: 0.12, v: 0.12, freq: 600, q: 1, type: 'lowpass', at: 0.85 }); // 반대편 해치 쿵
    if (o?.side === 'out') noise(a, { dur: 1.4, v: 0.09, freq: 350, sweep: 900, q: 0.7, type: 'lowpass', at: 1.0, attack: 0.4 }); // 바깥 바람
  }),
  suffocate: (a) => {
    for (let i = 0; i < 4; i++) { tone(a, { f0: 62, f1: 48, dur: 0.6, type: 'sine', v: 0.22 + i * 0.04, at: i * 0.72, attack: 0.18 }); tone(a, { f0: 124, f1: 96, dur: 0.5, type: 'triangle', v: 0.04, at: i * 0.72 + 0.05, attack: 0.15 }); } // 웅 · 웅 (맥박)
    noise(a, { dur: 2.8, v: 0.06, freq: 500, sweep: 150, q: 0.7, type: 'lowpass', attack: 0.5 }); // 숨이 막히는 먹먹함
    tone(a, { f0: 3100, dur: 2.6, type: 'sine', v: 0.012, at: 0.3, attack: 1.2 }); // 귀 울림
  },
  sandPour: (a) => { noise(a, { dur: 1.5, v: 0.11, freq: 2600, sweep: 900, q: 0.6, attack: 0.08 }); noise(a, { dur: 1.2, v: 0.08, freq: 400, q: 0.8, type: 'lowpass', at: 0.3 }); },
  tankTurn: (a) => { tone(a, { f0: 900, f1: 700, dur: 0.035, type: 'square', v: 0.04 }); noise(a, { dur: 0.04, v: 0.05, freq: 4000, q: 2 }); },
  tankJam: (a) => { tone(a, { f0: 160, f1: 120, dur: 0.12, type: 'square', v: 0.08 }); tone(a, { f0: 170, f1: 125, dur: 0.1, type: 'square', v: 0.06, at: 0.11 }); },
  tankSeat: (a) => { tone(a, { f0: 220, f1: 110, dur: 0.12, type: 'square', v: 0.09 }); noise(a, { dur: 0.06, v: 0.14, freq: 2500, q: 2, at: 0.02 }); },
  valve: (a) => { noise(a, { dur: 1.1, v: 0.12, freq: 6000, sweep: 2500, q: 0.8, attack: 0.05 }); tone(a, { f0: 600, f1: 1400, dur: 1.0, type: 'sine', v: 0.03 }); },
  airLow: (a) => { tone(a, { f0: 1180, dur: 0.07, type: 'square', v: 0.06 }); tone(a, { f0: 880, dur: 0.09, type: 'square', v: 0.06, at: 0.11 }); },
  crank: (a) => { tone(a, { f0: 900, dur: 0.015, type: 'square', v: 0.05 }); noise(a, { dur: 0.03, v: 0.05, freq: 3500, q: 4 }); },
  ventIn: (a) => { noise(a, { dur: 0.25, v: 0.35, freq: 600, sweep: 120, q: 2 }); tone(a, { f0: 220, f1: 60, dur: 0.25, type: 'square', v: 0.08 }); },
  ventOut: (a) => { noise(a, { dur: 0.25, v: 0.35, freq: 150, sweep: 700, q: 2 }); tone(a, { f0: 70, f1: 220, dur: 0.22, type: 'square', v: 0.08 }); },
  ventMove: (a) => { noise(a, { dur: 0.35, v: 0.18, freq: 300, sweep: 900, q: 1.5, type: 'lowpass' }); tone(a, { f0: 120, f1: 160, dur: 0.3, type: 'triangle', v: 0.1 }); },
  ability: (a) => { noise(a, { dur: 0.12, v: 0.2, freq: 3500, sweep: 800, q: 1 }); },
  // 협곡 기지 미니게임
  drillGrind: (a) => { noise(a, { dur: 0.16, v: 0.06, freq: 420 + Math.random() * 120, q: 2.5 }); tone(a, { f0: 70 + Math.random() * 10, dur: 0.15, type: 'sawtooth', v: 0.035 }); },
  drillCore: (a) => { tone(a, { f0: 180, f1: 90, dur: 0.18, type: 'triangle', v: 0.14 }); noise(a, { dur: 0.12, v: 0.08, freq: 900, q: 1.5, at: 0.04 }); tone(a, { f0: 1320, dur: 0.12, type: 'sine', v: 0.05, at: 0.12 }); },
  drillJam: (a) => { tone(a, { f0: 110, f1: 55, dur: 0.32, type: 'square', v: 0.08 }); noise(a, { dur: 0.3, v: 0.12, freq: 260, q: 1 }); },
  starLink: (a) => { tone(a, { f0: 1046, dur: 0.22, type: 'sine', v: 0.07 }); tone(a, { f0: 1568, dur: 0.16, type: 'sine', v: 0.035, at: 0.03 }); },
  crystalChime: (a, o) => { const f = 660 + ((o?.i ?? 50) / 100) * 900; tone(a, { f0: f, dur: 0.5, type: 'sine', v: 0.08, attack: 0.004 }); tone(a, { f0: f * 2.76, dur: 0.22, type: 'sine', v: 0.025 }); },
  crystalSwap: (a) => { tone(a, { f0: 1400, f1: 1700, dur: 0.08, type: 'triangle', v: 0.05 }); noise(a, { dur: 0.06, v: 0.04, freq: 5000, q: 3 }); },
  plasmaPump: (a) => { tone(a, { f0: 140, f1: 260, dur: 0.16, type: 'sine', v: 0.12 }); noise(a, { dur: 0.18, v: 0.06, freq: 700, sweep: 1600, q: 2 }); },
  relayToggle: (a, o) => { tone(a, { f0: o?.i ? 1180 : 720, dur: 0.05, type: 'square', v: 0.045 }); tone(a, { f0: 120, dur: 0.04, type: 'sine', v: 0.08 }); },
  specimenPick: (a) => { tone(a, { f0: 520, f1: 780, dur: 0.12, type: 'sine', v: 0.1 }); tone(a, { f0: 390, f1: 300, dur: 0.18, type: 'triangle', v: 0.05, at: 0.06 }); },
  // 고대 사원
  stoneTap: (a, o) => { const k = 1 + ((o?.i ?? 0) % 8) * 0.06; tone(a, { f0: 210 * k, f1: 150 * k, dur: 0.09, type: 'triangle', v: 0.13 }); noise(a, { dur: 0.05, v: 0.09, freq: 1700, q: 1.4 }); },
  stoneGrind: (a) => { noise(a, { dur: 0.22, v: 0.1, freq: 520 + Math.random() * 160, sweep: 300, q: 1.6, attack: 0.02 }); tone(a, { f0: 82, f1: 70, dur: 0.2, type: 'sawtooth', v: 0.03 }); },
  stoneGlow: (a) => { tone(a, { f0: 523, dur: 0.6, type: 'sine', v: 0.06, attack: 0.02 }); tone(a, { f0: 784, dur: 0.5, type: 'sine', v: 0.04, at: 0.08, attack: 0.02 }); tone(a, { f0: 1046, dur: 0.45, type: 'sine', v: 0.03, at: 0.16 }); },
  brush: (a) => noise(a, { dur: 0.12, v: 0.05, freq: 3800 + Math.random() * 1200, q: 0.9, attack: 0.03 }),
  relicFound: (a) => { tone(a, { f0: 660, dur: 0.2, type: 'triangle', v: 0.07 }); tone(a, { f0: 990, dur: 0.3, type: 'sine', v: 0.06, at: 0.09 }); noise(a, { dur: 0.3, v: 0.04, freq: 6000, q: 2, at: 0.05 }); },
  scanPing: (a, o) => { const n = o?.i ?? 0; tone(a, { f0: 700 + n * 260, dur: 0.09, type: 'sine', v: 0.06 }); if (n >= 2) tone(a, { f0: 700 + n * 260, dur: 0.07, type: 'sine', v: 0.05, at: 0.12 }); },
  trap: (a) => { noise(a, { dur: 0.14, v: 0.14, freq: 2200, sweep: 600, q: 1.2 }); tone(a, { f0: 320, f1: 120, dur: 0.2, type: 'square', v: 0.06, at: 0.04 }); },
  // 굴러오는 돌: 돌문이 열림(묵직한 갈림) · 굴러감(가까울수록 크게, 반복) · 부서짐
  boulderGate: (a) => { noise(a, { dur: 1.5, v: 0.22, freq: 140, sweep: 90, q: 0.9, type: 'lowpass', attack: 0.15 }); tone(a, { f0: 55, f1: 46, dur: 1.4, type: 'sawtooth', v: 0.06, attack: 0.1 }); noise(a, { dur: 0.4, v: 0.06, freq: 1600, q: 1.2, at: 0.9 }); },
  boulderRoll: (a) => { noise(a, { dur: 0.55, v: 0.24, freq: 95 + Math.random() * 25, q: 0.8, type: 'lowpass', attack: 0.06 }); tone(a, { f0: 44 + Math.random() * 6, dur: 0.5, type: 'sine', v: 0.16, attack: 0.05 }); noise(a, { dur: 0.08, v: 0.05, freq: 900, q: 1.5, at: 0.2 }); },
  boulderCrash: (a) => { noise(a, { dur: 1.2, v: 0.32, freq: 260, sweep: 80, q: 0.7, type: 'lowpass' }); tone(a, { f0: 70, f1: 34, dur: 0.9, type: 'sine', v: 0.24 }); noise(a, { dur: 0.6, v: 0.09, freq: 2600, sweep: 900, q: 0.8, at: 0.1 }); },
  // 폭탄(폭탄마): 심기(작은 자석 딸깍 — 심은 사람만) · 받음(경고 삑삑) · 넘기기(휙) · 카운트다운 째깍 · 폭발(거리별)
  bombPlant: (a) => { tone(a, { f0: 1800, dur: 0.02, type: 'square', v: 0.05 }); tone(a, { f0: 420, f1: 300, dur: 0.08, type: 'triangle', v: 0.1, at: 0.03 }); },
  bombGot: (a) => { [0, 0.16, 0.32].forEach((t) => tone(a, { f0: 1320, dur: 0.09, type: 'square', v: 0.07, at: t })); tone(a, { f0: 180, f1: 120, dur: 0.4, type: 'sawtooth', v: 0.06, at: 0.45 }); },
  bombPass: (a) => { noise(a, { dur: 0.22, v: 0.18, freq: 900, sweep: 3200, q: 1 }); tone(a, { f0: 500, f1: 900, dur: 0.12, type: 'triangle', v: 0.08 }); },
  bombTick: (a, o) => { const k = o?.i ?? 0; tone(a, { f0: 1500 + k * 200, dur: 0.05, type: 'square', v: 0.08 }); noise(a, { dur: 0.03, v: 0.06, freq: 4500, q: 3 }); },
  bombBoom: (a) => { gunBoom(a, 0); noise(a, { dur: 1.4, v: 0.4, freq: 220, sweep: 60, q: 0.7, type: 'lowpass', at: 0.02 }); tone(a, { f0: 60, f1: 28, dur: 1.0, type: 'sine', v: 0.3 }); noise(a, { dur: 0.9, v: 0.07, freq: 3200, sweep: 1200, q: 0.7, at: 0.15, attack: 0.05 }); },
  crushed: (a) => { noise(a, { dur: 0.35, v: 0.22, freq: 180, q: 0.8, type: 'lowpass' }); noise(a, { dur: 1.1, v: 0.08, freq: 3000, sweep: 1000, q: 0.6, at: 0.2, attack: 0.1 }); },
  gondola: (a) => { tone(a, { f0: 90, f1: 140, dur: 0.6, type: 'sawtooth', v: 0.035 }); noise(a, { dur: 0.7, v: 0.05, freq: 1800, q: 4 }); tone(a, { f0: 1500, dur: 0.05, type: 'square', v: 0.03, at: 0.05 }); },
  quake: (a) => { noise(a, { dur: 1.4, v: 0.3, freq: 80, sweep: 40, q: 0.7, type: 'lowpass', attack: 0.1 }); tone(a, { f0: 48, f1: 36, dur: 1.3, type: 'sine', v: 0.2, attack: 0.08 }); noise(a, { dur: 0.25, v: 0.08, freq: 2400, q: 1, at: 0.3 }); },
  glassTap: (a) => { tone(a, { f0: 2350, f1: 2300, dur: 0.16, type: 'sine', v: 0.07 }); tone(a, { f0: 3550, dur: 0.09, type: 'sine', v: 0.04, at: 0.005 }); noise(a, { dur: 0.03, v: 0.05, freq: 5200 }); },
  bigPress: (a) => { tone(a, { f0: 140, f1: 70, dur: 0.18, type: 'square', v: 0.13 }); noise(a, { dur: 0.08, v: 0.14, freq: 1800 }); tone(a, { f0: 660, dur: 0.12, type: 'triangle', v: 0.06, at: 0.08 }); },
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
  // 총소리 "탁-탕!": 맨 앞 짧고 단단한 "탁"(포화 없이 또렷) + 크고 둔탁한 몸통 "탕"(gunBoom).
  //   (먼 거리에서는 sfx(name, { volume })으로 작게 — 작을수록 포화도 덜 걸린다)
  gunshot: (a) => {
    // "탁": 맨 앞의 짧고 단단한 파열 — 포화를 거치지 않아 또렷하게 (중고역 딱 + 아주 짧은 나무 두드림 같은 몸통)
    crack(a);
    gunBoom(a, 0.032); // "탕"은 32ms 뒤 — "탁"과 붙어 있되 따로 들리게(탁-탕)
  },
  // 산소 위기 재난 경보(2초마다): 중저음 "빰 빰" — 거친 톱니 + 한 옥타브 아래 받침, 끝이 살짝 처짐
  crisisSiren: (a) => [0, 0.36].forEach((at) => {
    tone(a, { f0: 220, f1: 208, dur: 0.27, type: 'sawtooth', v: 0.14, at, attack: 0.012 });
    tone(a, { f0: 110, f1: 104, dur: 0.29, type: 'square', v: 0.085, at, attack: 0.012 });
    tone(a, { f0: 110, dur: 0.3, type: 'sine', v: 0.22, at, attack: 0.01 });
  }),
  // 군기(군기반장 본인에게만): 호루라기 "휘이익!!" — 낮게 시작해 빠르게 치솟고, 알갱이 떨림(트릴)으로 길게 끌다가 위로 꺾이며 뚝
  disciplineWhistle: (a) => whistle(a),
  whistlePeep: (a) => peep(a),
  lockOn: (a) => { tone(a, { f0: 880, f1: 1320, dur: 0.07, type: 'square', v: 0.07 }); tone(a, { f0: 1320, f1: 1760, dur: 0.09, type: 'square', v: 0.07, at: 0.09 }); tone(a, { f0: 1760, dur: 0.12, type: 'sine', v: 0.1, at: 0.2 }); }, // 스토커: 조준 잠금 삑삑삐
  scan: (a) => { noise(a, { dur: 0.42, v: 0.06, freq: 700, sweep: 3200, q: 5, attack: 0.05 }); tone(a, { f0: 520, f1: 1040, dur: 0.38, type: 'triangle', v: 0.06 }); tone(a, { f0: 1560, dur: 0.1, type: 'sine', v: 0.08, at: 0.4 }); }, // 조사: 훑고 띵
  seance: (a) => { tone(a, { f0: 330, f1: 220, dur: 0.9, type: 'sine', v: 0.12, attack: 0.12 }); tone(a, { f0: 333, f1: 226, dur: 0.9, type: 'sine', v: 0.1, attack: 0.12 }); tone(a, { f0: 660, f1: 495, dur: 0.7, type: 'triangle', v: 0.035, at: 0.15, attack: 0.1 }); }, // 교령: 낮게 일렁이는 두 음
  sonar: (a) => { tone(a, { f0: 1180, f1: 1150, dur: 0.45, type: 'sine', v: 0.14, attack: 0.004 }); tone(a, { f0: 1180, f1: 1150, dur: 0.4, type: 'sine', v: 0.05, at: 0.28, attack: 0.004 }); }, // 추적: 소나 핑 + 메아리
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
  // 대기실에서 맵을 바꿨을 때(짧게): 우주선 = 음파 탐지음 · 온실 = 물방울 + 두 음 · 사막 = 바람 한 줄기 + 낮은 북 · 협곡 = 휘파람 바람 + 메아리
  mapShip: (a) => { tone(a, { f0: 1320, dur: 0.8, type: 'sine', v: 0.07 }); tone(a, { f0: 660, dur: 0.3, type: 'sine', v: 0.05 }); tone(a, { f0: 1320, dur: 0.5, type: 'sine', v: 0.025, at: 0.32 }); },
  mapGreenhouse: (a) => { tone(a, { f0: 900, f1: 1500, dur: 0.07, type: 'sine', v: 0.1 }); [659, 988].forEach((f, i) => tone(a, { f0: f, dur: 0.45, type: 'sine', v: 0.08, at: 0.1 + i * 0.12, attack: 0.01 })); },
  mapDesert: (a) => { noise(a, { dur: 0.7, v: 0.1, freq: 400, sweep: 1300, q: 0.7, type: 'lowpass', attack: 0.2 }); tone(a, { f0: 80, f1: 45, dur: 0.35, type: 'sine', v: 0.22, at: 0.15 }); },
  // 협곡 = 골짜기를 울리는 휘파람 바람 + 케이블 웅 + 두 음 메아리
  mapTemple: (a) => { timpani(a, { at: 0, f: 62, v: 0.2, dur: 0.6 }); noise(a, { dur: 0.5, v: 0.07, freq: 220, q: 0.8, type: 'lowpass', at: 0.05 }); [330, 494].forEach((f, i) => tone(a, { f0: f, dur: 0.5, type: 'triangle', v: 0.05, at: 0.18 + i * 0.2 })); },
  mapCanyon: (a) => { noise(a, { dur: 0.9, v: 0.08, freq: 700, sweep: 1100, q: 9, attack: 0.25 }); tone(a, { f0: 98, dur: 0.6, type: 'sawtooth', v: 0.03 }); [587, 440].forEach((f, i) => tone(a, { f0: f, dur: 0.5, type: 'triangle', v: 0.06 - i * 0.025, at: 0.12 + i * 0.22 })); },
  // 맵 시작 연출(mapIntro.js) — o.letters = 글자마다 거의 다 나온 초, 화면 시간표와 같은 초에 오디오 시계로 한 번에 예약
  // 시작 연출은 팀파니·금관 화음·상승음·긴 울림(withVerb)으로 크게. o.name = 한글 이름이 뜨는 초(마지막 큰 화음)
  introShip: (a, o) => withVerb(a, 0.45, () => {
    const nm = o?.name ?? 2.6;
    noise(a, { dur: 1.4, v: 0.16, freq: 3500, sweep: 250, q: 0.8 }); // 워프에서 빠져나오는 쉬익
    tone(a, { f0: 660, f1: 70, dur: 1.4, type: 'sawtooth', v: 0.045 });
    tone(a, { f0: 36, dur: 3.6, type: 'sine', v: 0.22, at: 0.1, attack: 0.8 }); // 바닥을 받치는 아주 낮은 울림
    withDrive(a, 2.2, () => { timpani(a, { at: 1.35, f: 55, v: 0.42, dur: 1.8 }); noise(a, { dur: 0.4, v: 0.14, freq: 380, q: 1, type: 'lowpass', at: 1.35 }); }); // 도착 쿵
    brass(a, [110, 165, 220], { at: 1.35, dur: 2.2, v: 0.05, attack: 0.35 }); // 도착 화음(A5)
    (o?.letters ?? []).forEach((at, i) => { tone(a, { f0: 1400, f1: 900, dur: 0.04, type: 'square', v: 0.05, at }); noise(a, { dur: 0.05, v: 0.09, freq: 5000, q: 2, at }); timpani(a, { at, f: 82 + i * 4, v: 0.13, dur: 0.5 }); }); // 철판 글자 딸깍 + 북
    riser(a, { at: nm - 1.0, dur: 1.0, v: 0.08 });
    withDrive(a, 1.8, () => timpani(a, { at: nm, f: 49, v: 0.4, dur: 2.2 }));
    brass(a, [110, 165, 220, 277, 330], { at: nm, dur: 2.4, v: 0.055, attack: 0.18, open: 3200 }); // 이름: 장조 큰 화음(A)
    tone(a, { f0: 1320, dur: 1.6, type: 'sine', v: 0.07, at: nm + 0.05 }); tone(a, { f0: 1980, dur: 1.0, type: 'sine', v: 0.03, at: nm + 0.05 }); // 음파 핑
  }),
  introGreenhouse: (a, o) => withVerb(a, 0.6, () => {
    const nm = o?.name ?? 2.7;
    tone(a, { f0: 900, f1: 1500, dur: 0.07, type: 'sine', v: 0.12, at: 0.55 }); // 씨앗이 떨어지는 물방울 소리
    [131, 196, 262, 330, 392].forEach((f, i) => tone(a, { f0: f, dur: 3.2, type: i < 2 ? 'triangle' : 'sine', v: 0.05, at: 0.5, attack: 1.2 })); // 차오르는 넓은 화음
    timpani(a, { at: 0.6, f: 65, v: 0.2, dur: 1.6 });
    noise(a, { dur: 0.9, v: 0.04, freq: 300, sweep: 900, q: 1, type: 'lowpass', at: 0.7 }); // 싹이 자라는 사각임
    (o?.letters ?? []).forEach((at, i) => { const f = [523, 659, 784, 880, 1047][i % 5]; tone(a, { f0: f, dur: 0.7, type: 'sine', v: 0.09, at, attack: 0.01 }); tone(a, { f0: f * 2, dur: 0.3, type: 'triangle', v: 0.025, at }); tone(a, { f0: f * 3.01, dur: 0.22, type: 'sine', v: 0.018, at: at + 0.02 }); }); // + 유리 글자 '팅'
    riser(a, { at: nm - 0.9, dur: 0.9, v: 0.05, from: 800, to: 7000 });
    timpani(a, { at: nm, f: 65, v: 0.3, dur: 2.0 });
    brass(a, [131, 196, 262, 330, 392, 494], { at: nm, dur: 2.6, v: 0.04, attack: 0.5, open: 2200 }); // 이름: Cmaj7 숨처럼 부풀어 오름
    [1047, 1319, 1568, 2093].forEach((f, i) => tone(a, { f0: f, dur: 0.9, type: 'sine', v: 0.035, at: nm + 0.08 + i * 0.07 })); // 반짝이는 위 음
    [0, 0.11, 0.22].forEach((d) => tone(a, { f0: 2200, f1: 3100, dur: 0.08, type: 'sine', v: 0.05, at: nm + 0.6 + d })); // 외계 새
  }),
  introDesert: (a, o) => withVerb(a, 0.5, () => {
    const nm = o?.name ?? 2.7;
    noise(a, { dur: 1.8, v: 0.16, freq: 300, sweep: 1100, q: 0.7, type: 'lowpass', attack: 0.6 }); // 바람이 일고
    noise(a, { dur: 1.6, v: 0.1, freq: 1100, sweep: 350, q: 0.7, type: 'lowpass', at: 1.8 }); // 잦아듦
    tone(a, { f0: 41, dur: 3.8, type: 'sawtooth', v: 0.05, at: 0.2, attack: 1.0 }); tone(a, { f0: 62, dur: 3.6, type: 'sawtooth', v: 0.03, at: 0.4, attack: 1.0 }); // 드론(E·B)
    withDrive(a, 2.4, () => { timpani(a, { at: 1.2, f: 44, v: 0.48, dur: 2.0 }); noise(a, { dur: 0.3, v: 0.22, freq: 220, q: 1, type: 'lowpass', at: 1.2 }); }); // 큰 북
    (o?.letters ?? []).forEach((at) => { timpani(a, { at, f: 62, v: 0.2, dur: 0.45 }); noise(a, { dur: 0.16, v: 0.1, freq: 600, q: 1, type: 'lowpass', at }); }); // 돌 글자가 모래에서 솟는 둔탁함
    riser(a, { at: nm - 1.0, dur: 1.0, v: 0.09, from: 300, to: 3000 });
    withDrive(a, 2.0, () => { timpani(a, { at: nm, f: 41, v: 0.45, dur: 2.4 }); timpani(a, { at: nm + 0.18, f: 55, v: 0.22, dur: 1.2 }); });
    brass(a, [82, 123, 165, 208, 247], { at: nm, dur: 2.6, v: 0.055, attack: 0.25, open: 2400 }); // 이름: E 장조(프리지안 도미넌트의 으뜸 화음)
    brass(a, [175, 262], { at: nm - 0.5, dur: 0.7, v: 0.03, attack: 0.2, open: 1500 }); // 앞꾸밈: F → E 반음 내려앉기
    tone(a, { f0: 1760, dur: 1.0, type: 'triangle', v: 0.05, at: nm + 0.25 }); tone(a, { f0: 2640, dur: 0.7, type: 'sine', v: 0.03, at: nm + 0.25 }); // 햇빛 반짝
  }),
  introCanyon: (a, o) => withVerb(a, 0.65, () => {
    const nm = o?.name ?? 2.7;
    noise(a, { dur: 2.4, v: 0.1, freq: 520, sweep: 900, q: 10, attack: 0.7 }); // 골짜기를 울리는 휘파람 바람
    noise(a, { dur: 2.0, v: 0.06, freq: 1300, sweep: 700, q: 12, at: 0.9, attack: 0.5 });
    tone(a, { f0: 49, dur: 3.8, type: 'sawtooth', v: 0.045, at: 0.1, attack: 1.1 }); tone(a, { f0: 73.5, dur: 3.6, type: 'sine', v: 0.08, at: 0.3, attack: 1.1 }); // 드론(G·D)
    tone(a, { f0: 110, f1: 150, dur: 1.6, type: 'sawtooth', v: 0.025, at: 0.6, attack: 0.3 }); // 케이블이 감기는 웅
    [294, 392, 440].forEach((f, i) => tone(a, { f0: f, dur: 0.9, type: 'triangle', v: 0.05, at: 0.5 + i * 0.32 })); // 메아리 세 음
    (o?.letters ?? []).forEach((at, i) => { timpani(a, { at, f: i <= 2 ? 58 : 52, v: 0.22, dur: 0.6 }); noise(a, { dur: 0.08, v: 0.09, freq: 1600, q: 1.5, at }); }); // 바위 글자가 맞물림
    riser(a, { at: nm - 1.0, dur: 1.0, v: 0.08, from: 200, to: 2400 });
    tone(a, { f0: 60, f1: 240, dur: 0.7, type: 'sawtooth', v: 0.05, at: nm - 0.25 }); // POWER 전원이 들어오는 상승음
    [0, 0.07, 0.14].forEach((d) => noise(a, { dur: 0.03, v: 0.08, freq: 3400, q: 3, at: nm - 0.1 + d }));
    withDrive(a, 2.0, () => timpani(a, { at: nm, f: 49, v: 0.45, dur: 2.4 }));
    brass(a, [98, 147, 196, 220, 294], { at: nm, dur: 2.8, v: 0.05, attack: 0.3, open: 2000 }); // 이름: Gsus2 — 열린 골짜기
    tone(a, { f0: 1175, dur: 1.2, type: 'sine', v: 0.04, at: nm + 0.3 }); tone(a, { f0: 1175, dur: 0.9, type: 'sine', v: 0.018, at: nm + 0.75 }); // 멀리서 돌아오는 메아리
  }),
  introTemple: (a, o) => withVerb(a, 0.55, () => {
    const nm = o?.name ?? 2.7;
    noise(a, { dur: 2.6, v: 0.05, freq: 3200, sweep: 1200, q: 0.8, attack: 0.8 }); // 밀림 벌레 소리(옅게)
    [0.4, 0.95, 1.5].forEach((at, i) => tone(a, { f0: 1900 + i * 260, f1: 1500, dur: 0.18, type: 'sine', v: 0.025, at })); // 멀리 새
    tone(a, { f0: 55, dur: 3.8, type: 'sine', v: 0.08, at: 0.1, attack: 1.2 }); tone(a, { f0: 82.4, dur: 3.4, type: 'triangle', v: 0.04, at: 0.4, attack: 1.0 }); // 드론(A·E)
    [0.3, 0.75].forEach((at) => timpani(a, { at, f: 65, v: 0.12, dur: 0.5 })); // 나무 북 두 번
    noise(a, { dur: 1.2, v: 0.06, freq: 500, sweep: 900, q: 1.2, at: 0.3, attack: 0.5 }); // 잎이 갈라지는 쏴
    (o?.letters ?? []).forEach((at, i) => { withDrive(a, 1.6, () => timpani(a, { at, f: 52 - i * 2, v: 0.26, dur: 0.55 })); noise(a, { dur: 0.25, v: 0.08, freq: 260, q: 0.8, type: 'lowpass', at }); }); // 돌 블록이 쿵
    riser(a, { at: nm - 0.9, dur: 0.9, v: 0.06, from: 180, to: 1800 });
    withDrive(a, 2.0, () => timpani(a, { at: nm, f: 45, v: 0.45, dur: 2.4 }));
    brass(a, [110, 165, 220, 262, 330], { at: nm, dur: 2.8, v: 0.05, attack: 0.25, open: 1800 }); // 이름: A단조 — 오래된 신전
    noise(a, { dur: 1.4, v: 0.12, freq: 120, sweep: 80, q: 0.8, type: 'lowpass', at: nm + 0.5, attack: 0.1 }); // 굴러와 멈추는 돌
    tone(a, { f0: 40, f1: 34, dur: 1.2, type: 'sine', v: 0.1, at: nm + 0.5 });
  }),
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

/* ───── 오프닝 악보 (intro.js) ─────
 * 화면 시간표와 같은 초에 맞춰 오디오 시계로 한 번에 예약한다(setTimeout 흔들림 없음).
 * 전부 전용 출력(introBus)을 거쳐서, 건너뛰면 stop()이 0.15초 만에 줄이고 끊는다.
 * T = intro.js의 시간표, letters = [글자 i가 거의 다 올라오는 초, ...], lampAt = 표시등 켜지는 초 */
const INTRO = {
  // 0초: 우주의 낮은 울림(천천히 차오름) + 아주 옅은 바람
  hum: (a, at) => {
    tone(a, { f0: 55, dur: 4.6, type: 'sine', v: 0.16, at, attack: 1.2 });
    tone(a, { f0: 82.4, dur: 4.2, type: 'triangle', v: 0.035, at: at + 0.3, attack: 1.4 });
    noise(a, { dur: 4.4, v: 0.035, freq: 260, q: 0.5, type: 'lowpass', at, attack: 1.5 });
  },
  // 선체가 미끄러져 지나감: 높은 쉭 → 낮게
  pass: (a, at) => {
    noise(a, { dur: 1.7, v: 0.11, freq: 2200, sweep: 380, q: 0.9, at, attack: 0.5 });
    tone(a, { f0: 140, f1: 62, dur: 1.6, type: 'sine', v: 0.06, at: at + 0.1, attack: 0.4 });
  },
  // 창으로 다가감: 천천히 올라가는 소리
  zoom: (a, at, dur) => {
    tone(a, { f0: 110, f1: 330, dur, type: 'triangle', v: 0.05, at, attack: dur * 0.8 });
    noise(a, { dur, v: 0.06, freq: 300, sweep: 1600, q: 1.1, at, attack: dur * 0.85 });
  },
  // 불이 한 번 깜빡: 지직
  flicker: (a, at) => {
    for (const [d, f] of [[0, 3400], [0.035, 2600], [0.07, 4100]]) noise(a, { dur: 0.035, v: 0.16, freq: f, q: 2.5, type: 'bandpass', at: at + d, attack: 0.003 });
    tone(a, { f0: 120, dur: 0.09, type: 'square', v: 0.05, at, attack: 0.003 });
  },
  // 불이 꺼짐: 전원이 툭 내려감
  dark: (a, at) => {
    tone(a, { f0: 240, f1: 38, dur: 0.6, type: 'sawtooth', v: 0.07, at, attack: 0.005 });
    tone(a, { f0: 90, f1: 40, dur: 0.35, type: 'sine', v: 0.22, at, attack: 0.004 });
    noise(a, { dur: 0.12, v: 0.08, freq: 900, q: 1, at, attack: 0.003 });
  },
  // 붉은 윤곽: 낮고 불길한 한 방(반음 부딪힘)
  rim: (a, at) => {
    tone(a, { f0: 55, f1: 52, dur: 2.4, type: 'sine', v: 0.26, at, attack: 0.01 });
    tone(a, { f0: 110, dur: 1.8, type: 'triangle', v: 0.06, at, attack: 0.02 });
    tone(a, { f0: 116.5, dur: 1.8, type: 'triangle', v: 0.045, at: at + 0.04, attack: 0.05 });
    noise(a, { dur: 0.5, v: 0.12, freq: 160, q: 0.7, type: 'lowpass', at, attack: 0.005 });
  },
  // 로고 글자 하나가 자리에 박힘: 철판 쿵 + 금속 울림 (i가 갈수록 조금씩 낮게, 11은 묵직하게)
  clank: (a, at, i, num) => {
    const k = num ? 0.78 : 1 - i * 0.025;
    tone(a, { f0: 150 * k, f1: 70 * k, dur: 0.16, type: 'sine', v: 0.2, at, attack: 0.003 });
    tone(a, { f0: 620 * k, dur: 0.18, type: 'triangle', v: 0.05, at, attack: 0.002 });
    tone(a, { f0: 1517 * k, dur: 0.12, type: 'sine', v: 0.03, at, attack: 0.002 });
    noise(a, { dur: 0.05, v: 0.1, freq: 2800 * k, q: 1.4, at, attack: 0.002 });
  },
  // I 위 표시등이 켜짐: 짧은 계전기 딸깍 + 삐
  lamp: (a, at) => {
    noise(a, { dur: 0.02, v: 0.1, freq: 3500, q: 2, at, attack: 0.002 });
    tone(a, { f0: 1320, dur: 0.14, type: 'sine', v: 0.07, at: at + 0.02, attack: 0.004 });
    tone(a, { f0: 1980, dur: 0.22, type: 'sine', v: 0.035, at: at + 0.09, attack: 0.004 });
  },
};

/** 오프닝 소리를 지금부터 예약 → { stop() }. 소리를 못 내는 상태면 아무것도 안 하는 객체 */
export function playIntroScore({ T, letters, lampAt }) {
  const none = { stop() {} };
  const a = ctx();
  if (!a || a.state !== 'running' || !canPlay('intro')) return none;
  const bus = a.createGain();
  bus.gain.value = 1;
  bus.connect(sfxBus);
  out = bus;
  try {
    INTRO.hum(a, 0);
    INTRO.pass(a, 0.05);
    INTRO.zoom(a, T.zoomA, T.zoomB - T.zoomA);
    INTRO.flicker(a, T.flicker);
    INTRO.dark(a, T.dark);
    INTRO.rim(a, T.rim);
    letters.forEach((s, i) => INTRO.clank(a, s, i, i >= 5));
    INTRO.lamp(a, lampAt);
  } catch { /* 오디오 실패는 무시 */ }
  out = null;
  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      const t = a.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + 0.15);
      setTimeout(() => { try { bus.disconnect(); } catch { /* 무시 */ } }, 400);
    },
  };
}
