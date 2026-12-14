// 캔버스 미니게임 공용 틀 (외계 온실·사막 기지 12종)
//   가상 좌표(w×h)로 그리고, 포인터는 orientation.js(toLocalPoint/localRect)를 거쳐 같은 가상 좌표로 바꿔 준다(강제 회전 화면 포함).
//   그림은 requestAnimationFrame마다 draw(ctx, t) — 색은 palette.js colors()(토큰)만 쓴다.
import { el } from '../dom.js';
import { toLocalPoint, localRect } from '../orientation.js';
import { colors } from '../render/palette.js';
import { canvasDpr } from '../prefs.js';

export const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {HTMLElement} container
 * @param {{ w:number, h:number, label:string, hint?:string, draw:(ctx, t:number)=>void,
 *   down?:(p, e)=>void, move?:(p, e)=>void, up?:(p, e)=>void, side?:HTMLElement[] }} o
 */
export function makeStage(container, o) {
  const canvas = el('canvas', { class: 'mg-stage', role: 'img', 'aria-label': o.label });
  canvas.style.aspectRatio = `${o.w} / ${o.h}`;
  canvas.style.setProperty('--mg-ratio', String(o.w / o.h)); // 높이 한도(CSS) 안에서 폭을 줄여 비율 유지
  const kids = [canvas];
  if (o.hint) kids.push(el('p', { class: 'hint mg-stage-hint' }, o.hint));
  const box = el('div', { class: 'mg-stage-box' }, el('div', { class: 'mg-stage-main' }, ...kids), ...(o.side?.length ? [el('div', { class: 'mg-stage-side' }, ...o.side)] : []));
  container.append(box);
  const ctx = canvas.getContext('2d');
  let alive = true, raf = 0, drag = null;

  const fit = () => {
    const dpr = canvasDpr();
    const W = Math.max(1, Math.round(canvas.offsetWidth * dpr)), H = Math.max(1, Math.round(canvas.offsetHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  };
  const ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
  ro?.observe(canvas);

  const toV = (e) => {
    const p = toLocalPoint(e.clientX, e.clientY);
    const r = localRect(canvas);
    return { x: ((p.x - r.x) / Math.max(1, r.w)) * o.w, y: ((p.y - r.y) / Math.max(1, r.h)) * o.h };
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    drag = e.pointerId;
    o.down?.(toV(e), e);
  });
  canvas.addEventListener('pointermove', (e) => { o.move?.(toV(e), e, drag === e.pointerId); });
  const end = (e) => { if (drag !== e.pointerId) return; drag = null; o.up?.(toV(e), e); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  const loop = (t) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    fit();
    ctx.setTransform(canvas.width / o.w, 0, 0, canvas.height / o.h, 0, 0);
    ctx.clearRect(0, 0, o.w, o.h);
    o.draw(ctx, t);
  };
  raf = requestAnimationFrame(loop);
  return {
    canvas, box,
    shake() { if (reduced()) return; box.classList.remove('is-miss'); void box.offsetWidth; box.classList.add('is-miss'); },
    done() { box.classList.add('is-complete'); },
    undone() { box.classList.remove('is-complete'); },
    stop() { alive = false; cancelAnimationFrame(raf); ro?.disconnect(); },
  };
}

/* ── 그림 도우미 ── */
export const C = () => colors();

export function rr(ctx, x, y, w, h, r = 6) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

/** 토큰 색 두 개를 섞는다(#rrggbb 또는 rgba(...)) → rgba 문자열 */
export function mix(a, b, t, alpha = 1) {
  const pa = parse(a), pb = parse(b);
  const m = (i) => Math.round(pa[i] + (pb[i] - pa[i]) * t);
  return `rgba(${m(0)}, ${m(1)}, ${m(2)}, ${alpha})`;
}
export function alpha(c, a) { const p = parse(c); return `rgba(${p[0]}, ${p[1]}, ${p[2]}, ${a})`; }
const cacheP = new Map();
export function parse(c) {
  if (cacheP.has(c)) return cacheP.get(c);
  let v = [0, 0, 0];
  if (c?.startsWith('#')) { const n = parseInt(c.slice(1, 7), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; }
  else if (c?.startsWith('rgb')) v = c.replace(/[^\d.,]/g, '').split(',').slice(0, 3).map(Number);
  cacheP.set(c, v);
  return v;
}

/** 금속 판(윗면 광택 + 1px 테두리) */
export function plate(ctx, x, y, w, h, fill, edge, r = 6) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = alpha(C().text1, 0.08);
  ctx.fillRect(x + 2, y + 1, w - 4, 1);
}

/** 가운데 정렬 글자 */
export function label(ctx, text, x, y, { size = 12, color, weight = 600, align = 'center', base = 'middle' } = {}) {
  ctx.font = `${weight} ${size}px ${C().font || 'sans-serif'}`;
  ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillStyle = color ?? C().text1;
  ctx.fillText(text, x, y);
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
