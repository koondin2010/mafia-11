// 캔버스용 색상 — tokens.css의 CSS 변수를 읽어 온다(캔버스에서도 토큰 외 색 하드코딩 금지).
const KEYS = [
  'bg-0', 'bg-1', 'bg-2', 'line', 'line-strong', 'text-1', 'text-2', 'text-3', 'accent', 'accent-ink', 'accent-line', 'mafia', 'crew', 'neutral', 'shot', 'infect', 'ok', 'warn', 'void', 'scrim',
  'map-floor-a', 'map-floor-b', 'map-hall-a', 'map-hall-b', 'map-wall', 'map-wall-edge', 'map-guide', 'map-prop', 'map-prop-edge',
  'map-prop-dark', 'map-crate', 'map-crate-edge', 'map-glass', 'map-plant',
  'map-hull', 'map-hull-seam', 'map-hull-edge', 'map-crate-blue', 'map-crate-blue-edge', 'map-crate-green', 'map-crate-green-edge',
  'map-plant-light', 'map-pot', 'map-barrel', 'map-barrel-band', 'map-liquid', 'map-label', 'map-star', 'map-paper', 'map-ink', 'map-wall-top', 'map-wall-top-edge', 'map-wall-face-hi', 'map-wall-face', 'map-wall-face-lo', 'map-wall-base', 'map-wall-seam', 'map-prop-top', 'map-prop-front', 'logo-face-hi', 'logo-face', 'logo-face-lo', 'logo-shine', 'logo-seam', 'logo-shade', 'logo-side', 'logo-side-mid', 'logo-side-dark', 'logo-num-hi', 'logo-num', 'logo-num-lo', 'logo-num-shine', 'logo-num-side', 'logo-num-side-dark', 'logo-outline', 'splat', 'splat-dark', 'map-vent', 'map-vent-edge', 'map-lamp', 'map-screen', 'map-deco-dark', 'map-deco-light', 'map-hazard', 'map-cross', 'map-door', 'map-door-edge', 'alarm', 'alarm-soft', 'gold', 'mark', 'wire-1', 'wire-2', 'wire-3', 'wire-4', 'fog', 'vignette', 'font', 'lover', 'belly',
];
let cache = null;

/** C.mapFloorA 처럼 camelCase로 접근 */
export function colors() {
  if (cache) return cache;
  const cs = getComputedStyle(document.documentElement);
  cache = {};
  for (const k of KEYS) cache[k.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())] = cs.getPropertyValue(`--${k}`).trim();
  return cache;
}

/** 방 색조(tint, 레이아웃 데이터)에 알파를 붙인다 */
export function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
