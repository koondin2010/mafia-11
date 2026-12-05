// 배경 음악 — 파일 없이 WebAudio로 실시간 연주한다(짧은 앞당김 스케줄러).
//   'play'    : 플레이 중. 패드 + 베이스 펄스 + 아르페지오 + 하이햇 (A단조 4마디 반복, 96 BPM)
//   'meeting' : 토론·결과. 같은 곡을 패드·베이스 위주로 낮게
//   투표 중·대기실·결과 화면에서는 멈춘다(main.js가 페이즈마다 setMusic을 부른다).
// 음소거(prefs 'muted') 또는 배경 음악 끔(prefs 'music' = false)이면 소리를 내지 않는다.
import { getPref, onPrefChange } from './prefs.js';
import { audioOut, onAudioUnlock } from './sound.js';
import { volumes } from './audio.js';

const BPM = 96;
const STEP = 60 / BPM / 4; // 16분음표(초)
const LOOK_AHEAD = 0.25;
const LEVEL = { play: 0.2, meeting: 0.13 };
// 4마디: Am · F · Dm · E (MIDI 번호)
const CHORDS = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
const BASS = [45, 41, 38, 40];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

let want = { active: false, mode: 'play' };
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

function hat(ac, t, v) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = 7000;
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f).connect(g).connect(bus);
  s.start(t); s.stop(t + 0.06);
}

function schedule(ac, i, t) {
  const bar = Math.floor(i / 16) % 4;
  const s = i % 16;
  const chord = CHORDS[bar];
  const meeting = want.mode === 'meeting';
  if (s === 0) {
    const barDur = STEP * 16;
    for (const n of chord) {
      for (const d of [-7, 7]) voice(ac, { f: hz(n), t, dur: barDur, type: 'sawtooth', v: meeting ? 0.035 : 0.03, attack: 0.7, release: barDur + 0.3, detune: d });
    }
  }
  if (meeting) {
    if (s % 8 === 0) voice(ac, { f: hz(BASS[bar]), t, dur: STEP * 6, type: 'triangle', v: 0.16, attack: 0.03 });
    if (s % 4 === 2) voice(ac, { f: hz(chord[ARP[(s >> 1) % 8]] + 12), t, dur: 0.35, type: 'sine', v: 0.03 });
    return;
  }
  // 플레이: 베이스 펄스(8분) + 아르페지오(8분) + 하이햇(엇박) + 약한 킥(2박마다)
  if (s % 2 === 0) voice(ac, { f: hz(BASS[bar]), t, dur: STEP * 1.6, type: 'triangle', v: s % 8 === 0 ? 0.17 : 0.1, attack: 0.008 });
  if (s % 2 === 0) voice(ac, { f: hz(chord[ARP[(s >> 1) % 8]] + 12), t, dur: 0.28, type: 'sine', v: 0.045 });
  if (s % 4 === 2) hat(ac, t, 0.03);
  if (s % 8 === 0) voice(ac, { f: 70, t, dur: 0.16, type: 'sine', v: 0.18, attack: 0.004 });
}

function tick() {
  const o = out();
  if (!o) return;
  const ac = o.ac;
  if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05; // 탭이 멈췄다 돌아오면 건너뛴다
  while (nextTime < ac.currentTime + LOOK_AHEAD) {
    schedule(ac, step, nextTime);
    nextTime += STEP;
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

/** @param {{ active: boolean, mode?: 'play'|'meeting' }} s */
export function setMusic(s) {
  const next = { active: !!s.active, mode: s.mode ?? want.mode };
  if (next.mode !== want.mode && next.active) step = Math.floor(step / 16) * 16 + 16; // 모드가 바뀌면 다음 마디부터
  want = next;
  apply();
}

onPrefChange((k) => { if (['muted', 'music', 'volMusic', 'volMaster'].includes(k)) apply(); });
onAudioUnlock(apply);
document.addEventListener('visibilitychange', apply);
