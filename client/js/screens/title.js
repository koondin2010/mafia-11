// 타이틀: 좌측 로고/설명 + 메뉴 타일(게임 방법·직업 도감·설정·새 소식) + 서버 상태,
// 우측 내 승무원 미리보기(선호 색) + 닉네임(주사위) + 방 만들기 + 4칸 코드 입장 + 열린 방 목록.
import { C2S, LIMITS, COLORS, SETTINGS_SCHEMA } from '/shared/constants.js';
import { mountMapTitle } from '../render/mapTitles.js';
import { $, el, show } from '../dom.js';
import { hydrateIcons } from '../icons.js';
import { drawCharacterPose, colorHex } from '../render/character.js';
import { openHelp } from '../help.js';
import { getPref, setPref, canvasDpr } from '../prefs.js';
import { reducedMotion } from '../audio.js';
import { sfx } from '../sound.js';
import { setXmasTitle } from '../render/xmas.js';

const NAME_KEY = 'mafia11.name';
const len = (s) => [...s].length;
let boxes = [];
let inviteCode = '';

function setError(field, text) {
  $(`${field}-error`).textContent = text ?? '';
  if (field === 'name') $('name-input').classList.toggle('is-error', !!text);
  else boxes.forEach((b) => b.classList.toggle('is-error', !!text));
}

/** 서버 에러를 알맞은 필드 아래에 표시 */
let keepMessage = false;
export function showMessage(text, code) {
  if (code === 'RESUME') keepMessage = true; // 재접속 실패 안내는 화면 전환 뒤에도 남긴다
  const nameCodes = ['INVALID_NAME'];
  setError(nameCodes.includes(code) ? 'name' : 'code', text);
}

function readName() {
  const name = $('name-input').value.trim();
  if (len(name) < LIMITS.NAME_MIN || len(name) > LIMITS.NAME_MAX) {
    setError('name', `${LIMITS.NAME_MIN}~${LIMITS.NAME_MAX}자로 입력해 주세요.`);
    $('name-input').focus();
    return null;
  }
  setError('name', '');
  localStorage.setItem(NAME_KEY, name);
  return name;
}

const readCode = () => boxes.map((b) => b.value).join('');

function setupCodeBoxes(onComplete) {
  boxes = [...document.querySelectorAll('.code-box')];
  boxes.forEach((box, i) => {
    box.addEventListener('input', () => {
      const chars = box.value.toUpperCase().replace(/[^A-Z]/g, '');
      // 붙여넣기 등으로 여러 글자가 들어오면 뒤 칸으로 분배
      [...chars].slice(0, boxes.length - i).forEach((c, k) => { boxes[i + k].value = c; });
      if (!chars) box.value = '';
      const next = Math.min(i + Math.max(chars.length, 0), boxes.length - 1);
      if (chars) boxes[next].focus();
      setError('code', '');
      if (readCode().length === LIMITS.ROOM_CODE_LENGTH && chars) onComplete?.();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !box.value && i > 0) { boxes[i - 1].focus(); boxes[i - 1].value = ''; e.preventDefault(); }
      else if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
      else if (e.key === 'ArrowRight' && i < boxes.length - 1) boxes[i + 1].focus();
      else if (e.key === 'Enter') $('btn-join').click();
    });
    box.addEventListener('focus', () => box.select());
  });
}

export function init(ctx) {
  ctxRef = ctx;
  initCrew();
  initMenu();
  $('btn-rooms-refresh').addEventListener('click', refreshRooms);
  $('name-input').value = localStorage.getItem(NAME_KEY) ?? '';
  $('title-form').addEventListener('submit', (e) => e.preventDefault());

  $('btn-create').addEventListener('click', () => {
    const name = readName();
    if (name) ctx.send(C2S.CREATE_ROOM, { name, token: ctx.token(), account: ctx.account() });
  });

  // 체험 모드: [혼자 체험하기]를 누르면 맵 목록이 펼쳐지고, 맵을 고르면 대기실 없이 바로 시작(혼자 + 가만히 있는 봇)
  let practiceMap = 'ship';
  try { practiceMap = localStorage.getItem('mafia11.practiceMap') || 'ship'; } catch { /* 저장소 없음 */ }
  const list = $('practice-list');
  const mapOpts = SETTINGS_SCHEMA.map.options.filter((o) => o.value !== 'random');
  const logos = [];
  for (const o of mapOpts) {
    const cv = el('canvas', { class: 'practice-map-logo', 'aria-hidden': 'true' });
    const b = el('button', { type: 'button', class: 'practice-map', role: 'menuitem', 'data-map': o.value }, cv, el('span', { class: 'practice-map-name' }, o.label));
    b.addEventListener('click', () => startPractice(o.value));
    list.append(b);
    logos.push([cv, o.value]);
  }
  let logosMounted = false;
  const setListOpen = (open) => {
    show(list, open);
    $('btn-practice').setAttribute('aria-expanded', String(open));
    if (!open) return;
    for (const b of list.children) b.setAttribute('aria-current', String(b.dataset.map === practiceMap));
    if (!logosMounted) { logosMounted = true; for (const [cv, id] of logos) mountMapTitle(cv, { still: () => true }).setMap(id, { play: false }); }
    sfx('slideIn');
  };
  $('btn-practice').addEventListener('click', (e) => { e.stopPropagation(); setListOpen(list.classList.contains('hidden')); });
  document.addEventListener('pointerdown', (e) => { if (!list.classList.contains('hidden') && !list.contains(e.target) && e.target !== $('btn-practice')) setListOpen(false); });
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !list.classList.contains('hidden')) setListOpen(false); });
  function startPractice(mapId) {
    practiceMap = mapId;
    try { localStorage.setItem('mafia11.practiceMap', mapId); } catch { /* 무시 */ }
    setListOpen(false);
    const raw = $('name-input').value.trim();
    const name = len(raw) >= LIMITS.NAME_MIN && len(raw) <= LIMITS.NAME_MAX ? raw : '체험';
    setError('name', '');
    ctx.send(C2S.CREATE_PRACTICE, { name, token: ctx.token(), account: ctx.account(), map: mapId });
  }

  setupCodeBoxes();
  $('btn-join').addEventListener('click', () => {
    const name = readName();
    if (!name) return;
    const code = readCode();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) {
      setError('code', `영문 ${LIMITS.ROOM_CODE_LENGTH}자리를 입력해 주세요.`);
      boxes[Math.min(code.length, boxes.length - 1)].focus();
      return;
    }
    setError('code', '');
    ctx.send(C2S.JOIN_ROOM, { name, code, token: ctx.token(), account: ctx.account() });
  });
  // 초대 링크(?room=ABCD): 코드를 채워 두고 닉네임만 넣으면 바로 입장
  const invited = String(new URLSearchParams(location.search).get('room') ?? '').toUpperCase();
  if (new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(invited)) {
    inviteCode = invited;
    [...invited].forEach((c, i) => { boxes[i].value = c; });
    const note = $('invite-note');
    note.textContent = `초대받은 방 ${invited} · 닉네임을 넣고 입장하세요`;
    show(note, true);
    $('btn-join').classList.replace('btn-secondary', 'btn-primary');
    $('btn-create').classList.replace('btn-primary', 'btn-secondary'); // 초대받았으면 입장이 주 동작
  }
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') (inviteCode ? $('btn-join') : $('btn-create')).click(); });
  $('name-input').addEventListener('input', () => setError('name', ''));
}

/* ───── 열린 방 목록: 코드를 치지 않고 골라서 입장 ───── */

let ctxRef = null;
let pollTimer = 0;
const POLL_MS = 3000;

async function refreshRooms() {
  const list = $('room-list');
  let rooms = [];
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    rooms = (await res.json()).rooms ?? [];
  } catch {
    list.replaceChildren(el('li', { class: 'room-empty' }, '목록을 불러오지 못했어요'));
    return;
  }
  if (!rooms.length) {
    list.replaceChildren(el('li', { class: 'room-empty' }, '열린 방 없음'));
    return;
  }
  list.replaceChildren(...rooms.map((r) => el('li', {},
    el('button', {
      type: 'button', class: `room-item${r.spectatable ? ' is-watch' : ''}`, disabled: !r.joinable && !r.spectatable,
      'aria-label': r.spectatable ? `${r.code} 관전하기` : undefined,
      onclick: () => (r.joinable ? joinListed(r.code) : spectateListed(r.code)),
    },
    el('span', { class: 'room-item-code num' }, r.code),
    el('span', { class: 'room-item-host' }, `${r.host}의 방`),
    el('span', { class: 'room-item-count num' }, el('span', { class: 'room-pips', 'aria-hidden': 'true' }, ...Array.from({ length: Math.min(r.max, 15) }, (_, i) => el('i', { class: i < r.players ? 'is-on' : '' }))), `${r.players}/${r.max}`),
    r.spectatable
      ? el('span', { class: 'room-item-state is-watch', 'data-icon': 'eye' }, '관전')
      : el('span', { class: 'room-item-state' }, r.playing ? '게임 중' : r.locked ? '잠김' : r.joinable ? '입장' : '가득 참')))));
  hydrateIcons(list);
}

/** 게임 중인 방 구경하기 — 닉네임 없이 바로(관전자는 다른 사람에게 보이지 않는다) */
function spectateListed(code) {
  ctxRef.send(C2S.SPECTATE, { code });
}

function joinListed(code) {
  const name = readName();
  if (!name) return;
  ctxRef.send(C2S.JOIN_ROOM, { name, code, token: ctxRef.token(), account: ctxRef.account() });
}

export function enter() {
  startCrew();
  setXmasTitle(true);
  if (!keepMessage) { setError('name', ''); setError('code', ''); }
  keepMessage = false;
  if (inviteCode) setTimeout(() => $('name-input').focus(), 50);
  refreshRooms();
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (!document.hidden) refreshRooms(); }, POLL_MS);
}

export function leave() {
  clearInterval(pollTimer);
  setXmasTitle(false);
  stopCrew();
}

/* ───── 내 승무원 미리보기: 선호 색(localStorage) — 대기실에서 비어 있으면 자동으로 고른다 ───── */

export const COLOR_KEY = 'mafia11.color';
export function preferredColor() {
  try { const c = localStorage.getItem(COLOR_KEY); return COLORS.some((x) => x.id === c) ? c : null; } catch { return null; }
}
let crewColor = 'crimson', crewRaf = 0, crewT0 = 0, crewHop = 0;

function drawCrew(t) {
  const cv = $('crew-canvas');
  const dpr = canvasDpr();
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const r = Math.min(w, h) * 0.26;
  const hop = crewHop ? Math.max(0, 1 - (t - crewHop) / 0.35) : 0;
  const bob = Math.sin(t * 2.2) * r * 0.05 - Math.sin(hop * Math.PI) * r * 0.25;
  // 발판(납작한 타원 + 테두리) — 그림자 대신 바닥 표시
  g.fillStyle = getComputedStyle(cv).getPropertyValue('--bg-2'); g.beginPath(); g.ellipse(w / 2, h * 0.8, r * 1.3, r * 0.28, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = getComputedStyle(cv).getPropertyValue('--line-strong'); g.lineWidth = 1; g.stroke();
  drawCharacterPose(g, w / 2, h * 0.55 + bob, r, colorHex(crewColor), 1, false, 0, 'alive', t);
}
function crewLoop(now) { drawCrew((now - crewT0) / 1000); crewRaf = requestAnimationFrame(crewLoop); }
function startCrew() {
  cancelAnimationFrame(crewRaf);
  crewT0 = performance.now();
  if (reducedMotion() || getPref('lowSpec')) requestAnimationFrame(() => drawCrew(0));
  else crewRaf = requestAnimationFrame(crewLoop);
}
function stopCrew() { cancelAnimationFrame(crewRaf); crewRaf = 0; }

function setCrewColor(id) {
  crewColor = id;
  $('crew-color-name').textContent = COLORS.find((c) => c.id === id)?.name ?? '';
  try { localStorage.setItem(COLOR_KEY, id); } catch { /* 무시 */ }
  crewHop = (performance.now() - crewT0) / 1000;
  if (!crewRaf) drawCrew(0);
}

/** 무작위 닉네임: 형용사 + 명사 (2~8자) */
const NICK_A = ['수상한', '졸린', '용감한', '조용한', '배고픈', '느긋한', '재빠른', '엉뚱한', '깐깐한', '겁많은', '씩씩한', '심심한'];
const NICK_B = ['선장', '정비사', '항해사', '요리사', '통신병', '감자', '펭귄', '고양이', '우주인', '탐사대', '로봇', '부엉이'];
function randomNick() {
  for (let i = 0; i < 20; i++) {
    const n = NICK_A[Math.floor(Math.random() * NICK_A.length)] + NICK_B[Math.floor(Math.random() * NICK_B.length)];
    if (len(n) <= LIMITS.NAME_MAX) return n;
  }
  return '승무원';
}

function initCrew() {
  setCrewColor(preferredColor() ?? COLORS[Math.floor(Math.random() * COLORS.length)].id);
  crewHop = 0;
  const step = (d) => { const i = COLORS.findIndex((c) => c.id === crewColor); setCrewColor(COLORS[(i + d + COLORS.length) % COLORS.length].id); };
  $('crew-prev').addEventListener('click', () => step(-1));
  $('crew-next').addEventListener('click', () => step(1));
  $('crew-canvas').addEventListener('click', () => step(1));
  $('btn-dice').addEventListener('click', () => {
    $('name-input').value = randomNick();
    setError('name', '');
    $('btn-dice').classList.remove('is-roll'); void $('btn-dice').offsetWidth; $('btn-dice').classList.add('is-roll');
  });
}

/* ───── 메뉴 타일: 직업 도감 · 설정 · 새 소식 ───── */

// 패치 내역(버전별, 단답 나열). 맨 위가 최신 — 처음엔 최신만 펼쳐 둔다.
const NEWS = [
  { ver: '11', items: ['게임 중인 방 관전 기능 추가.', '총잡이·폭탄마 쿨타임 1.5배로 수정.', '기본 미션 수 3개로 수정.', '스파이 추가 미션 1개로 수정.', '아옵이 마지막 사람을 삼키면 바로 승리하도록 수정.'] },
  { ver: '10.30', items: ['겨울 장식 추가.'] },
  { ver: '10.29', items: ['겨울 장식 기간 수정.'] },
  { ver: '10.28', items: ['맵 장식 위치 수정.'] },
  { ver: '10.27', items: ['폭탄마 폭탄이 단 순간부터 15초 뒤 터지도록 수정.', '폭탄을 넘기면 남은 시간을 그대로 이어받도록 수정.'] },
  { ver: '10.26', items: ['능력 화살표 크기를 줄이고 캐릭터에 더 가깝게 수정.', '스토커 화살표를 진한 핑크로 수정.', '저격수 저격을 회의마다 한 발로 수정(두 발을 나눠 쓰기).', '저격수 킬 쿨타임 2배로 수정.'] },
  { ver: '10.25', items: ['능력 화살표 테두리 삭제.', '보안관 사격을 총으로 수정(권총 아이콘·총소리·탄도선, 시체 자리로 이동 안 함).', '스토커·탐정·장의사·영매사 스킬 연출·소리 추가.', '휘슬을 걸 때 파란 원이 퍼지는 연출 추가.', '체험 모드에서 직업을 바꿔도 휘슬 표시가 남던 문제 수정.'] },
  { ver: '10.24', items: ['능력 화살표가 폰에서 엉뚱한 곳에 작게 뜨던 문제 수정(내 캐릭터 바로 옆에 크게).', '화살표 색을 직업마다 다르게 수정(장의사 주황·영매사 하늘·스토커 보라).', '휘슬을 걸면 그 사람 발밑에 파란 표시(휘슬블로어에게만)·삐익 소리 추가, 글자 삭제.'] },
  { ver: '10.23', items: ['신규 직업 저격수(마피아팀) 추가.', '신규 직업 탐정·스토커(시민팀) 추가.', '자경단을 보안관으로 수정(쿨타임마다 사격, 시민을 쏘면 함께 죽음).', '장의사 추적 스킬 추가(가장 먼 시체 화살표).', '휘슬블로어를 휘슬을 건 사람에게 범인이 뜨도록 수정.', '정치인 투표 2표로 수정.', '폭탄마 쿨타임 2배·카운트다운 5초·넘기면 최소 5초로 수정.', '영매사 교령에 유령 화살표 3초 추가.', '중립이 추방되면 직업 이름 공개.', '회의·투표 중 지도 보기 추가.', '게임 중 입장·퇴장 알림 추가.', '온실 포자 폭발 느려짐 삭제.'] },
  { ver: '10.22', items: ['긴급 회의 횟수 추가(기본 한 사람 3번, 설정에서 0 = 무제한).', '기본 긴급 회의 쿨타임 40초로 수정.', '기본 사보타주 쿨타임 50초로 수정.', '아옵이 추방되면 "아옵이었습니다"로 나오도록 수정.'] },
  { ver: '10.21', items: ['직업 설정 간단하게 수정: 마피아 수·사이코패스·아옵·연인만 정하면 팀 직업은 같은 확률로 무작위.', '직업 세부 설정 추가(켜면 직업마다 인원을 따로 정함).', '방장 넘기기 추가(대기실 승무원 카드의 왕관 버튼).', '영매사 교령 쿨타임 10초로 수정.', '업데이트 뒤 첫 화면이면 자동으로 새 버전으로 바뀌도록 수정(회의 직업 목록 등이 안 보이던 문제).', '폰 대기실에서 설정 판이 화면 밖으로 밀리던 문제 수정.'] },
  { ver: '10.20', items: ['폭탄을 받으면 글자 대신 폭탄 그림이 스르륵 떠오르도록 수정.', '게임 중인 방이 있으면 업데이트를 미루도록 수정.'] },
  { ver: '10.19', items: ['신규 직업 폭탄마(마피아팀) 추가.', '회의 중 직업 목록 버튼 추가.', '영매사 교령 쿨타임 15초로 수정.', '아옵 삼키기 사거리 1타일 늘림.', '역병의사가 마피아 중 혼자 남으면 킬을 기본 쿨타임으로 계속 쓰도록 수정.', '마인즈(사원)에 방 4곳 추가(두루마리 서고·성수 연못·통신 천막·신탁의 방).', '파워팔레즈 남쪽 아랫길을 굽은 둑길로 수정.'] },
  { ver: '10.18', items: ['파워팔레즈 메사 관제소로 걸어서 가는 남쪽 아랫길 추가(지진으로 케이블카가 멈춰도 갈 수 있음).'] },
  { ver: '10.17', items: ['새 맵 마인즈(고대 사원) 추가.', '사원 사보타주 돌 굴리기 추가(회랑을 따라 굴러오는 돌, 치이면 가루가 되어 신고 불가).', '사원 사보타주 횃불 소등 추가.', '사원 미니게임 6종 추가.', '사원 배경 음악·시작 연출·소리 추가.', '사막 맵 이름 로고를 SOULS로 변경.', '온실·사막·협곡 맵 사보타주가 안 걸리던 문제 수정.'] },
  { ver: '10.16', items: ['기계공 벤트를 Q 스킬로 추가(나온 뒤 15초 쿨타임).', '기계공 벤트 안 10초 제한 추가(노란 바, 다 되면 자동으로 나옴).', '설정에 미션 승리 조건(50~100%) 추가.', '기본 사보타주 쿨타임 60초로 수정.', '설정에 첫 사보타주 대기 추가.', '온실 양액 섞기 쉽게 수정(목표 구간 표시).'] },
  { ver: '10.15', items: ['온실 맵 이름 로고를 ALGAMOTO(유리·수정·식물)로 변경.', '사막 맵 이름 로고를 MINDS로 되돌리고 노란 수정으로 다듬음.', '사막 배경의 선인장을 노란 수정으로 변경.'] },
  { ver: '10.14', items: ['새 맵 파워팔레즈(협곡 기지) 추가.', '협곡을 건너는 케이블카와 북쪽 터널 추가.', '협곡 미니게임 6종 추가.', '협곡 사보타주 추가(일식 정전·협곡 지진).', '협곡 배경 음악·시작 연출·소리 추가.'] },
  { ver: '10.13', items: ['긴급 회의 버튼을 누르면 버튼 판이 뜨고, 판의 버튼을 눌러야 열리게 변경.', '쿨타임·사보타주 중엔 버튼 판에 유리 덮개.', '휘슬블로어가 신고한 사람에게 범인을 알려 주게 변경.', '기본 미션 2개, 그중 절반은 연계 미션으로 고정.', '온실 양액 섞기 난이도 소폭 완화.', '사막 맵 이름 로고를 ALGAMOTO로 변경.', '사막 기지 건물 확장(보급 창고·광물 분석실 추가), 바깥 축소.', '사막 하부 산소 장비실·아래쪽 해치 추가.', '혼자 체험하기에서 맵 목록이 펼쳐지게 변경.', '대기실 맵 설정에 무작위 추가.', '미션 목록의 바깥 안내 줄 삭제.'] },
  { ver: '10.12', items: ['산소통 끼우기를 단계별 안내(돌리기·끼우기·밸브)로 변경.', '사막 나가는 법 안내 추가(시작 알림·미션 목록·지도 출구 표시).', '에어록 지점에 출구·입구 글자 추가.', '지도 제목이 맵 이름으로 나오게 수정.'] },
  { ver: '10.11', items: ['맵별 배경 음악 추가(지금 음악은 우주선).', '맵 시작 효과음 강화.', '사막 산소 장비실·에어록 추가.', '사막 밖으로 나갈 때 산소통 끼우기 미니게임 추가.', '사막 바깥 산소통 100초, 다 쓰면 질식.', '사막 정문·차고문 통로 삭제.'] },
  { ver: '10.10', items: ['온실 맵 이름 로고를 TIMES로 변경.'] },
  { ver: '10.9', items: ['맵 이름 로고 추가(SPACE·SOUL·MINDS).', '맵별 게임 시작 연출과 사운드 추가.', '대기실 배경이 고른 맵에 따라 바뀜.', '온실 방을 둥근 돔으로, 길을 굽은 흙길로 변경.', '사막 기지 실내를 각진 흙벽돌 방으로 변경.', '맵별 움직이는 요소 추가(분수·팬·연기·모래 회오리 등).', '직업 공개 뒤 시작까지 약 3초 늘어남.'] },
  { ver: '10.8', items: ['새 맵 외계 온실 추가.', '새 맵 사막 기지 추가(바깥은 산소통 시간 제한).', '맵별 미션 미니게임 12종 추가.', '맵별 사보타주 추가(조명 차단·포자 폭발·기지 정전·모래폭풍).', '대기실 설정에서 맵 선택 추가.', '혼자 체험하기에서 맵 선택 추가.'] },
  { ver: '10.7', items: ['사보타주 중 긴급 회의 버튼 잠금(유리 덮개).', '산소 사보타주 중 2초마다 경보음 추가.', '기본 이동 속도 감소.', '기본 시야 소폭 감소.', '패치 내역 창 크기 조정.'] },
  { ver: '10.6', items: ['게임 화면 확대, 시야 칸 수 축소.', '1회용 능력 사용 후 쿨타임 없이 비활성화.', '체험 모드 결과 화면에 로비로 가기 버튼 추가.', '군기에 호루라기 사운드 추가(군기반장에게만).', '총잡이 총소리 변경.', '새 소식에 버전별 패치 내역 추가.'] },
  { ver: '10.5', items: ['아이디·비밀번호 로그인 추가.', '비밀번호 바꾸기 추가.', '전적 저장을 외부 DB로 변경(재배포해도 유지).'] },
  { ver: '10.4', items: ['모바일 두 번 탭·핀치 확대 차단.', '모바일에서 소리가 늦게 나던 문제 수정.', '오프닝에 시작 화면과 사운드 추가.', '회의 카드 깜빡임 수정.'] },
  { ver: '10.3', items: ['배선 미션을 끊어진 전선 잇기로 변경.', '추방 연출 개선.', '게임 시작 전환에 사운드 추가.', '메뉴·대기실 버튼에 클릭음 추가.'] },
  { ver: '10.2', items: ['혼자 체험하기 추가.', '방마다 배경 잡음 추가.', '내 발소리 추가.', '재접속 오류 수정.', '불필요한 설명 문구 삭제.'] },
  { ver: '10.1', items: ['로고 변경.', '맵을 3/4 시점으로 변경.'] },
  { ver: '10', items: ['오프닝·로딩 화면 추가.', '첫 화면 메뉴·대기실 디자인 변경.', '맵에 생활 소품 추가.'] },
  { ver: '9', items: ['결과 화면에 이긴 사람 무대 추가.', '로그인·통계·레벨·도전과제·칭호 추가.'] },
  { ver: '8', items: ['미니게임 4종 추가.', '정전 사보타주 추가.', '유령 채팅 추가.', '아옵·연인·휘슬블로어 추가.'] },
  { ver: '7', items: ['사보타주(전력·산소·문) 추가.', '장의사·정치인·영매사·스파이·군기반장 추가.', '투표 확인 말풍선 추가.'] },
];

/** heightOf: 이 내용을 넣었을 때의 창 높이로 고정(새 소식 = 설정 창 크기, 안쪽만 스크롤). offsetHeight라 강제 회전과 무관 */
function openSheet(title, body, { heightOf = null } = {}) {
  const panel = $('title-sheet').querySelector('.title-sheet');
  panel.style.height = '';
  panel.classList.toggle('is-fixed', !!heightOf);
  $('title-sheet-head').textContent = title;
  show($('title-sheet'), true);
  if (heightOf) {
    $('title-sheet-body').replaceChildren(heightOf());
    panel.style.height = `${panel.offsetHeight}px`;
  }
  $('title-sheet-body').replaceChildren(body);
  sfx('slideIn');
}
function closeSheet() { if (!$('title-sheet').classList.contains('hidden')) sfx('slideOut'); show($('title-sheet'), false); }

function settingsBody() {
  const slider = (label, key) => {
    const v = el('span', { class: 'num sheet-v' });
    const input = el('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': label });
    input.value = String(Math.round((getPref(key) ?? 1) * 100)); v.textContent = `${input.value}%`;
    input.addEventListener('input', () => { setPref(key, Number(input.value) / 100); v.textContent = `${input.value}%`; });
    input.addEventListener('change', () => sfx('click'));
    return el('label', { class: 'volume-row' }, el('span', {}, label), input, v);
  };
  const toggle = (label, key, note, invert = false) => {
    const input = el('input', { type: 'checkbox' });
    input.checked = invert ? getPref(key) === false : getPref(key) !== false && !!getPref(key);
    input.addEventListener('change', () => setPref(key, invert ? !input.checked : input.checked));
    return el('label', { class: 'toggle' }, input, el('span', {}, label), note ? el('small', {}, note) : null);
  };
  const replay = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { try { sessionStorage.removeItem('mafia11.intro'); } catch { /* 무시 */ } location.reload(); } }, '오프닝 다시 보기');
  return el('div', { class: 'sheet-settings' },
    el('div', { class: 'volume-rows' }, slider('전체 볼륨', 'volMaster'), slider('효과음', 'volSfx'), slider('배경 음악', 'volMusic')),
    toggle('소리 끄기', 'muted'),
    toggle('배경 음악', 'music'),
    toggle('저사양 모드', 'lowSpec', '화질 낮춤'),
    el('div', { class: 'sheet-foot' }, replay));
}

function newsBody() {
  return el('ol', { class: 'news-list' }, ...NEWS.map((n, i) => {
    const open = i === 0;
    const list = el('ul', { class: 'news-notes' }, ...n.items.map((t) => el('li', {}, t)));
    const fold = el('div', { class: `news-fold${open ? ' is-open' : ''}` }, el('div', { class: 'news-fold-in' }, list));
    const head = el('button', { type: 'button', class: 'news-head', 'aria-expanded': String(open) },
      el('span', { class: 'news-tag num' }, `v${n.ver}`),
      el('b', {}, `${n.items.length}개 변경`),
      el('span', { class: 'news-caret', 'aria-hidden': 'true' }));
    head.addEventListener('click', () => {
      const on = !fold.classList.contains('is-open');
      fold.classList.toggle('is-open', on);
      head.setAttribute('aria-expanded', String(on));
    });
    return el('li', { class: `news-item${open ? ' is-new' : ''}` }, head, fold);
  }));
}

function initMenu() {
  $('btn-roles').addEventListener('click', () => openHelp(3));
  $('btn-title-settings').addEventListener('click', () => openSheet('설정', settingsBody()));
  $('btn-news').addEventListener('click', () => openSheet('새 소식', newsBody(), { heightOf: settingsBody }));
  $('btn-title-sheet-close').addEventListener('click', closeSheet);
  $('title-sheet').addEventListener('click', (e) => { if (e.target.id === 'title-sheet') closeSheet(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('title-sheet').classList.contains('hidden')) closeSheet(); });
}

/** 서버 상태 줄: 'connecting' | 'waking' | 'open' | 'lost' + 왕복 지연(ms) */
export function setServerStatus(status, rtt) {
  const dot = $('title-status-dot'), text = $('title-status');
  if (!dot) return;
  dot.dataset.state = status;
  text.textContent = status === 'open' ? `서버 연결됨${rtt ? ` · ${Math.round(rtt)}ms` : ''}` : status === 'waking' ? '서버를 깨우는 중' : status === 'lost' ? '연결이 끊겼어요 · 다시 연결하는 중' : '서버에 연결하는 중';
}
