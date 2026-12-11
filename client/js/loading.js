// 첫 연결 로딩 화면 — 무료 서버가 잠들어 있으면 깨우는 데 수십 초가 걸린다. 그동안 빈 화면 대신
// 승무원 하나가 복도를 걷는 장면(Canvas, 좌우로 흐르는 바닥·벽 조명·문) + 단계 글 + 돌아가는 팁을 보여 준다.
// 첫 welcome을 받으면 사라지고 다시 나오지 않는다(그 뒤 끊김은 상단 띠가 맡는다).
import { $, show } from './dom.js';
import { colors } from './render/palette.js';
import { drawCharacterPose, colorHex } from './render/character.js';
import { reducedMotion } from './audio.js';
import { canvasDpr, getPref } from './prefs.js';

const TIPS = [
  '긴급 회의 버튼은 회의가 끝난 뒤 잠깐 아무도 못 눌러요. 시체 신고는 언제든 돼요.',
  '마피아는 벤트로 방 사이를 몰래 옮겨 다닐 수 있어요.',
  '유령이 되어도 미션을 계속하면 시민팀을 도울 수 있어요.',
  '정전 중에는 시민의 시야가 좁아져요. 전력실 배선판 두 개를 고치면 돌아와요.',
  '산소 위기는 시간 안에 고치지 못하면 마피아가 이겨요.',
  '투표는 한 번만 할 수 있어요. 확인 말풍선에서 한 번 더 확인해요.',
  '방 코드를 몰라도 첫 화면의 열린 방 목록에서 바로 들어갈 수 있어요.',
  'M 키로 지도를 열 수 있어요. 마피아팀에겐 그 지도가 곧 사보타주 화면이에요.',
];
const WALKERS = ['crimson', 'cobalt', 'amber', 'lime', 'violet', 'tangerine', 'sky', 'pink'];

let root, cv, g, raf = 0, active = false, started = 0, tipTimer = 0, tipIdx = 0, delayTimer = 0, gone = false;
let walker = WALKERS[Math.floor(Math.random() * WALKERS.length)];

function resize() {
  const dpr = Math.min(canvasDpr(), 2);
  cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
}

/** 복도 한 장면 — t초, 바닥이 왼쪽으로 흐르고 캐릭터는 가운데서 제자리걸음 */
function draw(t) {
  const C = colors();
  const dpr = cv.width / Math.max(1, cv.clientWidth);
  const W = cv.clientWidth, H = cv.clientHeight;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const tile = Math.round(H / 3.4);
  const floorY = Math.round(H * 0.7);
  const speed = tile * 1.9; // px/s
  const off = (t * speed) % tile;
  // 벽면
  g.fillStyle = C.mapWall; g.fillRect(0, 0, W, floorY);
  g.fillStyle = C.mapWallEdge; g.fillRect(0, floorY - 2, W, 2);
  // 벽 장식: 조명 · 표지판 · 문 — 4칸마다 반복
  const span = tile * 4, offS = (t * speed) % span;
  for (let x = -offS - span; x < W + span; x += span) {
    g.fillStyle = C.mapPropDark; g.fillRect(x + tile * 0.4, floorY - tile * 0.92, tile * 0.9, tile * 0.16);
    g.fillStyle = C.mapLamp; g.fillRect(x + tile * 0.46, floorY - tile * 0.86, tile * 0.78, tile * 0.06);
    g.fillStyle = C.mapLamp; g.globalAlpha = 0.07;
    g.beginPath(); g.moveTo(x + tile * 0.4, floorY - tile * 0.8); g.lineTo(x + tile * 1.3, floorY - tile * 0.8); g.lineTo(x + tile * 1.8, floorY + tile * 0.9); g.lineTo(x - tile * 0.1, floorY + tile * 0.9); g.closePath(); g.fill();
    g.globalAlpha = 1;
    // 문(두 짝, 가운데 노란 띠)
    const dx = x + tile * 2.3;
    g.fillStyle = C.mapPropDark; g.fillRect(dx, floorY - tile * 1.25, tile * 1.1, tile * 1.25);
    g.fillStyle = C.mapProp; g.fillRect(dx + 3, floorY - tile * 1.2, tile * 0.55 - 4, tile * 1.2); g.fillRect(dx + tile * 0.55 + 1, floorY - tile * 1.2, tile * 0.55 - 4, tile * 1.2);
    g.fillStyle = C.mapHazard; g.globalAlpha = 0.7; g.fillRect(dx + 3, floorY - tile * 0.66, tile * 1.1 - 6, 3); g.globalAlpha = 1;
  }
  // 바닥 타일
  for (let x = -off - tile; x < W + tile; x += tile) {
    g.fillStyle = (Math.round((x + off) / tile) + Math.floor(t * speed / tile)) % 2 ? C.mapHallA : C.mapHallB;
    g.fillRect(x, floorY, tile, H - floorY);
    g.fillStyle = C.mapDecoDark; g.fillRect(x, floorY, 1.5, H - floorY);
  }
  g.strokeStyle = C.mapGuide; g.lineWidth = 2; g.setLineDash([tile * 0.4, tile * 0.3]); g.lineDashOffset = t * speed;
  g.beginPath(); g.moveTo(0, floorY + (H - floorY) * 0.55); g.lineTo(W, floorY + (H - floorY) * 0.55); g.stroke(); g.setLineDash([]);
  // 걷는 승무원
  const r = tile * 0.3;
  const still = reducedMotion() || getPref('lowSpec');
  // 뒤에서 유령 하나가 조용히 따라온다
  g.globalAlpha = 0.75;
  drawCharacterPose(g, W / 2 - tile * 2.4, floorY - r * 0.2 + Math.sin(t * 1.6) * r * 0.15, r * 0.92, colorHex('silver'), 1, false, 0, 'ghost', t);
  g.globalAlpha = 1;
  drawCharacterPose(g, W / 2, floorY + r * 0.2, r, colorHex(walker), 1, !still, still ? 0 : t * 9, 'alive', t);
}

function loop(now) {
  if (!active) return;
  draw((now - started) / 1000);
  raf = requestAnimationFrame(loop);
}

function nextTip() {
  tipIdx = (tipIdx + 1) % TIPS.length;
  const el = $('loading-tip');
  el.classList.remove('is-in'); void el.offsetWidth;
  el.textContent = TIPS[tipIdx];
  el.classList.add('is-in');
}

function open() {
  if (active || gone) return;
  active = true;
  show(root, true);
  resize();
  started = performance.now();
  tipIdx = Math.floor(Math.random() * TIPS.length) - 1;
  nextTip();
  tipTimer = setInterval(nextTip, 5200);
  if (reducedMotion() || getPref('lowSpec')) draw(0.4); else raf = requestAnimationFrame(loop);
}

/** 단계 글 갱신 (main.js 연결 상태에서) */
export function setLoadingStatus(text, sub = '') {
  if (!root) return;
  $('loading-status').textContent = text;
  $('loading-sub').textContent = sub;
}

/** 지연 후 보여 준다(빠른 연결이면 아예 안 뜬다) */
export function showLoadingSoon(ms = 400) {
  if (gone || active || delayTimer) return;
  delayTimer = setTimeout(() => { delayTimer = 0; open(); }, ms);
}

/** 첫 welcome — 닫고 다시는 띄우지 않는다 */
export function finishLoading() {
  gone = true;
  clearTimeout(delayTimer); delayTimer = 0;
  if (!active) { root?.remove(); return; }
  active = false;
  cancelAnimationFrame(raf); clearInterval(tipTimer);
  root.classList.add('is-out');
  setTimeout(() => root.remove(), 380);
}

export function initLoading({ onRetry } = {}) {
  root = $('loading');
  cv = $('loading-canvas');
  g = cv.getContext('2d');
  new ResizeObserver(() => { if (active) { resize(); if (reducedMotion() || getPref('lowSpec')) draw(0.4); } }).observe(cv);
  $('loading-retry').addEventListener('click', () => onRetry?.());
  walker = WALKERS[Math.floor(Math.random() * WALKERS.length)];
}
