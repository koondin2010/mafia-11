// 효과음 — 파일 없이 WebAudio로 합성한다. 음소거 설정(prefs 'muted')을 따른다.
// 브라우저 정책상 첫 사용자 입력 전에는 소리가 나지 않으므로, 첫 클릭/키 입력에서 컨텍스트를 연다.
//   sfx('kill' | 'death' | 'report' | 'alarm' | 'vote' | 'voteIn' | 'eject' | 'noEject' | 'mission' | 'step'
//       | 'vent' | 'click' | 'deny' | 'win' | 'lose' | 'tick' | 'chat')
import { getPref } from './prefs.js';

let ac = null;
let master = null;
const lastPlayed = new Map();

function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = 0.5;
  const comp = ac.createDynamicsCompressor();
  master.connect(comp).connect(ac.destination);
  return ac;
}

function unlock() {
  const a = ctx();
  if (a && a.state === 'suspended') a.resume().catch(() => {});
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
  gn.gain.exponentialRampToValueAtTime(v, t + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(master);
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
  gn.gain.exponentialRampToValueAtTime(v, t + 0.01);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gn).connect(master);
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
  noEject: (a) => { tone(a, { f0: 392, dur: 0.18, type: 'triangle', v: 0.15 }); tone(a, { f0: 330, dur: 0.3, type: 'triangle', v: 0.15, at: 0.2 }); },
  step: (a) => tone(a, { f0: 660, f1: 880, dur: 0.09, type: 'triangle', v: 0.14 }),
  mission: (a) => [523, 659, 784, 1047].forEach((f, i) => tone(a, { f0: f, dur: 0.16, type: 'triangle', v: 0.16, at: i * 0.07 })),
  vent: (a) => {
    noise(a, { dur: 0.22, v: 0.35, freq: 500, sweep: 140, q: 2, type: 'bandpass' });
    tone(a, { f0: 140, f1: 70, dur: 0.18, type: 'square', v: 0.08 });
  },
  win: (a) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, { f0: f, dur: 0.35, type: 'triangle', v: 0.16, at: i * 0.11 })),
  lose: (a) => [392, 349, 311, 262].forEach((f, i) => tone(a, { f0: f, dur: 0.45, type: 'triangle', v: 0.16, at: i * 0.18 })),
};

/** 효과음 재생. 같은 소리는 60ms 안에 겹쳐 울리지 않는다 */
export function sfx(name) {
  if (getPref('muted')) return;
  const fn = SOUNDS[name];
  if (!fn) return;
  const a = ctx();
  if (!a || a.state !== 'running') return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1e9) < 60) return;
  lastPlayed.set(name, now);
  try { fn(a); } catch { /* 오디오 실패는 게임에 영향 없음 */ }
}
