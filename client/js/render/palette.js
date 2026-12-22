// 캔버스용 색상 — tokens.css의 CSS 변수를 읽어 온다(캔버스에서도 토큰 외 색 하드코딩 금지).
const KEYS = [
  'bg-0', 'bg-1', 'bg-2', 'line', 'line-strong', 'text-1', 'text-2', 'text-3', 'accent', 'accent-ink', 'accent-line', 'mafia', 'crew', 'neutral', 'shot', 'infect', 'ok', 'warn', 'void', 'scrim', 'vent-timer', 'vent-timer-track', 'ptr-track', 'ptr-seance', 'ptr-stalk', 'fx-inspect', 'whistle-mark', 'xmas-red', 'xmas-green', 'xmas-white', 'xmas-gold', 'xmas-wire', 'xmas-cap', 'xmas-tree', 'xmas-tree-dark', 'xmas-trunk', 'snow',
  'map-floor-a', 'map-floor-b', 'map-hall-a', 'map-hall-b', 'map-wall', 'map-wall-edge', 'map-guide', 'map-prop', 'map-prop-edge',
  'map-prop-dark', 'map-crate', 'map-crate-edge', 'map-glass', 'map-plant',
  'map-hull', 'map-hull-seam', 'map-hull-edge', 'map-crate-blue', 'map-crate-blue-edge', 'map-crate-green', 'map-crate-green-edge',
  'map-plant-light', 'map-pot', 'map-barrel', 'map-barrel-band', 'map-liquid', 'map-label', 'map-star', 'map-paper', 'map-ink', 'map-wall-top', 'map-wall-top-edge', 'map-wall-face-hi', 'map-wall-face', 'map-wall-face-lo', 'map-wall-base', 'map-wall-seam', 'map-prop-top', 'map-prop-front', 'logo-face-hi', 'logo-face', 'logo-face-lo', 'logo-shine', 'logo-seam', 'logo-shade', 'logo-side', 'logo-side-mid', 'logo-side-dark', 'logo-num-hi', 'logo-num', 'logo-num-lo', 'logo-num-shine', 'logo-num-side', 'logo-num-side-dark', 'logo-outline', 'sign-red-hi', 'sign-red', 'sign-red-lo', 'sign-red-side', 'sign-red-side-dark', 'sign-red-shine', 'sign-teal-hi', 'sign-teal', 'sign-teal-lo', 'sign-teal-side', 'sign-teal-side-dark', 'sign-teal-shine', 'sign-yellow-hi', 'sign-yellow', 'sign-yellow-lo', 'sign-yellow-side', 'sign-yellow-side-dark', 'sign-yellow-shine', 'sign-pink-hi', 'sign-pink', 'sign-pink-lo', 'sign-pink-side', 'sign-pink-side-dark', 'sign-pink-shine', 'splat', 'splat-dark', 'burnt', 'burnt-hi', 'ember', 'bomb', 'bomb-fuse', 'bomb-hi', 'bomb-cap', 'bomb-rope', 'map-vent', 'map-vent-edge', 'map-lamp', 'map-screen', 'map-deco-dark', 'map-deco-light', 'map-hazard', 'map-cross', 'map-door', 'map-door-edge', 'alarm', 'alarm-soft', 'gold', 'mark', 'wire-1', 'wire-2', 'wire-3', 'wire-4', 'fog', 'vignette', 'font', 'lover', 'belly',
 'mg-water', 'mg-water-deep', 'mg-soil', 'mg-soil-dark', 'mg-pot', 'mg-pot-dark', 'mg-leaf', 'mg-leaf-dark', 'mg-leaf-dry', 'mg-leaf-dry-dark', 'mg-stem', 'mg-petal-1', 'mg-petal-2', 'mg-petal-3', 'mg-petal-4', 'mg-petal-5', 'mg-petal-6', 'mg-seed-1', 'mg-seed-2', 'mg-seed-3', 'mg-wood', 'mg-wood-dark', 'mg-nut-1', 'mg-nut-2', 'mg-nut-3', 'mg-glass', 'mg-sand', 'mg-sand-dark', 'mg-sand-light', 'mg-rock', 'mg-rock-dark', 'mg-sky', 'mg-sun', 'mg-panel', 'mg-panel-line', 'mg-metal', 'mg-metal-dark', 'mg-scope', 'mg-scope-line', 'mg-scope-target', 'mg-fuse', 'mg-fuse-blown', 'mg-ore', 'mg-crystal', 'mg-crystal-hi', 'mg-crystal-dark', 'mg-crystal-dim', 'mg-strata-1', 'mg-strata-2', 'mg-strata-3', 'mg-strata-4', 'mg-bit', 'mg-plasma', 'mg-plasma-dark', 'mg-alien', 'mg-alien-dark', 'mg-alien-spot', 'mg-night', 'mg-night-line', 'mg-star', 'mg-relay-off', 'map-flame', 'map-flame-core', 'map-gold', 'map-gold-dark', 'map-boulder', 'map-boulder-hi', 'map-boulder-lo', 'map-moss', 'map-moss-dark', 'map-tech', 'map-tech-line', 'mg-stone', 'mg-stone-light', 'mg-stone-dark', 'mg-carve', 'mg-gold', 'mg-gold-dark', 'mg-moss', 'mg-dirt', 'wire-copper', 'wire-5', 'wire-6', 'accent-hover', 'ok-line', 'ok-fill', 'mafia-line',
  'map-void', 'map-void-b', 'map-void-fleck', 'map-sand-a', 'map-sand-b', 'map-sand-ripple', 'map-rock-top', 'map-rock-face-hi', 'map-rock-face', 'map-rock-face-lo', 'map-rock-seam', 'map-foliage', 'map-foliage-dark', 'map-foliage-light', 'map-glass-frame', 'map-glass-shine', 'map-path-stone',
  'map-chasm', 'map-chasm-deep', 'map-mist', 'map-cable', 'map-cable-hi', 'map-gondola', 'map-gondola-dark', 'map-alien-plant', 'map-alien-plant-dark',
  'ttl-pf-hi', 'ttl-pf', 'ttl-pf-lo', 'ttl-pf-side', 'ttl-pf-side-dark', 'ttl-pf-strata', 'ttl-pf-cable', 'ttl-pf-gondola', 'ttl-pf-power', 'ttl-pf-power-lo',
  'ttl-tp-hi', 'ttl-tp', 'ttl-tp-lo', 'ttl-tp-side', 'ttl-tp-side-dark', 'ttl-tp-seam', 'ttl-tp-carve', 'ttl-tp-moss', 'ttl-tp-moss-dark', 'ttl-tp-sun', 'ttl-tp-sun-dark', 'ttl-tp-boulder', 'ttl-tp-boulder-lo',
  'scene-cn-sky-top', 'scene-cn-sky-bot', 'scene-cn-planet', 'scene-cn-planet-dark', 'scene-cn-cliff-1', 'scene-cn-cliff-2', 'scene-cn-cliff-3', 'scene-cn-mist', 'scene-cn-light', 'scene-cn-cable',
  'scene-tp-sky-top', 'scene-tp-sky-bot', 'scene-tp-sun', 'scene-tp-jungle-1', 'scene-tp-jungle-2', 'scene-tp-jungle-3', 'scene-tp-stone', 'scene-tp-stone-lo', 'scene-tp-mist', 'scene-tp-fire',
  'ttl-space-hi', 'ttl-space', 'ttl-space-lo', 'ttl-space-side', 'ttl-space-side-dark', 'ttl-space-line', 'ttl-space-nav-l', 'ttl-space-nav-r',
  'ttl-soul-hi', 'ttl-soul', 'ttl-soul-lo', 'ttl-soul-side', 'ttl-soul-vein', 'ttl-soul-leaf', 'ttl-soul-leaf-dark', 'ttl-soul-bloom', 'ttl-soul-bloom-core', 'ttl-soul-dew', 'ttl-soul-spore',
  'ttl-minds-hi', 'ttl-minds', 'ttl-minds-lo', 'ttl-minds-side', 'ttl-minds-side-dark', 'ttl-minds-strata', 'ttl-minds-crack', 'ttl-minds-sand', 'ttl-minds-sand-dark', 'ttl-minds-sun',
  'ttl-alg-crystal-hi', 'ttl-alg-crystal', 'ttl-alg-crystal-lo', 'ttl-alg-crystal-deep', 'ttl-alg-cactus-hi', 'ttl-alg-cactus', 'ttl-alg-cactus-dark', 'ttl-alg-spine', 'ttl-alg-bloom',
  'ttl-alg-glass-hi', 'ttl-alg-glass', 'ttl-alg-glass-lo', 'ttl-alg-frame', 'ttl-alg-frame-dark', 'ttl-alg-frame-hi', 'ttl-alg-soil', 'ttl-alg-soil-dark', 'ttl-alg-moss',
  'ttl-minds-crystal-hi', 'ttl-minds-crystal', 'ttl-minds-crystal-lo', 'ttl-minds-crystal-deep',
  'scene-ship-planet', 'scene-ship-planet-line', 'scene-ship-warp',
  'scene-gh-sky-top', 'scene-gh-sky-bot', 'scene-gh-moon', 'scene-gh-moon-dark', 'scene-gh-moon-2', 'scene-gh-hill', 'scene-gh-plant', 'scene-gh-bulb', 'scene-gh-dome', 'scene-gh-dome-line', 'scene-gh-window', 'scene-gh-spore',
  'scene-ds-sky-top', 'scene-ds-sky-mid', 'scene-ds-sky-bot', 'scene-ds-sun', 'scene-ds-sun-band', 'scene-ds-dune-1', 'scene-ds-dune-2', 'scene-ds-dune-3', 'scene-ds-base', 'scene-ds-light', 'scene-ds-sand',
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

/** 맵 모양(우주선·외계 온실·사막 기지) — html[data-map]으로 맵 색 토큰을 바꾸고 캐시를 비운다. 게임 화면을 나가면 null */
export function setMapLook(look) {
  const el = document.documentElement;
  const want = look && look !== 'ship' ? look : null;
  if ((el.dataset.map ?? null) === want) return;
  if (want) el.dataset.map = want; else delete el.dataset.map;
  cache = null;
}

/** 방 색조(tint, 레이아웃 데이터)에 알파를 붙인다 */
export function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
