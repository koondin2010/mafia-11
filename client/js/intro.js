// 오프닝 — 처음 열 때(탭 세션마다 한 번) 나오는 짧은 장면. 전부 Canvas로 그린다(에셋 없음).
//   ① 별 사이로 우주선이 미끄러져 들어온다 → ② 불 켜진 창 하나로 다가간다(승무원 다섯이 서 있다)
//   → ③ 불이 한 번 깜빡이고 꺼진다 → 실루엣 중 하나만 붉은 테두리 → ④ 로고 + "아무 키나 누르세요"
// 소리: 브라우저는 첫 입력 전엔 소리를 막는다 → 아직 소리가 안 열렸으면 별만 있는 화면에 "화면을 눌러 시작"을 먼저
//   보이고(게이트), 그 탭(click·키 = 브라우저가 인정하는 입력)에서 소리를 연 뒤 장면과 소리(sound.js playIntroScore)를 함께 시작한다.
// 클릭·키·터치로 언제든 넘어간다. reduced-motion이면 마지막 장면을 정지 화면으로 바로 보여 준다.
// 저사양 모드면 DPR 1. 끝나면 introDone(Promise)이 풀린다 — 첫 접속 도움말 등은 그 뒤에 띄운다.
import { $, show } from './dom.js';
import { colors } from './render/palette.js';
import { drawCharacterPose, colorHex } from './render/character.js';
import { reducedMotion } from './audio.js';
import { canvasDpr } from './prefs.js';
import { sfx, unlockAudio, audioRunning, playIntroScore } from './sound.js';
import { mountLogo, LOGO_PLAY, logoLandMs } from './render/logo.js';

const KEY = 'mafia11.intro';
const VW = 1600, VH = 900; // 가상 무대 크기(화면을 덮도록 맞춘다)
const CREW = ['cobalt', 'amber', 'silver', 'lime', 'ivory']; // 창 안 승무원 색(가운데 = 붉은 테두리)
const T = { shipIn: 1.7, zoomA: 1.3, zoomB: 3.0, flicker: 3.35, dark: 3.55, rim: 3.7, logo: 4.2, press: 4.9 };

let resolveDone;
export const introDone = new Promise((r) => { resolveDone = r; });

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3);
const easeInOut = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/* 별: 고정 시드(매번 같은 하늘) */
function makeStars() {
  let s = 1234567;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 220 }, () => ({ x: rnd() * VW * 1.4, y: rnd() * VH, z: rnd() < 0.25 ? 1 : 0, r: 0.6 + rnd() * 1.1 }));
}

/* 선체(측면 실루엣) — 왼쪽 엔진, 오른쪽 뾰족한 선수, 위 통신탑 */
const HULL = [[180, 470], [230, 420], [420, 400], [470, 360], [640, 352], [700, 392], [960, 392], [985, 330], [1060, 330], [1080, 392],
  [1300, 400], [1440, 440], [1520, 470], [1440, 500], [1300, 540], [920, 552], [860, 590], [640, 590], [600, 548], [420, 540], [230, 522]];
const WIN = { x: 860, y: 430, w: 128, h: 66 }; // 다가갈 창
const WINDOWS = [[520, 452], [580, 452], [640, 452], [720, 430], [780, 430], [1060, 430], [1120, 430], [1180, 436], [1240, 444], [700, 500], [760, 500], [1000, 500]];

function hullPath(g) {
  g.beginPath();
  HULL.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  g.closePath();
}

/** 창 안: 바닥 + 위 조명 + 승무원 다섯 (lights 0~1, rim 0~1) */
function drawInterior(g, C, time, lights, rim) {
  const { x, y, w, h } = WIN;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = C.mapFloorB; g.fillRect(x, y, w, h);
  g.fillStyle = C.mapWall; g.fillRect(x, y, w, h * 0.42);
  g.fillStyle = C.mapPropDark; g.fillRect(x, y + h * 0.42, w, 2);
  // 벽에 걸린 것: 시계·모니터(작게)
  g.fillStyle = C.mapScreen; g.globalAlpha = 0.5; g.fillRect(x + 14, y + 8, 18, 11); g.globalAlpha = 1;
  g.fillStyle = C.mapPaper; g.beginPath(); g.arc(x + w - 22, y + 13, 5, 0, Math.PI * 2); g.fill();
  // 천장 조명이 바닥에 떨어진 자리(평평한 단색)
  g.fillStyle = C.mapLamp; g.globalAlpha = 0.12 * lights;
  g.beginPath(); g.moveTo(x + w * 0.3, y); g.lineTo(x + w * 0.7, y); g.lineTo(x + w * 0.9, y + h); g.lineTo(x + w * 0.1, y + h); g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.fillStyle = C.mapLamp; g.fillRect(x + w * 0.38, y + 1, w * 0.24, 2.5);
  // 승무원
  const r = 7.2, base = y + h * 0.7;
  CREW.forEach((c, i) => {
    const cx = x + 18 + i * ((w - 36) / 4);
    const bob = Math.sin(time * 2.1 + i * 1.3) * 0.6;
    if (i === 2 && rim > 0) { // 붉은 테두리: 같은 몸을 마피아 색으로 조금 크게 뒤에
      g.globalAlpha = rim;
      drawCharacterPose(g, cx, base + bob, r * 1.16, C.mafia, i % 2 ? -1 : 1, false, 0, 'alive', time);
      g.globalAlpha = 1;
    }
    drawCharacterPose(g, cx, base + bob, r, colorHex(c), i % 2 ? -1 : 1, false, 0, 'alive', time);
  });
  // 불이 꺼지면 실내 전체를 어둡게 덮는다(테두리만 남게, 붉은 쪽은 덮은 뒤 다시 한 번)
  if (lights < 1) {
    g.fillStyle = C.void; g.globalAlpha = 0.9 * (1 - lights); g.fillRect(x, y, w, h); g.globalAlpha = 1;
    if (rim > 0) {
      const cx = x + 18 + 2 * ((w - 36) / 4);
      const by = base + Math.sin(time * 2.1 + 2.6) * 0.6;
      g.globalAlpha = rim * (1 - lights);
      drawCharacterPose(g, cx, by, r * 1.16, C.mafia, 1, false, 0, 'alive', time); // 붉은 테두리
      drawCharacterPose(g, cx, by, r, C.void, 1, false, 0, 'alive', time); // 그 안은 검은 실루엣(외눈만 남는다)
      g.fillStyle = C.void; g.globalAlpha = 0.8 * rim * (1 - lights);
      g.beginPath(); g.arc(cx + r * 0.25, by - r * 1.35, r * 0.2, 0, Math.PI * 2); g.fill(); // 안테나 끝 불도 끈다
      g.globalAlpha = 1;
    }
  }
  g.restore();
  // 창틀
  g.strokeStyle = C.mapHullEdge; g.lineWidth = 3; g.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  g.strokeStyle = C.mapHullSeam; g.lineWidth = 1; g.strokeRect(x - 5, y - 5, w + 10, h + 10);
}

function drawShip(g, C, time, lights, rim) {
  // 엔진 분사(느린 맥동, 단색 삼각형)
  const flick = 0.75 + Math.sin(time * 9) * 0.08 + Math.sin(time * 23) * 0.04;
  g.fillStyle = C.mapLamp; g.globalAlpha = 0.5;
  g.beginPath(); g.moveTo(205, 440); g.lineTo(205 - 120 * flick, 470); g.lineTo(205, 500); g.closePath(); g.fill();
  g.fillStyle = C.accent; g.globalAlpha = 0.8;
  g.beginPath(); g.moveTo(205, 456); g.lineTo(205 - 60 * flick, 470); g.lineTo(205, 484); g.closePath(); g.fill();
  g.globalAlpha = 1;
  // 몸체
  g.fillStyle = C.mapHull; hullPath(g); g.fill();
  g.strokeStyle = C.mapHullEdge; g.lineWidth = 2.5; g.stroke();
  // 판 이음새·띠
  g.save(); hullPath(g); g.clip();
  g.strokeStyle = C.mapHullSeam; g.lineWidth = 1.5;
  for (let x = 260; x < 1500; x += 70) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x, 620); g.stroke(); }
  g.fillStyle = C.mapWall; g.fillRect(150, 512, 1400, 10);
  g.fillStyle = C.accent; g.globalAlpha = 0.55; g.fillRect(150, 515, 1400, 3); g.globalAlpha = 1;
  g.restore();
  // 다른 창들(불빛)
  for (const [wx, wy] of WINDOWS) {
    g.fillStyle = C.mapPropDark; g.fillRect(wx - 2, wy - 2, 34, 20);
    g.fillStyle = C.mapLamp; g.globalAlpha = 0.15 + 0.4 * lights; g.fillRect(wx, wy, 30, 16); g.globalAlpha = 1;
  }
  // 안테나 + 꼭대기 표시등(느리게 깜빡, 약 0.8Hz)
  g.strokeStyle = C.mapHullEdge; g.lineWidth = 2; g.beginPath(); g.moveTo(1022, 330); g.lineTo(1022, 286); g.stroke();
  g.fillStyle = C.mafia; g.globalAlpha = 0.35 + 0.65 * (Math.sin(time * 5) > 0.2 ? 1 : 0.2); g.beginPath(); g.arc(1022, 284, 3.5, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  drawInterior(g, C, time, lights, rim);
}

function drawPlanet(g, C) {
  const cx = 1330, cy = 1010, r = 520;
  g.fillStyle = C.bg2; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = C.bg1;
  g.beginPath(); g.arc(cx + 140, cy + 90, r, 0, Math.PI * 2); g.fill(); // 밤쪽
  g.strokeStyle = C.line; g.lineWidth = 2;
  for (const k of [0.62, 0.78, 0.9]) { g.beginPath(); g.ellipse(cx, cy, r * k, r * k * 0.18, -0.25, Math.PI, Math.PI * 2); g.stroke(); }
  g.restore();
  g.strokeStyle = C.lineStrong; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.08, Math.PI * 1.62); g.stroke();
}

export function initIntro() {
  const root = $('intro');
  let skip = false;
  try { skip = sessionStorage.getItem(KEY) === '1'; } catch { /* 무시 */ }
  if (skip || !root) { root?.remove(); resolveDone(); return; }
  show(root, true);
  const cv = $('intro-canvas');
  const g = cv.getContext('2d');
  const stars = makeStars();
  const still = reducedMotion();
  let t0 = performance.now();
  let raf = 0, done = false, ready = false, gate = false, score = { stop() {} };
  const logo = mountLogo($('intro-logo'), { hidden: true, still });

  const resize = () => {
    const dpr = Math.min(canvasDpr(), 2);
    cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
  };
  resize();
  const ro = new ResizeObserver(() => { resize(); if (still) frame(T.press + 1); else if (gate) frame(0); });
  ro.observe(cv);

  function frame(t) {
    const C = colors();
    const W = cv.width, H = cv.height;
    const fit = Math.max(W / VW, H / VH); // 화면을 덮게
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = C.void; g.fillRect(0, 0, W, H);
    if (gate) { // 시작 전: 별만 가만히
      g.setTransform(fit, 0, 0, fit, (W - VW * fit) / 2, (H - VH * fit) / 2);
      g.fillStyle = C.text1;
      for (const s of stars) { g.globalAlpha = s.z ? 0.45 : 0.22; g.fillRect(s.x - VW * 0.2, s.y, s.r, s.r); }
      g.globalAlpha = 1;
      return;
    }
    // 카메라: 창으로 다가갔다가(zoomA→zoomB) 로고 때 살짝 물러난다
    const zIn = easeInOut((t - T.zoomA) / (T.zoomB - T.zoomA));
    const zOut = easeInOut((t - T.logo) / 1.2);
    const zoom = 1 + 4.6 * zIn - 2.2 * zOut;
    const focusX = WIN.x + WIN.w / 2, focusY = WIN.y + WIN.h / 2;
    const fx = VW / 2 + (focusX - VW / 2) * (zIn - zOut * 0.6), fy = VH / 2 + (focusY - VH / 2) * (zIn - zOut * 0.6) + 95 * zOut; // 로고 때는 창을 화면 위쪽으로
    // 별(카메라와 따로, 느린 흐름)
    g.setTransform(fit, 0, 0, fit, (W - VW * fit) / 2, (H - VH * fit) / 2);
    const starA = clamp01(t / 0.8);
    g.fillStyle = C.text1;
    for (const s of stars) {
      const x = ((s.x - t * (s.z ? 22 : 8)) % (VW * 1.4) + VW * 1.4) % (VW * 1.4) - VW * 0.2;
      g.globalAlpha = starA * (s.z ? 0.55 : 0.28) * (1 - 0.6 * zIn * (1 - zOut));
      g.fillRect(x, s.y, s.r, s.r);
    }
    g.globalAlpha = 1;
    // 행성은 카메라를 조금만 따라온다(원근)
    g.save();
    g.translate(VW / 2, VH / 2); g.scale(1 + (zoom - 1) * 0.08, 1 + (zoom - 1) * 0.08); g.translate(-VW / 2, -VH / 2);
    drawPlanet(g, C);
    g.restore();
    // 우주선
    const slide = (1 - ease(t / T.shipIn)) * 520;
    const drift = Math.sin(t * 0.7) * 4;
    const lights = t < T.flicker ? 1 : t < T.flicker + 0.08 ? 0.15 : t < T.dark ? 1 : Math.max(0, 1 - (t - T.dark) / 0.12);
    const rim = clamp01((t - T.rim) / 0.5);
    g.save();
    g.translate(VW / 2, VH / 2); g.scale(zoom, zoom); g.translate(-fx, -fy);
    g.translate(slide, drift);
    drawShip(g, C, t, lights, rim);
    g.restore();
    // 로고 아래를 받치는 어둠(로고가 읽히게) — 가장자리만
    const dim = clamp01((t - T.logo) / 0.8) * 0.55;
    if (dim > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.scrim; g.globalAlpha = dim; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (!ready && t >= T.logo) { ready = true; root.classList.add('is-logo'); logo.play(); }
    if (t >= T.press) root.classList.add('is-ready');
  }

  function loop(now) {
    if (done) return;
    frame((now - t0) / 1000);
    raf = requestAnimationFrame(loop);
  }

  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    logo.destroy();
    score.stop();
    try { sessionStorage.setItem(KEY, '1'); } catch { /* 무시 */ }
    sfx('rolePop'); // 첫 입력 = 오디오 잠금 해제 + 짧은 시작음
    root.classList.add('is-out');
    window.removeEventListener('keydown', onKey, true);
    setTimeout(() => { root.remove(); resolveDone(); }, still ? 0 : 420);
  };
  // 장면 + 소리를 같은 순간에 시작 (소리 시간표는 화면 시간표 T·로고 등장 시각에서 계산)
  const start = () => {
    if (done) return;
    gate = false;
    root.classList.remove('is-gate');
    t0 = performance.now();
    score = playIntroScore({
      T,
      letters: Array.from({ length: 7 }, (_, i) => T.logo + logoLandMs(i) / 1000),
      lampAt: T.logo + LOGO_PLAY.LAMP_AT / 1000,
    });
    raf = requestAnimationFrame(loop);
  };
  let opening = false;
  const openGate = () => { if (opening) return; opening = true; unlockAudio().then(start); };
  const onKey = (e) => {
    if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (gate) openGate(); else finish();
  };
  // 게이트에서는 click(손을 뗀 뒤 = 소리를 열 수 있는 입력)으로 시작, 장면 중에는 누르는 즉시 넘김
  root.addEventListener('click', () => { if (gate) openGate(); });
  root.addEventListener('pointerdown', (e) => { if (gate || opening && raf === 0) return; e.preventDefault(); finish(); });
  window.addEventListener('keydown', onKey, true);

  if (still) { root.classList.add('is-logo', 'is-ready', 'is-still'); ready = true; logo.play(); frame(T.press + 1); }
  else if (audioRunning()) start();
  else { gate = true; root.classList.add('is-gate'); frame(0); }
}
