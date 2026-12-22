// 맵 시작 연출 — 직업 카드 다음, 게임 화면 위에 덮이는 짧은 장면(약 3.8초) + 맵 이름 로고.
// 서버 ROLE_REVEAL = 카운트다운 + 직업 카드 + MAP_INTRO_MS 이고, PLAYING이 오면 main.js가 endMapIntro() → 0.7초 페이드아웃으로 게임이 드러난다.
//   ship       : 워프 별줄기가 점으로 줄며 도착 → 우주선이 미끄러져 들어옴 → SPACE(철판 딸깍) → 음파 핑
//   greenhouse : 돔 뼈대가 그려지고 씨앗이 떨어져 싹이 자람 → 봉오리가 차례로 켜짐 → 유리 ALGAMOTO가 흙에서 솟음(음 하나씩 + 유리 팅) → 덩굴·선인장이 자람 → 외계 새
//   desert     : 해가 언덕 뒤에서 떠오르고 바람이 크게 한 번 → 큰 북 → MINDS가 모래에서 솟아 내려앉음(둔탁) → 노란 수정이 솟고 금빛이 지나감
//   temple     : 해가 피라미드 뒤에서 떠오르고 밀림이 양옆으로 갈라짐 → 돌 블록 MINDS가 하나씩 쿵 → 태양 원반·이끼·덩굴 → 돌이 굴러와 멈춤
//   canyon     : 행성이 떠오르고 절벽이 양쪽으로 벌어짐 → 케이블이 그어지고 곤돌라가 들어옴 → FAL·AISE가 양쪽에서 밀려와 쿵 → POWER에 불이 들어옴
// reduced-motion이면 움직임 없이 마지막 장면 한 장(소리는 그대로), 저사양이면 입자 수를 줄이고 해상도 1배.
import { $ } from './dom.js';
import { drawMapScene } from './render/mapScenes.js';
import { drawMapTitle, titleLetterDelay, TITLE_LETTER_DUR, titleLetterCount, mapTitleAspect } from './render/mapTitles.js';
import { colors } from './render/palette.js';
import { canvasDpr, getPref } from './prefs.js';
import { reducedMotion } from './audio.js';
import { sfx } from './sound.js';

const TITLE_AT = 1.45; // 로고 글자가 나오기 시작하는 초
const NAME = { ship: '우주선', greenhouse: '외계 온실', desert: '사막 기지', canyon: '협곡 기지', temple: '고대 사원' };
const SCORE = { ship: 'introShip', greenhouse: 'introGreenhouse', desert: 'introDesert', canyon: 'introCanyon', temple: 'introTemple' };
const kind = (id) => (NAME[id] ? id : 'ship');

let raf = 0, t0 = 0, mapId = 'ship', active = false, hideTimer = 0, safety = 0;

function draw(now) {
  const cv = $('map-intro');
  const still = reducedMotion();
  const sec = still ? 3.2 : (now - t0) / 1000;
  const dpr = getPref('lowSpec') ? 1 : canvasDpr();
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawMapScene(g, mapId, w, h, sec, { intro: sec, lite: getPref('lowSpec') });
  // 맵 이름 로고 — 화면 폭의 60% 안, 높이의 17% 안
  const capH = Math.min(h * 0.17, (w * 0.62) / mapTitleAspect(mapId) / 1.25);
  const cy = h * 0.4;
  const dur = TITLE_LETTER_DUR[mapId];
  const ms = (sec - TITLE_AT) * 1000;
  drawMapTitle(g, mapId, w / 2, cy, capH, { t: sec, reveal: still ? () => 9 : (i) => (ms - titleLetterDelay(mapId, i)) / dur });
  // 아래 한글 맵 이름(글자가 다 나온 뒤 천천히)
  const nameIn = still ? 1 : Math.max(0, Math.min(1, (ms - titleLetterDelay(mapId, titleLetterCount(mapId) - 1) - dur * 0.6) / 400));
  if (nameIn > 0) {
    const C = colors();
    g.globalAlpha = nameIn;
    g.font = `600 ${Math.round(Math.max(14, capH * 0.2))}px ${C.font}`;
    g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillStyle = C.void; g.fillText(NAME[mapId], w / 2 + 1, cy + capH * 0.95 + 1);
    g.fillStyle = C.text1; g.fillText(NAME[mapId], w / 2, cy + capH * 0.95);
    g.globalAlpha = 1;
  }
}
function tick(now) { draw(now); if (active && !reducedMotion()) raf = requestAnimationFrame(tick); }

/** 연출 시작(직업 카드가 끝나는 순간). 소리는 화면 시간표와 같은 초로 한 번에 예약 */
export function playMapIntro(id) {
  const node = $('map-intro');
  mapId = kind(id);
  active = true;
  clearTimeout(hideTimer); clearTimeout(safety);
  cancelAnimationFrame(raf);
  node.classList.remove('hidden', 'is-out');
  void node.offsetWidth;
  node.classList.add('is-on');
  t0 = performance.now();
  raf = requestAnimationFrame(tick);
  const letters = Array.from({ length: titleLetterCount(mapId) }, (_, i) => TITLE_AT + (titleLetterDelay(mapId, i) + TITLE_LETTER_DUR[mapId] * 0.62) / 1000);
  const name = TITLE_AT + (titleLetterDelay(mapId, titleLetterCount(mapId) - 1) + TITLE_LETTER_DUR[mapId] * 0.6) / 1000; // 한글 이름이 뜨는 초
  sfx(SCORE[mapId], { letters, name });
  // PLAYING이 오지 않는 경우(연결 문제 등)에도 화면을 가리고 남지 않게
  safety = setTimeout(() => endMapIntro(), 7000);
}

export const mapIntroActive = () => active;

/** 페이드아웃 후 숨김. instant면 바로(대기실로 돌아가는 등) */
export function endMapIntro({ instant = false } = {}) {
  const node = $('map-intro');
  if (!active && node.classList.contains('hidden')) return;
  active = false;
  clearTimeout(safety);
  const done = () => { cancelAnimationFrame(raf); raf = 0; node.classList.add('hidden'); node.classList.remove('is-on', 'is-out'); };
  if (instant || reducedMotion()) { done(); return; }
  // 페이드아웃 동안에도 장면은 계속 움직이게 한 번 더 돌린다
  cancelAnimationFrame(raf);
  const keep = (now) => { if (node.classList.contains('is-out')) { draw(now); raf = requestAnimationFrame(keep); } };
  node.classList.add('is-out');
  raf = requestAnimationFrame(keep);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(done, 760);
}
