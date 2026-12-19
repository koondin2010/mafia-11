// 배경 음악 — 파일 없이 WebAudio로 실시간 연주한다(짧은 앞당김 스케줄러). 맵마다 다른 곡(track = 방 설정 map).
//   ship(SPACE)       : A단조 96 BPM — 패드 + 베이스 펄스 + 아르페지오 + 하이햇 (처음부터 쓰던 곡)
//   greenhouse(TIMES) : D 리디안 80 BPM — 느린 삼각파 패드 + 나무 건반 같은 뜯는 소리 + 물방울 + 아주 작은 셰이커
//   desert(MINDS)     : E 프리지안 도미넌트 100 BPM — 낮은 드론 + 프레임 드럼(둠·텍) + 뜯는 현 선율
//   temple(TEMPLE)    : A 도리안 88 BPM — 낮은 드론 + 나무 북(통통) + 마림바 같은 나무 건반 + 숨 섞인 피리 선율
//   canyon(FALAISE)   : G 도리안 72 BPM — 넓은 서스 패드 + 깊은 베이스 + 메아리 종 선율 + 케이블 딸깍 + 느린 북
//   carol(CAROL)      : 크리스마스 기간 첫 화면 — 징글벨 후렴(저작권 만료 곡) + 썰매 방울
//   'play'    : 플레이 중
//   'meeting' : 토론·결과. 같은 곡을 패드·베이스 위주로 낮게
//   투표 중·대기실·결과 화면에서는 멈춘다(main.js가 페이즈마다 setMusic을 부른다).
// 음소거(prefs 'muted') 또는 배경 음악 끔(prefs 'music' = false)이면 소리를 내지 않는다.
import { getPref, onPrefChange } from './prefs.js';
import { audioOut, onAudioUnlock } from './sound.js';
import { volumes } from './audio.js';

const LOOK_AHEAD = 0.25;
const LEVEL = { play: 0.2, meeting: 0.13 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

let want = { active: false, mode: 'play', track: 'ship' };
let bus = null, lp = null, timer = 0, nextTime = 0, step = 0, stopTimer = 0, noiseBuf = null;
function out() {
  const o = audioOut();
  if (!o || o.ac.state !== 'running') return null;
  if (!bus) {
    bus = o.ac.createGain();
    bus.gain.value = 0;
    lp = o.ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    bus.connect(lp).connect(o.master);
  }
  return o;
}

function audible() {
  return want.active && !getPref('muted') && getPref('music') !== false && volumes().music > 0 && !document.hidden;
}

function voice(ac, { f, t, dur, type, v, attack = 0.01, release = null, detune = 0 }) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (release ?? dur));
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + (release ?? dur) + 0.05);
}

function noiseHit(ac, t, { type = 'highpass', freq = 7000, q = 0.7, dur = 0.05, v = 0.03 }) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t); s.stop(t + dur + 0.02);
}
const hat = (ac, t, v) => noiseHit(ac, t, { v });

/** 북: 음높이가 f0 → f1로 떨어지는 사인 */
function drum(ac, t, { f0, f1, dur, v }) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

/* ── SPACE (우주선): A단조 4마디 — Am · F · Dm · E ── */
const SPACE = {
  bpm: 96,
  chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],
  bass: [45, 41, 38, 40],
  arp: [0, 1, 2, 1, 0, 2, 1, 2],
  play(ac, i, t, meeting, STEP) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const chord = this.chords[bar];
    if (s === 0) {
      const barDur = STEP * 16;
      for (const n of chord) for (const d of [-7, 7]) voice(ac, { f: hz(n), t, dur: barDur, type: 'sawtooth', v: meeting ? 0.035 : 0.03, attack: 0.7, release: barDur + 0.3, detune: d });
    }
    if (meeting) {
      if (s % 8 === 0) voice(ac, { f: hz(this.bass[bar]), t, dur: STEP * 6, type: 'triangle', v: 0.16, attack: 0.03 });
      if (s % 4 === 2) voice(ac, { f: hz(chord[this.arp[(s >> 1) % 8]] + 12), t, dur: 0.35, type: 'sine', v: 0.03 });
      return;
    }
    // 베이스 펄스(8분) + 아르페지오(8분) + 하이햇(엇박) + 약한 킥(2박마다)
    if (s % 2 === 0) voice(ac, { f: hz(this.bass[bar]), t, dur: STEP * 1.6, type: 'triangle', v: s % 8 === 0 ? 0.17 : 0.1, attack: 0.008 });
    if (s % 2 === 0) voice(ac, { f: hz(chord[this.arp[(s >> 1) % 8]] + 12), t, dur: 0.28, type: 'sine', v: 0.045 });
    if (s % 4 === 2) hat(ac, t, 0.03);
    if (s % 8 === 0) voice(ac, { f: 70, t, dur: 0.16, type: 'sine', v: 0.18, attack: 0.004 });
  },
};

/* ── TIMES (외계 온실): D 리디안 — Dmaj7 · G(#11) · Bm7 · Asus ── 느리고 맑게, 물방울과 뜯는 나무 건반 */
const TIMES = {
  bpm: 80,
  chords: [[50, 57, 61, 64], [55, 59, 62, 68], [47, 54, 57, 62], [45, 52, 57, 59]],
  bass: [38, 43, 35, 33],
  pluck: [0, -1, 3, -1, 2, -1, -1, 1, -1, 3, -1, 2, 0, -1, 1, -1], // 16분 자리마다 화음 음 번호(-1 = 쉼)
  play(ac, i, t, meeting, STEP) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const chord = this.chords[bar];
    if (s === 0) {
      const barDur = STEP * 16;
      for (const n of chord) {
        voice(ac, { f: hz(n), t, dur: barDur, type: 'triangle', v: meeting ? 0.04 : 0.032, attack: 1.4, release: barDur + 0.8, detune: -5 });
        voice(ac, { f: hz(n + 12), t, dur: barDur, type: 'sine', v: 0.012, attack: 1.8, release: barDur + 0.8, detune: 6 });
      }
      voice(ac, { f: hz(this.bass[bar]), t, dur: barDur, type: 'sine', v: meeting ? 0.14 : 0.12, attack: 0.25, release: barDur * 0.9 });
    }
    if (meeting) {
      if (s === 8) voice(ac, { f: hz(chord[2] + 12), t, dur: 0.9, type: 'sine', v: 0.03, attack: 0.006, release: 0.9 });
      return;
    }
    if (s === 10) voice(ac, { f: hz(this.bass[bar] + 7), t, dur: STEP * 5, type: 'sine', v: 0.07, attack: 0.05 });
    const k = this.pluck[s];
    if (k >= 0) { // 나무 건반: 짧은 어택 + 빠른 감쇠, 한 옥타브 위 배음 살짝
      const f = hz(chord[k] + 12 + (bar % 2 && s > 8 ? 12 : 0));
      voice(ac, { f, t, dur: 0.5, type: 'sine', v: 0.05, attack: 0.004, release: 0.55 });
      voice(ac, { f: f * 3, t, dur: 0.12, type: 'sine', v: 0.008, attack: 0.002, release: 0.14 });
    }
    if (s === 7 && bar % 2 === 1) voice(ac, { f: hz(chord[3] + 24), t, dur: 0.18, type: 'sine', v: 0.022, attack: 0.002, release: 0.22 }); // 물방울
    if (s % 2 === 1) noiseHit(ac, t, { type: 'bandpass', freq: 6200, q: 1.2, dur: 0.07, v: s % 4 === 3 ? 0.012 : 0.006 }); // 셰이커(씨앗 흔들림)
  },
};

/* ── MINDS (사막 기지): E 프리지안 도미넌트(E F G# A B C D) — E · F · E · Dm ── 드론 + 프레임 드럼 + 뜯는 현 */
const MINDS = {
  bpm: 100,
  chords: [[52, 56, 59], [53, 57, 60], [52, 56, 59], [50, 53, 57]],
  // 2마디(32칸) 선율: 음계 번호(0=E4 …), -1 = 쉼
  scale: [64, 65, 68, 69, 71, 72, 74, 76],
  melody: [0, -1, 1, 2, -1, 1, 0, -1, 4, -1, 3, 2, 1, -1, 2, -1, 3, -1, 4, 5, -1, 4, 3, -1, 2, 1, -1, 2, 1, 0, -1, -1],
  play(ac, i, t, meeting, STEP) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const chord = this.chords[bar];
    if (s === 0) {
      const barDur = STEP * 16;
      // 드론: 낮은 E + B (마디 내내), 화음은 아주 작게
      voice(ac, { f: hz(40), t, dur: barDur, type: 'sawtooth', v: meeting ? 0.05 : 0.045, attack: 0.4, release: barDur + 0.2, detune: -4 });
      voice(ac, { f: hz(47), t, dur: barDur, type: 'sawtooth', v: 0.025, attack: 0.6, release: barDur + 0.2, detune: 5 });
      for (const n of chord) voice(ac, { f: hz(n), t, dur: barDur, type: 'triangle', v: 0.018, attack: 0.9, release: barDur + 0.3 });
    }
    // 프레임 드럼: 둠(낮게) · 텍(가장자리) — 회의 중엔 둠만 반 마디마다
    if (meeting) {
      if (s === 0 || s === 8) drum(ac, t, { f0: 120, f1: 52, dur: 0.4, v: 0.16 });
      return;
    }
    if (s === 0 || s === 6 || s === 10) drum(ac, t, { f0: 150, f1: 55, dur: 0.32, v: s === 0 ? 0.24 : 0.16 });
    if (s === 4 || s === 12) noiseHit(ac, t, { type: 'bandpass', freq: 2600, q: 2.2, dur: 0.06, v: 0.05 });
    if (s === 14 || s === 15) noiseHit(ac, t, { type: 'bandpass', freq: 3400, q: 2.5, dur: 0.035, v: 0.022 });
    if (s % 2 === 1) noiseHit(ac, t, { type: 'highpass', freq: 8000, dur: 0.03, v: 0.008 });
    // 뜯는 현(우드 비슷하게): 톱니 + 삼각 짧은 감쇠, 2마디 선율을 4마디 동안 두 번(두 번째는 한 옥타브 아래)
    const k = this.melody[(Math.floor(i / 16) % 2) * 16 + s];
    if (k >= 0) {
      const f = hz(this.scale[k] - (bar >= 2 ? 12 : 0));
      voice(ac, { f, t, dur: 0.32, type: 'sawtooth', v: 0.022, attack: 0.003, release: 0.34, detune: 3 });
      voice(ac, { f, t, dur: 0.4, type: 'triangle', v: 0.045, attack: 0.003, release: 0.42 });
    }
  },
};

/* ── FALAISE (협곡 기지): G 도리안 72 BPM — Gsus2 · E♭maj7 · Cm7 · Dsus4 ── 넓은 패드 + 메아리 종 + 케이블 딸깍 + 느린 북 */
const FALAISE = {
  bpm: 72,
  chords: [[55, 57, 62], [51, 55, 58, 62], [48, 51, 55, 58], [50, 55, 57]],
  bass: [43, 39, 36, 38],
  scale: [67, 69, 70, 72, 74, 77, 79],
  // 2마디(32칸) 종 선율 — 뜸하게, 각 음은 3칸 뒤 작게 되울린다(골짜기 메아리)
  melody: [4, -1, -1, -1, -1, -1, 3, -1, 2, -1, -1, -1, -1, -1, -1, -1, 1, -1, -1, 2, -1, -1, 4, -1, 5, -1, -1, -1, -1, -1, -1, -1],
  play(ac, i, t, meeting, STEP) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const chord = this.chords[bar];
    if (s === 0) {
      const barDur = STEP * 16;
      for (const n of chord) {
        voice(ac, { f: hz(n), t, dur: barDur, type: 'sawtooth', v: 0.012, attack: 1.6, release: barDur + 1.2, detune: -7 });
        voice(ac, { f: hz(n), t, dur: barDur, type: 'triangle', v: meeting ? 0.035 : 0.03, attack: 1.4, release: barDur + 1.2, detune: 6 });
      }
      voice(ac, { f: hz(this.bass[bar]), t, dur: barDur, type: 'sine', v: meeting ? 0.15 : 0.13, attack: 0.5, release: barDur });
      voice(ac, { f: hz(this.bass[bar] - 12), t, dur: barDur * 0.6, type: 'sine', v: 0.06, attack: 0.8, release: barDur * 0.6 });
    }
    if (meeting) {
      if (s === 0) drum(ac, t, { f0: 90, f1: 45, dur: 0.6, v: 0.12 });
      return;
    }
    if (s === 0 || s === 11) drum(ac, t, { f0: 110, f1: 48, dur: 0.55, v: s === 0 ? 0.2 : 0.11 }); // 느린 북(심장처럼)
    if (s === 4 || s === 12) noiseHit(ac, t, { type: 'bandpass', freq: 4200, q: 9, dur: 0.05, v: 0.018 }); // 케이블 도르래 딸깍
    if (s === 8 && bar % 2 === 1) noiseHit(ac, t, { type: 'bandpass', freq: 900, q: 6, dur: 0.6, v: 0.02 }); // 골짜기 바람 한 줄기
    const k = this.melody[(Math.floor(i / 16) % 2) * 16 + s];
    if (k >= 0) {
      const f = hz(this.scale[k]);
      voice(ac, { f, t, dur: 0.9, type: 'sine', v: 0.05, attack: 0.004, release: 1.1 }); // 종
      voice(ac, { f: f * 2.76, t, dur: 0.25, type: 'sine', v: 0.008, attack: 0.002, release: 0.3 }); // 종 배음
      voice(ac, { f, t: t + STEP * 3, dur: 0.7, type: 'sine', v: 0.018, attack: 0.01, release: 0.9 }); // 메아리
      voice(ac, { f, t: t + STEP * 6, dur: 0.5, type: 'sine', v: 0.007, attack: 0.01, release: 0.7 });
    }
  },
};

/* ── TEMPLE (고대 사원): A 도리안 88 BPM — Am · G · D/F# · Am ── 드론 + 나무 북 + 나무 건반 + 피리 */
const TEMPLE = {
  bpm: 88,
  chords: [[57, 60, 64], [55, 59, 62], [54, 57, 62], [57, 60, 64]],
  bass: [45, 43, 42, 45],
  scale: [69, 71, 72, 74, 76, 78, 79, 81],
  // 2마디(32칸) 피리 선율(긴 음 위주)
  flute: [4, -1, -1, -1, 3, -1, 2, -1, 3, -1, -1, -1, -1, -1, -1, -1, 2, -1, 1, -1, 0, -1, -1, -1, 1, -1, 2, -1, -1, -1, -1, -1],
  // 나무 건반 반복음(16칸, 화음 음 번호)
  marimba: [0, -1, 2, -1, 1, -1, 2, 1, 0, -1, 2, -1, 1, 2, -1, -1],
  play(ac, i, t, meeting, STEP) {
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const chord = this.chords[bar];
    if (s === 0) {
      const barDur = STEP * 16;
      voice(ac, { f: hz(33), t, dur: barDur, type: 'sawtooth', v: 0.03, attack: 0.6, release: barDur + 0.3, detune: -5 });
      voice(ac, { f: hz(this.bass[bar]), t, dur: barDur, type: 'sine', v: meeting ? 0.14 : 0.12, attack: 0.3, release: barDur });
      for (const n of chord) voice(ac, { f: hz(n), t, dur: barDur, type: 'triangle', v: meeting ? 0.026 : 0.02, attack: 1.0, release: barDur + 0.6 });
    }
    if (meeting) {
      if (s === 0 || s === 8) drum(ac, t, { f0: 140, f1: 70, dur: 0.3, v: 0.12 });
      return;
    }
    // 나무 북: 통(높게)·둥(낮게) 엇박
    if (s === 0 || s === 7 || s === 10) drum(ac, t, { f0: 130, f1: 60, dur: 0.35, v: s === 0 ? 0.22 : 0.14 });
    if (s === 3 || s === 12 || s === 14) drum(ac, t, { f0: 330, f1: 220, dur: 0.12, v: 0.08 });
    if (s % 4 === 2) noiseHit(ac, t, { type: 'bandpass', freq: 5200, q: 3, dur: 0.05, v: 0.012 }); // 씨앗 셰이커
    // 나무 건반(마림바 비슷하게 짧은 사인 + 배음)
    const m = this.marimba[s];
    if (m >= 0) {
      const f = hz(chord[m] + 12);
      voice(ac, { f, t, dur: 0.22, type: 'sine', v: 0.04, attack: 0.002, release: 0.25 });
      voice(ac, { f: f * 4, t, dur: 0.05, type: 'sine', v: 0.006, attack: 0.001, release: 0.06 });
    }
    // 피리: 삼각파 + 아주 작은 숨소리, 둘째 두 마디는 한 번 쉬고 들어옴
    const k = bar === 3 ? -1 : this.flute[(Math.floor(i / 16) % 2) * 16 + s];
    if (k >= 0) {
      const f = hz(this.scale[k]);
      voice(ac, { f, t, dur: STEP * 3.5, type: 'triangle', v: 0.035, attack: 0.06, release: STEP * 4, detune: 4 });
      noiseHit(ac, t, { type: 'bandpass', freq: f * 2, q: 4, dur: STEP * 2, v: 0.006 });
    }
  },
};


/* ── CAROL (크리스마스 첫 화면): 징글벨 후렴(1857, 저작권 만료) C장조 116 BPM ──
   종소리 선율 + 썰매 방울(8분) + 쿵-짝 베이스 + 옅은 화음 패드. 16마디 반복 */
const JB = (() => {
  // [미디 음, 16분 칸 수] — 0 = 쉼
  const A = [[64, 4], [64, 4], [64, 8], [64, 4], [64, 4], [64, 8], [64, 4], [67, 4], [60, 6], [62, 2], [64, 16],
    [65, 4], [65, 4], [65, 6], [65, 2], [65, 4], [64, 4], [64, 4], [64, 2], [64, 2]];
  const end1 = [[64, 4], [62, 4], [62, 4], [64, 4], [62, 8], [67, 8]];
  const end2 = [[67, 4], [67, 4], [65, 4], [62, 4], [60, 16]];
  const notes = [...A, ...end1, ...A, ...end2];
  const slots = new Array(256).fill(null);
  let at = 0;
  for (const [n, len] of notes) { slots[at] = { n, len }; at += len; }
  return slots;
})();
const CAROL = {
  bpm: 116,
  // 마디별 화음 근음: C C C C F C G G | C C C C F C G C
  roots: [48, 48, 48, 48, 53, 48, 43, 43, 48, 48, 48, 48, 53, 48, 43, 48],
  play(ac, i, t, meeting, STEP) {
    const k = i % 256, bar = Math.floor(k / 16), s = k % 16;
    const root = this.roots[bar];
    const triad = root === 43 ? [55, 59, 62] : root === 53 ? [53, 57, 60] : [52, 55, 60];
    if (s === 0) {
      const barDur = STEP * 16;
      for (const n of triad) voice(ac, { f: hz(n), t, dur: barDur, type: 'triangle', v: 0.014, attack: 0.25, release: barDur + 0.2 });
    }
    // 쿵(근음) - 짝(5도) 베이스
    if (s === 0 || s === 8) voice(ac, { f: hz(s === 0 ? root : root + 7), t, dur: STEP * 3, type: 'triangle', v: 0.13, attack: 0.006 });
    // 썰매 방울: 8분마다, 박자에 조금 세게
    if (s % 2 === 0) {
      noiseHit(ac, t, { type: 'bandpass', freq: 7600, q: 2.5, dur: 0.07, v: s % 4 === 0 ? 0.024 : 0.014 });
      noiseHit(ac, t + 0.018, { type: 'bandpass', freq: 9800, q: 3, dur: 0.05, v: 0.01 });
    }
    // 선율: 종(사인 + 높은 배음), 한 옥타브 위
    const m = JB[k];
    if (m) {
      const f = hz(m.n + 12);
      const len = Math.max(0.18, STEP * m.len * 0.95);
      voice(ac, { f, t, dur: len, type: 'sine', v: 0.075, attack: 0.004, release: len + 0.25 });
      voice(ac, { f: f * 2, t, dur: 0.2, type: 'sine', v: 0.018, attack: 0.002, release: 0.35 });
      voice(ac, { f: f * 3.01, t, dur: 0.1, type: 'sine', v: 0.006, attack: 0.001, release: 0.16 });
    }
  },
};

const SONGS = { carol: CAROL, ship: SPACE, greenhouse: TIMES, desert: MINDS, canyon: FALAISE, temple: TEMPLE };
const songOf = () => SONGS[want.track] ?? SPACE;
const stepSec = () => 60 / songOf().bpm / 4; // 16분음표(초)

function schedule(ac, i, t) {
  songOf().play(ac, i, t, want.mode === 'meeting', stepSec());
}

function tick() {
  const o = out();
  if (!o) return;
  const ac = o.ac;
  if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05; // 탭이 멈췄다 돌아오면 건너뛴다
  while (nextTime < ac.currentTime + LOOK_AHEAD) {
    schedule(ac, step, nextTime);
    nextTime += stepSec();
    step += 1;
  }
}

/** 현재 원하는 상태에 맞춰 시작/페이드/정지 */
function apply() {
  const o = out();
  if (!o) return;
  const ac = o.ac;
  const on = audible();
  clearTimeout(stopTimer);
  bus.gain.cancelScheduledValues(ac.currentTime);
  bus.gain.setTargetAtTime(on ? (LEVEL[want.mode] ?? LEVEL.play) * volumes().music : 0, ac.currentTime, on ? 0.6 : 0.25);
  lp.frequency.setTargetAtTime(want.mode === 'meeting' ? 1400 : 2600, ac.currentTime, 0.5);
  if (on && !timer) {
    nextTime = ac.currentTime + 0.1;
    timer = setInterval(tick, 40);
    tick();
  } else if (!on && timer) {
    stopTimer = setTimeout(() => { clearInterval(timer); timer = 0; }, 1200); // 페이드아웃 뒤 정지
  }
}

/** @param {{ active: boolean, mode?: 'play'|'meeting', track?: 'ship'|'greenhouse'|'desert'|'canyon'|'temple' }} s */
export function setMusic(s) {
  const next = { active: !!s.active, mode: s.mode ?? want.mode, track: s.track ?? want.track };
  if (next.mode !== want.mode && next.active) step = Math.floor(step / 16) * 16 + 16; // 모드가 바뀌면 다음 마디부터
  if (next.track !== want.track) step = 0; // 곡이 바뀌면 처음부터
  want = next;
  apply();
}

onPrefChange((k) => { if (['muted', 'music', 'volMusic', 'volMaster'].includes(k)) apply(); });
onAudioUnlock(apply);
document.addEventListener('visibilitychange', apply);
