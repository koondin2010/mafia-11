// 오리지널 캐릭터 도형: 둥근 물방울 몸통 + 큰 외눈 + 안테나 + 짧은 두 다리.
// 에셋 파일 없이 Canvas로만 그린다. 로비(characterCanvas)와 인게임(drawCharacterPose)이 같은 drawCharacter를 쓴다.
// ※ 몸통·눈·안테나 모양은 바꾸지 않는다. 인게임 연출은 좌우 반전 + 걷기(다리 교차 + 바운스).
import { COLORS } from '/shared/constants.js';
import { XMAS } from './xmas.js';
import { colors } from './palette.js';

export function colorHex(colorId) {
  return COLORS.find((c) => c.id === colorId)?.hex ?? '#999999';
}

function shade(hex, amt, alpha = 1) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
  if (alpha < 1) return `rgba(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)}, ${alpha})`;
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/** 어둡게 만든 #hex (쓰러진 자세용) */
function darkerHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt))).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

/** 안테나(몸통보다 먼저, 산타모자 위에 한 번 더 — 모자를 뚫고 나온 모양). 모양은 늘 같다 */
function drawAntenna(g, cx, cy, r, hex) {
  g.strokeStyle = shade(hex, -60);
  g.lineWidth = Math.max(1, r * 0.12);
  g.beginPath();
  g.moveTo(cx + r * 0.2, cy - r * 0.85);
  g.quadraticCurveTo(cx + r * 0.45, cy - r * 1.25, cx + r * 0.25, cy - r * 1.35);
  g.stroke();
  g.fillStyle = '#ffd84d';
  g.beginPath();
  g.arc(cx + r * 0.25, cy - r * 1.35, r * 0.16, 0, Math.PI * 2);
  g.fill();
}

/**
 * 겨울 장식(12월·1월): 자기 몸 색을 닮은 산타모자. 머리 위에 얹고 끝은 뒤쪽(-x)으로 처진다.
 * 몸통·눈·안테나 모양은 그대로 — 안테나는 모자를 뚫고 나온다.
 */
function drawSantaHat(g, cx, cy, r, hex) {
  const C = colors();
  const tipX = cx - r * 0.98, tipY = cy - r * 1.12;
  // 모자 몸통(내 색, 살짝 진하게)
  const grad = g.createLinearGradient(cx, cy - r * 1.55, cx, cy - r * 0.8);
  grad.addColorStop(0, shade(hex, 12));
  grad.addColorStop(1, shade(hex, -40));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx - r * 0.6, cy - r * 0.8);
  g.quadraticCurveTo(cx - r * 0.62, cy - r * 1.3, cx - r * 0.12, cy - r * 1.52);
  g.quadraticCurveTo(cx - r * 0.72, cy - r * 1.62, tipX + r * 0.06, tipY - r * 0.04);
  g.quadraticCurveTo(cx - r * 0.5, cy - r * 1.3, cx - r * 0.38, cy - r * 1.12);
  g.lineTo(cx - r * 0.12, cy - r * 1.52);
  g.quadraticCurveTo(cx + r * 0.42, cy - r * 1.4, cx + r * 0.6, cy - r * 0.8);
  g.closePath();
  g.fill();
  g.strokeStyle = shade(hex, -85);
  g.lineWidth = Math.max(1, r * 0.07);
  g.stroke();
  // 하얀 털 테두리
  g.fillStyle = C.xmasWhite;
  g.beginPath();
  if (g.roundRect) g.roundRect(cx - r * 0.7, cy - r * 0.94, r * 1.4, r * 0.26, r * 0.13);
  else g.rect(cx - r * 0.7, cy - r * 0.94, r * 1.4, r * 0.26);
  g.fill();
  g.strokeStyle = C.xmasCap;
  g.lineWidth = Math.max(1, r * 0.05);
  g.stroke();
  // 방울
  g.fillStyle = C.xmasWhite;
  g.beginPath(); g.arc(tipX, tipY, r * 0.19, 0, Math.PI * 2); g.fill();
  g.stroke();
}

/** size px 정사각형 캔버스를 만들어 캐릭터를 그린다. */
export function characterCanvas(colorId, size = 40) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cv = document.createElement('canvas');
  cv.width = size * dpr;
  cv.height = size * dpr;
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  drawCharacter(g, size / 2, size * 0.52, size * 0.33, colorHex(colorId));
  return cv;
}

/**
 * 다리 두 개. 몸통보다 먼저 그려서 윗부분은 몸통에 가려진다.
 * @param {number|null} step 걷기 위상(라디안). null이면 서 있는 자세
 */
function drawLegs(g, cx, cy, r, hex, step) {
  const w = r * 0.3, top = cy + r * 0.55, len = r * 0.72;
  const s = step === null ? 0 : Math.sin(step);
  g.fillStyle = shade(hex, -55);
  g.strokeStyle = shade(hex, -90);
  g.lineWidth = Math.max(1, r * 0.06);
  for (const side of [-1, 1]) {
    const k = s * side; // 한쪽이 앞으로 나갈 때 다른 쪽은 뒤로
    const x = cx + side * r * 0.36 + k * r * 0.22;
    const lift = step === null ? 0 : Math.max(0, k) * r * 0.2; // 앞으로 내딛는 발은 살짝 들린다
    const h = len - lift;
    g.beginPath();
    if (g.roundRect) g.roundRect(x - w / 2, top, w, h, [0, 0, w * 0.45, w * 0.45]);
    else g.rect(x - w / 2, top, w, h); // 구형 브라우저
    g.fill();
    g.stroke();
  }
}

/** (cx, cy) 몸통 중심, r 반지름 기준으로 그린다. legStep: 걷기 위상(null = 서 있음). eyeClosed: 쓰러진 자세 전용 */
export function drawCharacter(g, cx, cy, r, hex, legStep = null, eyeClosed = false) {
  drawLegs(g, cx, cy, r, hex, legStep);

  // 안테나
  drawAntenna(g, cx, cy, r, hex);

  // 물방울 몸통 (아래가 넓은 형태)
  const grad = g.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, shade(hex, 30));
  grad.addColorStop(1, shade(hex, -35));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.bezierCurveTo(cx + r * 0.75, cy - r, cx + r * 1.05, cy + r * 0.2, cx + r * 0.85, cy + r * 0.8);
  g.quadraticCurveTo(cx, cy + r * 1.1, cx - r * 0.85, cy + r * 0.8);
  g.bezierCurveTo(cx - r * 1.05, cy + r * 0.2, cx - r * 0.75, cy - r, cx, cy - r);
  g.fill();
  g.strokeStyle = shade(hex, -80);
  g.lineWidth = Math.max(1, r * 0.08);
  g.stroke();

  if (eyeClosed) {
    // 감은 눈: 눈꺼풀(몸통보다 살짝 어둡게) + 아래로 휜 속눈썹 선
    g.fillStyle = shade(hex, -18);
    g.beginPath(); g.arc(cx, cy - r * 0.05, r * 0.38, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#141a33';
    g.lineWidth = Math.max(1, r * 0.1);
    g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy - r * 0.12, r * 0.26, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    g.lineCap = 'butt';
    if (XMAS) { drawSantaHat(g, cx, cy, r, hex); drawAntenna(g, cx, cy, r, hex); }
    return;
  }

  // 외눈
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx, cy - r * 0.05, r * 0.38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#141a33';
  g.beginPath();
  g.arc(cx + r * 0.08, cy - r * 0.02, r * 0.18, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx + r * 0.14, cy - r * 0.1, r * 0.06, 0, Math.PI * 2);
  g.fill();
  if (XMAS) { drawSantaHat(g, cx, cy, r, hex); drawAntenna(g, cx, cy, r, hex); }
}

/** 유령: 다리 대신 물결치며 흐려지는 아랫단. 몸통 윗부분·눈·안테나는 살아있을 때와 같다. */
function drawGhostBody(g, cx, cy, r, hex, t) {
  // 안테나
  drawAntenna(g, cx, cy, r, hex);

  // 몸통: 윗부분은 같은 곡선, 아래는 물결 + 아래로 갈수록 투명
  const bottom = cy + r * 1.25;
  const grad = g.createLinearGradient(cx, cy - r, cx, bottom);
  grad.addColorStop(0, shade(hex, 30));
  grad.addColorStop(0.55, shade(hex, -10));
  grad.addColorStop(1, shade(hex, -35, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.bezierCurveTo(cx + r * 0.75, cy - r, cx + r * 1.05, cy + r * 0.2, cx + r * 0.9, bottom - r * 0.2);
  const waves = 4;
  for (let i = 0; i < waves; i++) {
    const x0 = cx + r * 0.9 - (i * 1.8 * r) / waves;
    const x1 = cx + r * 0.9 - ((i + 1) * 1.8 * r) / waves;
    const dip = Math.sin(t * 4 + i * 1.7) * r * 0.12;
    g.quadraticCurveTo((x0 + x1) / 2, bottom + dip + (i % 2 ? -r * 0.18 : r * 0.05), x1, bottom - r * 0.2);
  }
  g.bezierCurveTo(cx - r * 1.05, cy + r * 0.2, cx - r * 0.75, cy - r, cx, cy - r);
  g.fill();

  // 외눈 (살아있을 때와 같음)
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx, cy - r * 0.05, r * 0.38, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#141a33';
  g.beginPath(); g.arc(cx + r * 0.08, cy - r * 0.02, r * 0.18, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx + r * 0.14, cy - r * 0.1, r * 0.06, 0, Math.PI * 2); g.fill();
  if (XMAS) { drawSantaHat(g, cx, cy, r, hex); drawAntenna(g, cx, cy, r, hex); }
}

const STEP_RATE = 11; // 걷기 위상 속도(라디안/초) — 이동 속도에 맞춘 발걸음
export const GHOST_ALPHA = 0.5;

/**
 * 인게임용: 좌우 반전(facing -1 = 왼쪽) + 걷는 중 다리 교차 + 위아래 바운스.
 * @param {number} walkPhase 걷기 누적 시간(초). moving이 false면 서 있는 자세.
 * @param {'alive'|'ghost'|'dead'} pose 기본 'alive'는 기존과 완전히 같다.
 *   ghost: 반투명 + 물결 아랫단 + 둥실 떠다님 (walkPhase 대신 time 사용)
 *   dead : 옆으로 쓰러짐 + 살짝 어둡게 + 눈 감음 + 얇은 외곽 그림자
 * @param {number} time 초 단위 시각(유령 떠다님용)
 */
export function drawCharacterPose(g, cx, cy, r, hex, facing = 1, moving = false, walkPhase = 0, pose = 'alive', time = 0) {
  if (pose === 'ghost') {
    g.save();
    g.globalAlpha *= GHOST_ALPHA;
    g.translate(cx, cy + Math.sin(time * 2.4) * r * 0.18 - r * 0.15);
    if (facing < 0) g.scale(-1, 1);
    drawGhostBody(g, 0, 0, r, hex, time);
    g.restore();
    return;
  }
  if (pose === 'dead') {
    g.save();
    g.translate(cx, cy + r * 0.55);
    // 얇은 외곽 그림자
    g.fillStyle = shade(hex, -120, 0.35);
    g.beginPath(); g.ellipse(0, r * 0.35, r * 1.55, r * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.rotate((facing < 0 ? -1 : 1) * Math.PI / 2); // 옆으로 쓰러짐
    drawCharacter(g, 0, 0, r, darkerHex(hex, -40), null, true);
    g.restore();
    return;
  }
  const step = moving ? walkPhase * STEP_RATE : null;
  const bounce = moving ? -Math.abs(Math.sin(step)) * r * 0.12 : 0; // 발을 디딜 때마다 한 번씩 튐
  g.save();
  g.translate(cx, cy + bounce);
  if (facing < 0) g.scale(-1, 1);
  drawCharacter(g, 0, 0, r, hex, step);
  g.restore();
}
