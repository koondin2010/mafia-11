// 로비/대기실 배경: 아주 옅고 드문 별 점 2겹, 매우 느린 이동. 저사양 모드에서는 정지 1회 렌더.
import { canvasDpr, getPref } from '../prefs.js';
import { colors } from './palette.js';

let cv, g, stars = [], raf = 0, running = false, last = 0;

function seedStars(w, h) {
  const n = Math.round((w * h) / 9000);
  stars = Array.from({ length: n }, (_, i) => ({
    x: Math.random() * w, y: Math.random() * h,
    layer: i % 3 === 0 ? 1 : 0, // 0 = 먼 별, 1 = 가까운 별
  }));
}

function resize() {
  const dpr = canvasDpr();
  const w = cv.clientWidth, h = cv.clientHeight;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  seedStars(w, h);
  draw(0);
}

function draw(dt) {
  const w = cv.clientWidth, h = cv.clientHeight;
  g.clearRect(0, 0, w, h);
  g.fillStyle = colors().text1;
  for (const s of stars) {
    s.x -= dt * (s.layer ? 3 : 1.2);
    if (s.x < 0) s.x += w;
    g.globalAlpha = s.layer ? 0.32 : 0.16;
    const r = s.layer ? 1.1 : 0.8;
    g.fillRect(s.x, s.y, r, r);
  }
  g.globalAlpha = 1;
}

function loop(t) {
  if (!running) return;
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
  last = t;
  draw(dt);
  raf = requestAnimationFrame(loop);
}

export function initStars(canvas) {
  cv = canvas; g = cv.getContext('2d');
  new ResizeObserver(resize).observe(cv);
}

export function setStarsActive(on) {
  cv.classList.toggle('hidden', !on);
  if (on && !running && !getPref('lowSpec')) { running = true; last = 0; raf = requestAnimationFrame(loop); }
  if (on && getPref('lowSpec')) { running = false; resize(); }
  if (!on) { running = false; cancelAnimationFrame(raf); }
}
