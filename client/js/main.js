// 화면 전환 관리 + 서버 메시지 → 상태 반영.
import { S2C, C2S, PHASE, GAME_NAME } from '/shared/constants.js';
import { Net } from './net.js';
import { $, el, show } from './dom.js';
import { hydrateIcons, setIcon } from './icons.js';
import { initOrientation, toggleFullscreen, isFullscreen, onLayoutChange } from './orientation.js';
import { initStars, setStarsActive } from './render/stars.js';
import { endMapIntro, mapIntroActive } from './mapIntro.js';
import * as title from './screens/title.js';
import * as room from './screens/room.js';
import * as roleReveal from './screens/roleReveal.js';
import * as game from './screens/game.js';
import * as meeting from './screens/meeting.js';
import * as sideChat from './sideChat.js';
import * as practice from './practice.js';
import { sfx } from './sound.js';
import { setMusic } from './music.js';
import * as help from './help.js';
import { initAccount, accountToken, applyAccountResult } from './account.js';
import { initIntro, introDone } from './intro.js';
import { XMAS } from './render/xmas.js';
import { mountLogo } from './render/logo.js';
import { initLoading, showLoadingSoon, finishLoading, setLoadingStatus } from './loading.js';

document.title = GAME_NAME;

const SCREENS = { title, room, roleReveal, game };
const SCREEN_NODES = {
  title: $('screen-title'),
  room: $('screen-room'),
  roleReveal: $('screen-reveal'),
  game: $('screen-game'),
};
const TOKEN_KEY = 'mafia11.token'; // 기기 id (강퇴 재입장 막기용) — 재접속 토큰과 별개
const SESSION_KEY = 'mafia11.session'; // { token, roomCode } — 서버가 발급한 재접속 토큰

/** 클라 상태 (서버가 진실, 여기는 화면 표시용 사본) */
const state = {
  dev: false,
  you: null,
  room: null, // 마지막 roomState
  settings: null,
  chat: [],
  role: null, // 내 직업 (roleReveal)
  teammates: [],
  phase: null,
  phaseInfo: null, // 마지막 phaseChange
  gameOver: null, // 마지막 gameOver {winner, reason, reasonText, players}
  accountResult: null, // 이번 판 경험치·도전과제 (로그인했을 때만)
  missions: [], // 내 미션 목록 (missionAssigned / missionListUpdate). 진짜/가짜 구분 정보는 오지 않는다
  clockOffset: 0, // serverNow - Date.now()
  current: null, // 현재 화면 이름
  spectating: null, // 관전 중인 방 코드 (플레이어가 아님 — 게임 화면을 유령 시점으로 보기만)
};

const net = new Net();

/* ───── 공용 컨텍스트 ───── */

let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  show(t, false);
  void t.offsetWidth; // 애니메이션 재시작
  show(t, true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => show(t, false), 3000);
}

function sessionToken() {
  let tok = localStorage.getItem(TOKEN_KEY);
  if (!tok) {
    tok = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(TOKEN_KEY, tok);
  }
  return tok;
}

function loadSession() {
  try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); return s?.token ? s : null; } catch { return null; }
}
function saveSession(s) {
  try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch { /* 저장 불가 */ }
}

const ctx = {
  state,
  net,
  send: (t, payload) => net.send(t, payload) || (toast('서버와 연결되어 있지 않아요'), false),
  sendQuiet: (t, payload) => net.send(t, payload),
  toast,
  token: sessionToken,
  account: accountToken, // 로그인했으면 계정 토큰(통계 기록용), 아니면 undefined
  serverNow: () => Date.now() + state.clockOffset,
};

/* ───── 화면 전환 ───── */

function screenFor() {
  if (!state.room) return 'title';
  if (state.spectating) return 'game'; // 관전: 직업 공개 화면 없이 게임 화면(시작 전이면 기다림)
  switch (state.phase) {
    case PHASE.LOBBY: return 'room';
    case PHASE.ROLE_REVEAL: return 'roleReveal';
    default: return 'game';
  }
}

function route() {
  const next = screenFor();
  if (next !== state.current) {
    // 화면 전환 소리: 직업 공개 → 게임 = 에어록, 첫 화면 → 대기실 = 도킹 (재접속 복구는 조용히)
    if (!state.phaseInfo?.resumed) {
      if (state.current === 'roleReveal' && next === 'game') { if (!mapIntroActive()) sfx('enterGame'); }
      else if (state.current === 'title' && next === 'room') sfx('dock');
    }
    if (next === 'game') endMapIntro(); else endMapIntro({ instant: true }); // 맵 시작 연출: 게임으로 갈 때 페이드아웃
    SCREENS[state.current]?.leave?.(ctx);
    for (const [name, node] of Object.entries(SCREEN_NODES)) show(node, name === next);
    state.current = next;
    setStarsActive(next === 'title' || next === 'room', next);
    SCREENS[next].enter?.(ctx);
  }
  SCREENS[next].render?.(ctx);
  practice.sync(ctx);
  syncMusic();
}

/** 배경 음악: 플레이 중·토론·결과에만, 투표 중에는 멈춘다 */
function syncMusic() {
  const p = state.room ? state.phase : null;
  const track = state.settings?.map ?? 'ship'; // 맵마다 다른 곡 (우주선 = SPACE, 온실 = TIMES, 사막 = MINDS, 협곡 = FALAISE — 곡 이름)
  if (p === PHASE.PLAYING) setMusic({ active: true, mode: 'play', track });
  else if (p === PHASE.MEETING_DISCUSS || p === PHASE.MEETING_RESULT) setMusic({ active: true, mode: 'meeting', track });
  else if (!state.room && state.current === 'title' && XMAS && introFinished) setMusic({ active: true, mode: 'play', track: 'carol' }); // 크리스마스 첫 화면 캐럴
  else setMusic({ active: false });
}
let introFinished = false;
introDone.then(() => { introFinished = true; syncMusic(); });

/* ───── 서버 메시지 ───── */

let loadedVersion = null;
let staleVersion = false;
const RELOAD_MSG_KEY = 'mafia11.reloadMsg';

/**
 * 배포로 서버가 바뀌었는데 이 페이지가 옛 코드면, 방에 없을 때(첫 화면)만 조용히 새로고침한다.
 * 배포 = 서버 재시작이라 방이 사라져 모두 첫 화면으로 오는데, 그대로 두면 새 기능(예: 회의 직업 목록)이
 * 새로고침한 사람에게만 보인다. 게임·대기실 중엔 절대 새로고침하지 않는다(띠 알림만).
 */
function reloadIfStale(msg) {
  if (!staleVersion || state.room) return false;
  try { if (msg) sessionStorage.setItem(RELOAD_MSG_KEY, msg); } catch { /* 저장 못 해도 새로고침은 한다 */ }
  location.reload();
  return true;
}

net.on(S2C.WELCOME, (m) => {
  state.dev = !!m.dev;
  state.clockOffset = m.serverNow - Date.now();
  // 이 페이지를 연 뒤 서버가 새 버전으로 바뀌었으면: 방 안이면 알림 띠, 첫 화면이면 새로고침
  if (m.serverVersion) {
    if (!loadedVersion) loadedVersion = m.serverVersion;
    else if (m.serverVersion !== loadedVersion) { staleVersion = true; show($('version-bar'), true); }
  }
  // 재접속: 저장된 세션이 있으면 다른 무엇보다 먼저 resume (실패하면 backToTitle에서 새로고침)
  const sess = loadSession();
  if (sess) net.send(C2S.RESUME, { token: sess.token });
  else if (state.spectating && !staleVersion) net.send(C2S.SPECTATE, { code: state.spectating }); // 관전 중 끊겼다 다시 붙음
  else if (state.spectating) backToTitle('새 버전으로 업데이트되면서 관전이 끝났어요.');
  else reloadIfStale();
});

/** 방에 들어가면 서버가 재접속 토큰을 준다 */
net.on(S2C.SESSION, (m) => saveSession({ token: m.token, roomCode: m.roomCode }));

/** fullState로 어느 페이즈였든 화면을 다시 만든다 (기존 메시지 처리기를 순서대로 다시 탄다) */
net.on(S2C.RESUMED, (m) => {
  state.clockOffset = m.serverNow - Date.now();
  const sameRole = state.role && m.role?.role && state.role.id === m.role.role.id && state.room?.code === m.room.code;
  state.role = sameRole ? state.role : m.role?.role ?? null; // 같은 판이면 직업 배지 "!" 상태 유지
  state.teammates = m.role?.teammates ?? [];
  state.lover = m.lover ?? m.role?.lover ?? null;
  sideChat.restore(m);
  state.missions = m.missions ?? [];
  state.gameOver = m.gameOver ?? null;
  state.chat = [...(m.chat ?? [])];
  state.phaseInfo = { ...m.phase, serverNow: m.serverNow, resumed: true, data: m.gameOver ? { winner: m.gameOver.winner, reason: m.gameOver.reason } : {} };
  state.room = m.room;
  state.you = m.room.you;
  state.settings = m.settings;
  state.phase = m.room.phase;
  if (!m.meeting) meeting.close(true);
  route();
  room.onChat?.(ctx, { history: true });
  game.onMissions?.(ctx);
  if (m.meeting) meeting.restore(ctx, m.meeting);
  game.onResumed?.(ctx);
  if (m.snapshot) game.onSnapshot?.(ctx, m.snapshot);
  if (state.current === 'game') game.render?.(ctx);
  hideConnBanner();
});

function backToTitle(msg) {
  saveSession(null);
  state.spectating = null;
  state.room = null;
  state.phase = null;
  state.role = null;
  state.gameOver = null;
  state.missions = [];
  meeting.close(true);
  hideConnBanner(); // 돌아올 방이 없어졌으면 "다시 연결 중" 띠도 끝 — 연결 자체는 살아 있다
  if (reloadIfStale(msg ? '새 버전으로 업데이트되면서 방이 닫혔어요. 다시 모여 주세요.' : null)) return;
  route();
  if (msg) { title.showMessage(msg, 'RESUME'); toast(msg); }
}

// 새 버전으로 새로고침되기 전에 받았던 안내(예: "방이 사라졌어요")를 다시 보여 준다
try {
  const msg = sessionStorage.getItem(RELOAD_MSG_KEY);
  if (msg) { sessionStorage.removeItem(RELOAD_MSG_KEY); setTimeout(() => { title.showMessage(msg, 'RESUME'); toast(msg); }, 0); }
} catch { /* sessionStorage 없음 */ }

net.on(S2C.RESUME_FAILED, (m) => backToTitle(m.msg));

/** 관전 시작: 직업 없는 유령 시점으로 게임 화면을 만든다(재접속 fullState와 같은 순서) */
net.on(S2C.SPECTATE_START, (m) => {
  state.clockOffset = m.serverNow - Date.now();
  state.spectating = m.room.code;
  state.role = null;
  state.teammates = [];
  state.lover = null;
  sideChat.reset();
  state.missions = [];
  state.gameOver = m.gameOver ?? null;
  state.accountResult = null;
  state.chat = [];
  state.phaseInfo = { ...m.phase, serverNow: m.serverNow, resumed: true, data: m.gameOver ? { winner: m.gameOver.winner, reason: m.gameOver.reason } : {} };
  state.room = m.room;
  state.you = null;
  state.settings = m.settings;
  state.phase = m.room.phase;
  if (!m.meeting) meeting.close(true);
  route();
  game.onMissions?.(ctx);
  if (m.meeting) meeting.restore(ctx, m.meeting);
  game.onResumed?.(ctx);
  if (m.snapshot) game.onSnapshot?.(ctx, m.snapshot);
  if (state.current === 'game') game.render?.(ctx);
  hideConnBanner();
});
net.on(S2C.SPECTATE_END, (m) => backToTitle(m.msg));
net.on(S2C.KICKED, (m) => backToTitle(m.msg ?? '방장이 강퇴했어요.'));
net.on(S2C.ROOM_CLOSED, (m) => backToTitle(m.msg));
net.on(S2C.REPLACED, () => {
  // 같은 세션으로 다른 탭/기기에서 접속함 — 이 탭은 자동 재연결을 멈추고 안내
  net.stop();
  show($('replaced-overlay'), true);
});
$('btn-replaced-take').addEventListener('click', () => { show($('replaced-overlay'), false); net.connect(); });

net.on(S2C.ROOM_STATE, (m) => {
  if (state.spectating && !m.spectator) return; // 관전 중엔 관전용 상태만
  state.room = m;
  state.you = m.you;
  state.settings = m.settings;
  state.phase = m.phase;
  if (m.phase === PHASE.LOBBY) { state.role = null; state.teammates = []; state.gameOver = null; state.missions = []; state.lover = null; }
  route();
});

net.on(S2C.SETTINGS, (m) => {
  state.settings = m.settings;
  if (state.room) state.room.settings = m.settings;
  room.onSettings?.(ctx, m);
});

net.on(S2C.CHAT_MSG, (m) => {
  if (m.channel === 'ghost' || m.channel === 'belly') sideChat.onChat(ctx, m); // 유령 기록은 회의 안팎으로 이어진다
  if (m.meeting) { meeting.onChat(ctx, m); return; } // 회의 채팅은 대기실 기록과 분리
  if (m.channel) return; // 게임 중 유령·배 속 채팅
  if (m.history) state.chat = [...m.messages];
  else state.chat.push(...m.messages);
  if (state.chat.length > 100) state.chat.splice(0, state.chat.length - 100);
  room.onChat?.(ctx, m);
});

net.on(S2C.ROLE_REVEAL, (m) => {
  state.role = m.role;
  state.teammates = m.teammates;
  state.lover = m.lover ?? null; // 연인: 내 짝 { id, name, color } — 분홍으로 표시
  // 소리는 화면이 낸다: 카운트다운(launch·count) → 카드(reveal + 팀 화음), 체험 다시 보기는 playOverlay
  // 체험 모드: 게임 화면은 그대로, 위에서 직업 공개만 다시 (role = 직업 바꿈, reset = 봇 되살림)
  if (m.replay && state.current === 'game') {
    roleReveal.playOverlay(ctx, m.replay === 'reset' ? 'reset' : 'role');
    game.render?.(ctx);
    return;
  }
  sideChat.reset();
});

net.on(S2C.PHASE_CHANGE, (m) => {
  state.clockOffset = m.serverNow - Date.now();
  if (m.phase === PHASE.ROLE_REVEAL) { state.gameOver = null; state.accountResult = null; } // 체험 모드 "다시 체험": 대기실 없이 새 판
  state.phase = m.phase;
  state.phaseInfo = m;
  route();
});

net.on(S2C.SNAPSHOT, (m) => game.onSnapshot?.(ctx, m));

const DENY_TEXT = {
  blocked: '벽에 가로막혀 있어요',
  range: '너무 멀어요',
  cancelled: '실패했어요',
  noUses: '더 이상 쓸 수 없어요',
  vent: '벤트 안에서는 할 수 없어요',
  phase: '지금은 쓸 수 없어요',
  locked: '아직 쓸 수 없어요',
};
net.on(S2C.ABILITY_DENIED, (m) => {
  if (meeting.isOpen()) meeting.onAbilityDenied(ctx, m);
  const text = DENY_TEXT[m.reason];
  if (text) { toast(text); sfx('deny'); }
});
net.on(S2C.ABILITY_RESULT, (m) => { if (!game.onAbilityResult?.(ctx, m)) meeting.onAbilityResult(ctx, m); });

/* ───── 5단계: 신고 · 긴급 버튼 · 회의 · 벤트 ───── */
const REPORT_DENY = { range: '시체가 너무 멀어요', blocked: '벽에 가로막혀 있어요', vent: '벤트 안에서는 신고할 수 없어요' };
net.on(S2C.REPORT_DENIED, (m) => { const t = REPORT_DENY[m.reason]; if (t) { toast(t); sfx('deny'); } });
net.on(S2C.EMERGENCY_DENIED, (m) => {
  game.onEmergencyDenied?.();
  const t = m.reason === 'cooldown' ? `긴급 버튼은 ${Math.ceil((m.remainingMs ?? 0) / 1000)}초 뒤에 누를 수 있어요`
    : m.reason === 'range' ? '긴급 버튼에 더 가까이 가야 해요'
      : m.reason === 'vent' ? '벤트 안에서는 누를 수 없어요'
        : m.reason === 'sabotage' ? '사보타주를 먼저 고쳐야 해요'
          : m.reason === 'limit' ? '이번 판 긴급 회의를 다 썼어요' : null;
  if (t) { toast(t); sfx('deny'); }
});
net.on(S2C.VENT_DENIED, (m) => game.onVentDenied?.(ctx, m));
const SABOTAGE_DENY = { active: '이미 진행 중이에요', cooldown: '아직 쓸 수 없어요', phase: '지금은 쓸 수 없어요' };
net.on(S2C.SABOTAGE_DENIED, (m) => {
  const t = m.reason === 'cooldown' && m.remainingMs ? `${Math.ceil(m.remainingMs / 1000)}초 뒤에 쓸 수 있어요` : SABOTAGE_DENY[m.reason];
  if (t) { toast(t); sfx('deny'); }
});
net.on(S2C.MEETING_START, (m) => { state.clockOffset = m.serverNow - Date.now(); meeting.onStart(ctx, m); game.onMeetingStart?.(ctx, m); });
net.on(S2C.VOTE_STATUS, (m) => meeting.onVoteStatus(ctx, m));
net.on(S2C.MEETING_RESULT, (m) => meeting.onResult(ctx, m));
net.on(S2C.DISCUSS_SKIP, (m) => meeting.onDiscussSkip(ctx, m));
net.on(S2C.WHISTLE, (m) => meeting.onWhistle(ctx, m)); // 휘슬블로어: 휘슬이 걸린 나에게만 범인
net.on(S2C.SNIPE, (m) => meeting.onSnipe(ctx, m)); // 저격수: 모두에게 결과

/* 게임 중 누가 나가거나 다시 들어오면 위에 작은 글씨로(거슬리지 않게 — 3.5초 뒤 사라짐, 최대 3줄) */
const PRESENCE_TEXT = { left: '님의 연결이 끊겼어요', back: '님이 다시 들어왔어요', gone: '님이 나갔어요' };
net.on(S2C.PRESENCE, (m) => {
  const box = $('presence');
  const tail = PRESENCE_TEXT[m.kind];
  if (!box || !tail || typeof m.name !== 'string') return;
  const line = el('p', { class: `presence-line is-${m.kind}` }, m.name, tail);
  box.append(line);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => line.classList.add('is-out'), 3500);
  setTimeout(() => line.remove(), 3900);
});

net.on(S2C.YOU_DIED, (m) => game.onDied?.(ctx, m?.cause));

/* ───── 미션 (판정은 서버, 여기는 표시) ───── */
net.on(S2C.MISSION_ASSIGNED, (m) => { state.missions = m.list ?? []; game.onMissions?.(ctx); });
net.on(S2C.MISSION_LIST_UPDATE, (m) => { state.missions = m.list ?? []; game.onMissions?.(ctx); });
net.on(S2C.MISSION_PUZZLE, (m) => game.onMissionPuzzle?.(ctx, m));
net.on(S2C.MISSION_RESULT, (m) => game.onMissionResult?.(ctx, m));

net.on(S2C.GAME_OVER, (m) => {
  state.gameOver = m;
  if (state.spectating) { if (state.current === 'game') game.render?.(ctx); return; } // 관전: 승패 소리 없음
  const myTeam = m.players?.find((p) => p.id === state.you)?.role?.team;
  const won = m.winnerIds ? m.winnerIds.includes(state.you) : !!myTeam && myTeam === m.winner; // 중립 단독 승리는 winnerIds
  sfx(won ? 'win' : 'lose');
  if (state.current === 'game') game.render?.(ctx);
});

net.on(S2C.ACCOUNT_RESULT, (m) => {
  state.accountResult = m;
  applyAccountResult(m);
  if (state.current === 'game') game.onAccountResult?.(ctx);
});

net.on(S2C.LEFT_ROOM, () => {
  roleReveal.closeOverlay();
  saveSession(null);
  state.spectating = null;
  meeting.close(true);
  state.room = null;
  state.phase = null;
  state.role = null;
  state.chat = [];
  state.gameOver = null;
  state.missions = [];
  if (reloadIfStale()) return;
  route();
});

net.on(S2C.ERROR, (m) => {
  // 관전에 다시 붙지 못함(게임이 끝났거나 방이 사라짐) → 첫 화면
  if (state.spectating && ['SPECTATE_DENIED', 'ROOM_NOT_FOUND'].includes(m.code)) { backToTitle(m.msg); return; }
  if (state.current === 'title') title.showMessage(m.msg, m.code);
  else toast(m.msg);
});

/* ───── 연결 상태 ───── */

// 끊겨도 화면은 그대로 두고(게임 중이면 멈춘 채) 위에 바만 띄운다. 다시 연결되면 resume → fullState로 복구
const banner = $('conn-banner');
let wakingSince = 0;
function hideConnBanner() { show(banner, false); }
function connText(s) {
  if (s === 'lost') return '연결이 끊겼어요. 다시 연결하는 중';
  if (s === 'waking') {
    const sec = Math.round((Date.now() - wakingSince) / 1000);
    return sec < 75 ? `서버를 깨우는 중이에요 (최대 1분) · ${sec}초` : '서버에 연결할 수 없어요. 인터넷 연결을 확인하거나 연결 진단을 열어 보세요';
  }
  return '서버에 연결하는 중';
}
let wakeTick = 0;
let welcomed = false;
let lastStatus = 'connecting';
net.onStatus((s) => {
  lastStatus = s;
  title.setServerStatus(s, net.rtt);
  clearInterval(wakeTick);
  // 첫 연결 전에는 상단 띠 대신 로딩 화면(오프닝이 끝난 뒤)
  if (!welcomed && s !== 'open' && s !== 'stopped') {
    if (s === 'waking' && !wakingSince) wakingSince = Date.now();
    const renderLoading = () => {
      const sec = wakingSince ? Math.round((Date.now() - wakingSince) / 1000) : 0;
      if (s === 'waking') setLoadingStatus(sec < 75 ? '잠든 서버를 깨우는 중' : '서버에 연결할 수 없어요', sec < 75 ? `무료 서버는 처음 깨울 때 최대 1분 걸려요 · ${sec}초` : '인터넷 연결을 확인하거나 연결 진단을 열어 보세요');
      else setLoadingStatus('서버에 연결하는 중', '우주선에 도킹하고 있어요');
      show($('loading-retry'), s === 'waking' && sec > 10);
      show($('loading-diag'), s === 'waking' && sec > 20);
    };
    renderLoading();
    if (s === 'waking') wakeTick = setInterval(renderLoading, 1000);
    introDone.then(() => { if (!welcomed) showLoadingSoon(400); });
    return;
  }
  if (s === 'open' || s === 'stopped') {
    // 방에 있었다면 resumed가 올 때까지 바를 유지(WELCOME에서 resume을 보낸다)
    if (s === 'stopped' || !loadSession()) hideConnBanner();
    return;
  }
  if (s === 'waking' && !wakingSince) wakingSince = Date.now();
  const render = () => {
    $('conn-text').textContent = connText(s);
    show($('conn-diag'), s === 'waking' && Date.now() - wakingSince > 20000);
  };
  render();
  if (s === 'waking') wakeTick = setInterval(render, 1000);
  show($('conn-retry'), s !== 'connecting');
  show(banner, true);
  if (s === 'lost') game.onConnectionLost?.(ctx);
});
$('conn-retry').addEventListener('click', () => net.reconnect());
net.on(S2C.WELCOME, () => {
  if (!welcomed) { welcomed = true; wakingSince = 0; clearInterval(wakeTick); finishLoading(); }
  if (!loadSession()) hideConnBanner();
  title.setServerStatus('open', net.rtt);
});
// 서버 상태 줄의 왕복 지연 갱신
setInterval(() => { if (lastStatus === 'open' && state.current === 'title') title.setServerStatus('open', net.rtt); }, 5000);
$('btn-version-reload').addEventListener('click', () => location.reload());
$('btn-version-close').addEventListener('click', () => show($('version-bar'), false));

/* ───── 모바일 확대 막기: 두 번 탭은 CSS touch-action, iOS 핀치(제스처)·더블클릭 확대는 여기서 ───── */
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

/* ───── 버튼 클릭음 (자기 소리가 따로 있는 버튼은 data-quiet) ───── */
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.btn, .icon-btn, .tab, .seg button, .step, .color-swatch, .toggle input, .menu-tile, .link-btn, .crew-arrow, .room-item, .practice-btn, .practice-role, .mission-list-head, .side-chat-btn');
  if (!b || b.disabled || b.closest('[data-quiet]')) return;
  sfx('click');
}, true);

/* ───── 전체화면 버튼 (모든 화면 공용) ───── */

function syncFullscreenIcons() {
  for (const b of document.querySelectorAll('[data-action="fullscreen"]')) {
    setIcon(b, isFullscreen() ? 'exitFullscreen' : 'fullscreen');
    b.setAttribute('aria-label', isFullscreen() ? '전체화면 종료' : '전체화면');
  }
}
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="fullscreen"]')) toggleFullscreen();
});

/* ───── 시작 ───── */

hydrateIcons();
initOrientation();
onLayoutChange(syncFullscreenIcons);
initStars($('stars'));
for (const s of Object.values(SCREENS)) s.init?.(ctx);
meeting.init(ctx);
sideChat.init(ctx);
practice.init(ctx);
help.init(ctx);
initAccount({ toast });
for (const cv of document.querySelectorAll('canvas[data-logo]')) mountLogo(cv);
initLoading({ onRetry: () => net.connectNow() });
initIntro();
route();
net.connect();
