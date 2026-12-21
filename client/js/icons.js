// 인라인 SVG 아이콘 세트 — 선 두께 1.5px, 둥근 끝. 이모지 대신 사용.
// 문자열은 코드에 고정된 값이므로 innerHTML로 넣어도 안전하다.
const P = {
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"/>',
  fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  exitFullscreen: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  map: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  host: '<path d="M4 18h16M5 18l-1-9 5 4 3-6 3 6 5-4-1 9"/>',
  exit: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6v.6M12 17.2v.1"/>',
  kick: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 11-4.7M16 15l5 5M21 15l-5 5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12M12 6v12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  blade: '<path d="M19.5 4.5L9 15l-2-2L17.5 2.5z"/><path d="M6 12l6 6M8 16l-3.5 3.5M4.5 18l1.5 1.5"/>',
  report: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9.5a3.5 3.5 0 0 1 0 5M19 12h2"/>',
  dot: '<circle cx="12" cy="12" r="4"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  backspace: '<path d="M9 5h11v14H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>',
  alarm: '<path d="M6 17V11a6 6 0 0 1 12 0v6"/><path d="M4 17h16v3H4zM12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/>',
  vent: '<rect x="3.5" y="6" width="17" height="12" rx="1.5"/><path d="M7 9.5h10M7 12h10M7 14.5h10"/>',
  skip: '<path d="M5 6l7 6-7 6zM12 6l7 6-7 6z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  gun: '<path d="M3 7.5h16.5a1 1 0 0 1 1 1V11H3z"/><path d="M5.2 11l-1.7 8.2a.7.7 0 0 0 .7.8h3.5l1.5-6.4h1.2a2.6 2.6 0 0 0 2.6-2.6"/><path d="M11 11.6l-.4 1.5"/><path d="M18.5 7.5V6.2M5.2 8.9v.8M6.7 8.9v.8M8.2 8.9v.8"/>', // 권총(옆모습)
  gunGold: '<path d="M3 7.5h16.5a1 1 0 0 1 1 1V11H3z"/><path d="M5.2 11l-1.7 8.2a.7.7 0 0 0 .7.8h3.5l1.5-6.4h1.2a2.6 2.6 0 0 0 2.6-2.6"/><path d="M11 11.6l-.4 1.5"/><path d="M18.5 7.5V6.2M5.2 8.9v.8M6.7 8.9v.8M8.2 8.9v.8"/><path d="M21 1.8l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/>', // 금색 권총(반짝임) — 색은 버튼 is-gold
  biohazard: '<circle cx="12" cy="12.5" r="1.8"/><circle cx="12" cy="6.5" r="3.5"/><circle cx="7" cy="15.5" r="3.5"/><circle cx="17" cy="15.5" r="3.5"/>',
  /* 직업 아이콘 (직업 정의의 iconId) */
  roleMafia: '<path d="M3 16.5c3 2.2 15 2.2 18 0"/><path d="M6 16l1.5-8.2c.3-1.4 2-1.8 3-.8L12 8.5 13.5 7c1-1 2.7-.6 3 .8L18 16"/><path d="M6.6 13h10.8"/>',
  roleCitizen: '<circle cx="12" cy="11" r="7"/><path d="M8 10.5a4 3 0 0 1 8 0v1a4 2.5 0 0 1-8 0z"/><path d="M8 18.3l-1 2.7h10l-1-2.7"/>',
  roleGoose: '<path d="M8 21c0-4.5 1.5-6.5 3.5-8.5S14 9 14 7a3 3 0 0 0-6 0"/><path d="M14 6.2l4.5 1.3-4.5 1.2"/><circle cx="11" cy="6" r=".7"/><path d="M5 21h11"/>',
  roleMechanic: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  roleVigilante: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  roleGunner: '<path d="M3 8h16v4h-8l-1.5 1.5V17a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1.2L6.5 12H3z"/><path d="M19 9.5h2M12 12v2.5"/>',
  rolePlague: '<path d="M4 8.5h12"/><path d="M6 8.5V7a4 4 0 0 1 8 0v1.5"/><path d="M6 10.5c0 4 1.5 7 4.5 7 1.5 0 2.8-1.3 4-3l6 .5-5.5-3.5c-.5-.6-1-1-1-1.5"/><circle cx="9.5" cy="11.5" r="1.4"/>',
  rolePsycho: '<path d="M5 5c4-1.5 10-1.5 14 0v6a7 7 0 0 1-14 0z"/><path d="M8 9.5l2.2 1M16 9.5l-2.2 1"/><path d="M8.5 14c2 2.2 5 2.2 7 0"/>',
  // 7단계 직업 · 능력 · 사보타주
  roleAop: '<path d="M4 13a8 8 0 0 1 16 0v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M6.5 14.5c3.5 2.6 7.5 2.6 11 0"/><path d="M9 9.5v.1M15 9.5v.1"/>',
  roleWhistle: '<path d="M3 11h10.5a5 5 0 1 1-4.6 7H6a3 3 0 0 1-3-3z"/><circle cx="13.5" cy="15" r="1.6"/><path d="M15 7l2-3M18.5 9l3-1.5M11.5 6.5l-.5-3"/>',
  mouth: '<path d="M3.5 9c4-3 13-3 17 0-1.5 6-4.5 9-8.5 9s-7-3-8.5-9z"/><path d="M3.5 9c5 2.5 12 2.5 17 0"/><path d="M8 10.5l1 2 1-2M14 10.5l1 2 1-2"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.2 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  chat: '<path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  roleUndertaker: '<path d="M7 21V9a5 5 0 0 1 10 0v12z"/><path d="M12 10.5v6M9.5 13h5"/>',
  rolePolitician: '<path d="M6 21h12M8 21l1-8h6l1 8"/><path d="M7 13h10"/><rect x="10" y="3.5" width="4" height="6" rx="2"/><path d="M12 9.5V13"/>',
  roleMedium: '<circle cx="12" cy="11" r="6.5"/><path d="M7 20h10M8.5 17.5l-1 2.5M15.5 17.5l1 2.5"/><path d="M9.5 9.5a3 3 0 0 1 2.5-2"/>',
  bomb: '<circle cx="10.5" cy="14" r="6"/><path d="M14.6 9.6l1.9-1.9"/><path d="M16.5 7.7l1.3 1.3"/><path d="M17.2 6.8c.3-1.4 1.4-2.3 2.8-2.3"/><path d="M8 12.2a2.6 2.6 0 0 1 2-1.8"/>', // 둥근 폭탄 + 심지
  bombPass: '<circle cx="8" cy="14" r="4.5"/><path d="M11.2 10.8l1.4-1.4"/><path d="M14 14h7M18 11l3 3-3 3"/>', // 폭탄 넘기기
  roleBomber: '<circle cx="11" cy="14.5" r="5.5"/><path d="M14.9 10.6l2-2"/><path d="M16.9 8.6c.5-1.6 2-2.6 3.6-2.4"/><path d="M19 3.5v1.3M21.5 5.3l-1 .8M16.6 4.4l.8 1"/><path d="M8.6 12.6a2.4 2.4 0 0 1 1.8-1.6"/>',
  roleSpy: '<path d="M3 11h18M6 11l1.5-5.5h9L18 11"/><circle cx="8.5" cy="15.5" r="2.5"/><circle cx="15.5" cy="15.5" r="2.5"/><path d="M11 15.5h2"/>',
  roleDisciplinarian: '<path d="M4 9h12a4 4 0 0 1 0 8H9a5 5 0 0 1-5-5z"/><circle cx="10" cy="13" r="1.6"/><path d="M16 9V5.5h3"/>',
  roleSniper: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', // 조준경
  scope: '<circle cx="12" cy="12" r="6.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/><circle cx="12" cy="12" r="1"/>',
  bullet: '<path d="M9 21V10c0-3 1.3-5.5 3-7 1.7 1.5 3 4 3 7v11z"/><path d="M9 15h6"/>',
  roleDetective: '<path d="M4 9.5h16"/><path d="M6.5 9.5l1.3-4.5h8.4l1.3 4.5"/><circle cx="9" cy="15" r="2.8"/><circle cx="15" cy="15" r="2.8"/><path d="M11.8 15h.4"/>', // 중절모 + 안경
  roleStalker: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 21l3-3M20 21l-3-3"/>',
  eyeTrack: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M17 3.5h3.5V7"/>',
  arrowFar: '<path d="M4 20L18 6"/><path d="M11 6h7v7"/><path d="M4 15v5h5"/>', // 먼 곳 가리키기
  magnifier: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  ghostCount: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><path d="M10 10v.5M14 10v.5"/>',
  bladeGold: '<path d="M19.5 4.5L9 15l-2-2L17.5 2.5z"/><path d="M6 12l6 6M8 16l-3.5 3.5M4.5 18l1.5 1.5"/><path d="M14 5l2.5 2.5"/>',
  whistle: '<path d="M3 10h11a4.5 4.5 0 1 1-4.5 4.5"/><path d="M3 10v4.5h6.5"/><path d="M14 10V6.5M17 5l2-2M19 8.5h2.5"/>',
  sabotage: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  bolt: '<path d="M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z"/>',
  oxygen: '<circle cx="9" cy="14" r="5"/><circle cx="16.5" cy="7.5" r="3.5"/><path d="M7.5 14h3"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 15c-1.8-1.3-3-3.3-3-5.5a6.5 6.5 0 0 1 13 0c0 2.2-1.2 4.2-3 5.5z"/>',
  spore: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="7" r="1.6"/><circle cx="18.5" cy="6" r="1.4"/><circle cx="19" cy="16.5" r="1.8"/><circle cx="6" cy="18" r="1.3"/><path d="M9.6 10.2 6.3 8M14.4 10.3l3-3M14.6 13.6l3 1.8M9.7 14 7 16.8"/>',
  boulder: '<circle cx="11" cy="11" r="7"/><path d="M6 8c2 1 4 1 6-1M8 15c2-1 5-1 7 1"/><path d="M2 21h20M19 17l3-1M19 13l3 0"/>',
  quake: '<path d="M2 12h4l2-5 3 10 3-8 2 5 2-2h4"/><path d="M5 20l2-2M17 20l2-2"/>',
  storm: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h8"/>',
  tank: '<rect x="8" y="5" width="8" height="16" rx="3"/><path d="M10 5V3h4v2M11 10h2"/>',
  door: '<path d="M5 21V4h14v17M3 21h18"/><path d="M12 4v17"/><path d="M9.5 12.5v.1M14.5 12.5v.1"/>',
  stats: '<path d="M4 20h16"/><path d="M6.5 20v-6M11 20V8M15.5 20v-9M20 20V5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3"/><path d="M12 13v3.5M8.5 20h7l-.8-3.5H9.3z"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  chevronLeft: '<path d="M14.5 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9.5 6l6 6-6 6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="2.6"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>', // 관전
};

/** 등록된 아이콘 이름 (직업 계약 테스트가 직업 iconId를 확인한다) */
export const ICON_NAMES = Object.freeze(Object.keys(P));

/** 캔버스용(Path2D) 아이콘 경로 — 24×24 기준, stroke로 그린다 */
export const ICON_PATHS = {
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
};

// KILL 글자 — 글꼴과 무관하게 같은 모양이 나오도록 경로로 그린 굵은 기울임 글자 + 뒤 그림자 층 + 아래 칼자국.
// 색: 앞 글자 = currentColor, 그림자·칼자국 = CSS(.kw-back). small이면 아이콘 아래 작은 글자.
const KILL_D = 'M2 2h4.5v6.5L12 2h5.5l-7 8 7.5 10h-5.6L7 12.6l-.5.6V20H2zM19.5 2H24v18h-4.5zM26.5 2H31v14h7v4H26.5zM39.5 2H44v14h6v4H39.5z';
export function killWordSvg({ small = false } = {}) {
  return `<svg class="kill-word${small ? ' is-small' : ''}" viewBox="0 0 56 25" aria-hidden="true">`
    + `<g transform="translate(4.5 0) skewX(-11)"><path class="kw-back" transform="translate(1.6 1.6)" d="${KILL_D}"/><path class="kw-front" d="${KILL_D}"/></g>`
    + (small ? '' : '<path class="kw-back" d="M1 23.6L54 21.4l-.4 1.2L1.6 24.6z"/>')
    + '</svg>';
}

export function iconSvg(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ''}</svg>`;
}

/** data-icon="이름" 속성을 가진 요소 안에 아이콘을 채운다 (기존 텍스트 앞에) */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    if (el.dataset.iconDone) continue;
    el.insertAdjacentHTML('afterbegin', iconSvg(el.dataset.icon));
    el.dataset.iconDone = '1';
  }
}

export function setIcon(el, name) {
  el.querySelector('svg.icon')?.remove();
  el.insertAdjacentHTML('afterbegin', iconSvg(name));
}
