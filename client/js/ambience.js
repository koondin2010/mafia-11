// 방마다 아주 옅은 배경 잡음(표시·판정과 무관한 분위기 요소). 파일 없이 WebAudio 합성.
//  - 지금 내가 있는 방(roomId, 복도면 null)에 따라 바닥 소리(bed)를 천천히 바꿔 낀다(교차 페이드)
//  - 전력실은 가끔 "지직"(전기 튀는 소리), 통신실·의무실은 가끔 작은 삐 소리
//  - PLAYING일 때만. 음소거·마스터·효과음 볼륨·탭 숨김(audio.js가 컨텍스트를 멈춘다)을 그대로 따른다
// 정보 누설 없음: 내 위치(내가 이미 아는 정보)로만 정한다.
import { audioOut } from './sound.js';
import { volumes } from './audio.js';

const LEVEL = 0.55; // 전체 배경 잡음 크기(효과음 버스 기준이 아니라 마스터 기준 — 아주 작게)
const FADE = 0.9; // 방 바뀔 때 교차 페이드(초)

/**
 * 방별 소리 설계. bed = 계속 깔리는 층, events = 가끔 나는 소리 { every:[최소,최대]초, play }
 * 값은 들릴 듯 말 듯한 수준(게임 소리·음악을 가리지 않게).
 */
const PROFILES = {
  power: { bed: [['hum', 100, 0.012], ['hum', 200, 0.004], ['air', 500, 0.006]], events: { every: [3.5, 9], play: crackle } },
  engine: { bed: [['rumble', 90, 0.05], ['wobble', 43, 0.02, 0.35]] },
  reactor: { bed: [['throb', 56, 0.045, 1.15], ['air', 700, 0.005]] },
  oxygen: { bed: [['hiss', 3200, 0.018, 0.18], ['air', 400, 0.006]] },
  comms: { bed: [['hiss', 5200, 0.006], ['hum', 120, 0.004]], events: { every: [5, 11], play: chirp } },
  medbay: { bed: [['air', 600, 0.008]], events: { every: [4, 8], play: monitor } },
  galley: { bed: [['hum', 60, 0.016], ['air', 500, 0.006]] },
  fuel: { bed: [['rumble', 140, 0.02], ['air', 400, 0.006]] },
  cargo: { bed: [['rumble', 70, 0.02], ['air', 300, 0.008]] },
  security: { bed: [['hum', 120, 0.005], ['air', 600, 0.007]] },
  bridge: { bed: [['hum', 150, 0.004], ['air', 700, 0.007]] },
  // 외계 온실: 습한 공기 · 물방울 · 멀리 외계 새 · 균류 동굴은 낮은 울림
  gh_canopy: { bed: [['air', 900, 0.007]], events: { every: [4, 9], play: alienBird } },
  gh_pollen: { bed: [['air', 800, 0.007]], events: { every: [5, 10], play: alienBird } },
  gh_lights: { bed: [['hum', 120, 0.008], ['air', 600, 0.005]] },
  gh_lab: { bed: [['hum', 180, 0.004], ['air', 700, 0.006]], events: { every: [5, 11], play: monitor } },
  gh_vault: { bed: [['hum', 70, 0.014], ['hiss', 4200, 0.004]] },
  gh_nursery: { bed: [['air', 700, 0.007]], events: { every: [3, 7], play: drip } },
  gh_hydro: { bed: [['hiss', 1800, 0.006, 0.3], ['air', 500, 0.006]], events: { every: [2, 5], play: drip } },
  gh_atrium: { bed: [['hiss', 1400, 0.008, 0.22], ['air', 600, 0.006]], events: { every: [3, 6], play: drip } },
  gh_pond: { bed: [['air', 500, 0.007]], events: { every: [2.5, 6], play: drip } },
  gh_carniv: { bed: [['air', 600, 0.007]], events: { every: [6, 12], play: alienBird } },
  gh_fungi: { bed: [['rumble', 60, 0.02], ['air', 300, 0.006]], events: { every: [3, 8], play: drip } },
  gh_compost: { bed: [['rumble', 80, 0.012], ['air', 400, 0.007]] },
  gh_shed: { bed: [['air', 450, 0.008]] },
  gh_air: { bed: [['rumble', 110, 0.03], ['wobble', 55, 0.015, 0.5], ['air', 900, 0.01]] },
  // 사막 기지: 안은 낮은 환기·발전기, 바깥은 바람
  ds_quarters: { bed: [['air', 450, 0.007]] },
  ds_mess: { bed: [['hum', 60, 0.014], ['air', 500, 0.006]] },
  ds_med: { bed: [['air', 600, 0.007]], events: { every: [4, 8], play: monitor } },
  ds_power: { bed: [['rumble', 95, 0.04], ['hum', 100, 0.01]], events: { every: [4, 10], play: crackle } },
  ds_water: { bed: [['hiss', 1600, 0.008, 0.3], ['rumble', 120, 0.015]], events: { every: [3, 7], play: drip } },
  ds_hub: { bed: [['hum', 150, 0.005], ['air', 650, 0.007]], events: { every: [6, 12], play: chirp } },
  ds_garage: { bed: [['rumble', 70, 0.018], ['air', 350, 0.008]] },
  outside: { bed: [['air', 260, 0.02], ['wobble', 180, 0.012, 0.18]] },
  // 협곡 기지: 승강장·메사는 골짜기 바람(가끔 휘파람), 발전실 코일 지직, 수정 동굴 맑은 울림, 시추·정제는 낮은 진동
  cn_hub: { bed: [['air', 380, 0.012], ['hum', 150, 0.004]], events: { every: [6, 12], play: canyonWhistle } },
  cn_cable_w: { bed: [['air', 320, 0.016], ['hum', 98, 0.006]], events: { every: [4, 9], play: canyonWhistle } },
  cn_cable_e: { bed: [['air', 320, 0.016], ['hum', 98, 0.006]], events: { every: [4, 9], play: canyonWhistle } },
  cn_dock: { bed: [['air', 300, 0.014]], events: { every: [7, 13], play: canyonWhistle } },
  cn_power: { bed: [['hum', 110, 0.01], ['throb', 62, 0.03, 0.9]], events: { every: [3.5, 8], play: crackle } },
  cn_crystal: { bed: [['air', 500, 0.005]], events: { every: [3, 7], play: crystalRing } },
  cn_drill: { bed: [['rumble', 75, 0.04], ['wobble', 38, 0.02, 0.6]] },
  cn_reactor: { bed: [['throb', 58, 0.04, 1.3], ['hiss', 2600, 0.006, 0.2]] },
  cn_lab: { bed: [['hum', 170, 0.004], ['air', 650, 0.006]], events: { every: [5, 10], play: monitor } },
  cn_med: { bed: [['air', 600, 0.007]], events: { every: [4, 8], play: monitor } },
  cn_beacon: { bed: [['hum', 140, 0.005], ['air', 500, 0.009]], events: { every: [5, 10], play: chirp } },
  cn_observ: { bed: [['hum', 90, 0.006], ['air', 700, 0.006]] },
  cn_archive: { bed: [['hum', 120, 0.004], ['air', 600, 0.006]] },
  cn_hangar: { bed: [['rumble', 85, 0.016], ['air', 400, 0.008]] },
  cn_mess: { bed: [['hum', 60, 0.014], ['air', 500, 0.006]] },
  cn_quarters: { bed: [['air', 450, 0.007]] },
  cn_store: { bed: [['air', 380, 0.008]] },
  // 고대 사원: 돌방은 깊은 울림·물방울, 이끼 쪽은 밀림 새·벌레, 발굴 장비 쪽은 발전기·모니터
  tp_hub: { bed: [['air', 380, 0.01], ['hum', 70, 0.006]], events: { every: [7, 13], play: chirp } },
  tp_hall: { bed: [['air', 300, 0.012], ['rumble', 55, 0.012]], events: { every: [5, 10], play: drip } },
  tp_tower: { bed: [['air', 620, 0.01]], events: { every: [6, 12], play: crystalRing } },
  tp_ruins: { bed: [['air', 800, 0.008]], events: { every: [4, 9], play: alienBird } },
  tp_garden: { bed: [['air', 900, 0.008], ['hiss', 4200, 0.003]], events: { every: [3, 8], play: alienBird } },
  tp_well: { bed: [['air', 500, 0.007]], events: { every: [2.5, 6], play: drip } },
  tp_shrine: { bed: [['air', 700, 0.008]], events: { every: [5, 10], play: alienBird } },
  tp_statue: { bed: [['air', 350, 0.01], ['rumble', 60, 0.008]] },
  tp_aqueduct: { bed: [['hiss', 1500, 0.01, 0.3], ['air', 450, 0.006]], events: { every: [2, 5], play: drip } },
  tp_tomb: { bed: [['rumble', 50, 0.016], ['air', 260, 0.008]], events: { every: [6, 12], play: drip } },
  tp_vault: { bed: [['rumble', 60, 0.012], ['air', 300, 0.007]], events: { every: [5, 10], play: crystalRing } },
  tp_camp: { bed: [['hum', 120, 0.006], ['air', 600, 0.007]], events: { every: [5, 11], play: chirp } },
  tp_lab: { bed: [['hum', 170, 0.005], ['air', 650, 0.006]], events: { every: [4, 9], play: monitor } },
  tp_gen: { bed: [['rumble', 95, 0.035], ['hum', 100, 0.01]], events: { every: [4, 10], play: crackle } },
  tp_scan: { bed: [['hum', 150, 0.006], ['air', 700, 0.006]], events: { every: [4, 8], play: monitor } },
  default: { bed: [['air', 450, 0.008]] },
};

let out = null; // { ac, bus }
let noiseBuf = null;
let cur = null; // { key, nodes:[], gain }
let wantKey = null; // 지금 들려야 할 프로필 키(null = 조용히)
let eventTimer = 0;
let lastVol = -1;

function ensure() {
  if (out) return out;
  const o = audioOut();
  if (!o) return null;
  const bus = o.ac.createGain();
  bus.gain.value = LEVEL * volumes().sfx;
  bus.connect(o.master);
  out = { ac: o.ac, bus };
  return out;
}

function noiseBuffer(ac) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** 계속 깔리는 층 하나 → [시작한 노드들] */
function bedLayer(ac, dest, [kind, freq, v, rate = 0.2]) {
  const nodes = [];
  const g = ac.createGain();
  g.gain.value = v;
  g.connect(dest);
  if (kind === 'hum' || kind === 'wobble' || kind === 'throb') {
    const o = ac.createOscillator();
    o.type = kind === 'hum' ? 'sawtooth' : 'sine';
    o.frequency.value = freq;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = kind === 'hum' ? freq * 3 : freq * 2;
    o.connect(f).connect(g);
    o.start();
    nodes.push(o);
    if (kind !== 'hum') { // 천천히 커졌다 작아짐(엔진 흔들림 · 원자로 맥동)
      const lfo = ac.createOscillator();
      const depth = ac.createGain();
      lfo.frequency.value = rate;
      depth.gain.value = v * (kind === 'throb' ? 0.9 : 0.5);
      lfo.connect(depth).connect(g.gain);
      lfo.start();
      nodes.push(lfo);
    }
  } else { // 'air' · 'rumble' · 'hiss' — 걸러 낸 잡음
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac);
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = kind === 'hiss' ? 'bandpass' : 'lowpass';
    f.frequency.value = freq;
    f.Q.value = kind === 'hiss' ? 0.6 : 0.7;
    src.connect(f).connect(g);
    src.start(0, Math.random() * 1.5);
    nodes.push(src);
    if (kind === 'hiss') {
      const lfo = ac.createOscillator();
      const depth = ac.createGain();
      lfo.frequency.value = rate;
      depth.gain.value = v * 0.4;
      lfo.connect(depth).connect(g.gain);
      lfo.start();
      nodes.push(lfo);
    }
  }
  return nodes;
}

function startBed(key) {
  const o = ensure();
  if (!o) return;
  const { ac } = o;
  const t = ac.currentTime;
  if (cur) {
    const old = cur;
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0, t + FADE);
    setTimeout(() => { for (const n of old.nodes) { try { n.stop(); } catch { /* 이미 멈춤 */ } } old.gain.disconnect(); }, FADE * 1000 + 120);
    cur = null;
  }
  clearTimeout(eventTimer);
  if (!key) return;
  const prof = PROFILES[key] ?? PROFILES.default;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + FADE * 1.2);
  gain.connect(o.bus);
  const nodes = prof.bed.flatMap((layer) => bedLayer(ac, gain, layer));
  cur = { key, nodes, gain };
  if (prof.events) scheduleEvent(prof.events, gain);
}

function scheduleEvent(ev, gain) {
  const [a, b] = ev.every;
  eventTimer = setTimeout(() => {
    if (!cur || cur.gain !== gain) return;
    try { ev.play(out.ac, gain); } catch { /* 소리 실패는 무시 */ }
    scheduleEvent(ev, gain);
  }, (a + Math.random() * (b - a)) * 1000);
}

/* ───── 가끔 나는 소리 ───── */

function burst(ac, dest, at, dur, v, freq, type = 'highpass') {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const f = ac.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(at, Math.random() * 1.5);
  src.stop(at + dur + 0.02);
}

/** 전력실 "지직": 짧은 전기 튐이 불규칙하게 4~9번 + 아래로 떨어지는 짧은 윙 */
function crackle(ac, dest) {
  let t = ac.currentTime + 0.02;
  const n = 4 + Math.floor(Math.random() * 6);
  for (let i = 0; i < n; i++) {
    burst(ac, dest, t, 0.012 + Math.random() * 0.03, 0.05 + Math.random() * 0.05, 1800 + Math.random() * 2500);
    t += 0.02 + Math.random() * 0.07;
  }
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(120, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(60, t);
  g.gain.setValueAtTime(0.0001, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.012, ac.currentTime + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t);
  o.connect(g).connect(dest);
  o.start();
  o.stop(t + 0.03);
}

function beep(ac, dest, at, f, dur, v) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** 통신실: 멀리서 들리는 짧은 신호음 두세 개 */
function chirp(ac, dest) {
  const t = ac.currentTime;
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) beep(ac, dest, t + i * 0.11, 1400 + Math.random() * 600, 0.06, 0.012);
}

/** 협곡 휘파람 바람: 좁은 대역 잡음이 천천히 올라갔다 내려온다 */
function canyonWhistle(ac, dest) {
  const t = ac.currentTime, dur = 1.6 + Math.random() * 1.4, f0 = 500 + Math.random() * 500;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuffer(ac);
  f.type = 'bandpass'; f.Q.value = 14;
  f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f0 * 1.5, t + dur * 0.5); f.frequency.linearRampToValueAtTime(f0 * 1.1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest); src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

/** 수정 울림: 맑은 두 음이 길게 남는다 */
function crystalRing(ac, dest) {
  const t = ac.currentTime, base = [1568, 1760, 2093, 2349][Math.floor(Math.random() * 4)];
  for (const [m, v] of [[1, 0.008], [2.76, 0.002]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = base * m;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 1.9);
  }
}

/** 물방울: 높은 음이 짧게 떨어진다 */
function drip(ac, dest) {
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(1500 + Math.random() * 700, t);
  o.frequency.exponentialRampToValueAtTime(500, t + 0.06);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.012, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g).connect(dest); o.start(t); o.stop(t + 0.12);
}

/** 멀리서 우는 외계 새: 오르내리는 짧은 휘파람 두 번 */
function alienBird(ac, dest) {
  const t0 = ac.currentTime, base = 1700 + Math.random() * 900;
  for (let i = 0; i < 2; i++) {
    const t = t0 + i * 0.22, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.6, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.006, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.2);
  }
}

/** 의무실: 생체 모니터의 작은 삐 */
function monitor(ac, dest) {
  beep(ac, dest, ac.currentTime, 980, 0.12, 0.01);
}

/* ───── 바깥 API ───── */

/**
 * 매 프레임 불러도 된다(바뀔 때만 일한다).
 * @param {{ active: boolean, roomId: string|null }} s  active = PLAYING이고 게임 화면일 때
 */
export function setAmbience({ active, roomId }) {
  const key = active ? (roomId && PROFILES[roomId] ? roomId : 'default') : null;
  const v = volumes().sfx;
  if (out && v !== lastVol) { lastVol = v; out.bus.gain.setTargetAtTime(LEVEL * v, out.ac.currentTime, 0.1); }
  if (key === wantKey && (key === null || cur)) return;
  wantKey = key;
  if (!audioOut() || out?.ac.state === 'closed') return;
  startBed(key);
}

