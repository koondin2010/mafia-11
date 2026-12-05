// 화면 전환 관리 + 서버 메시지 → 상태 반영.
import { S2C, PHASE, GAME_NAME } from '/shared/constants.js';
import { Net } from './net.js';
import { $, show } from './dom.js';
import { hydrateIcons, setIcon } from './icons.js';
import { initOrientation, toggleFullscreen, isFullscreen, onLayoutChange } from './orientation.js';
import { initStars, setStarsActive } from './render/stars.js';
import * as title from './screens/title.js';
import * as room from './screens/room.js';
import * as roleReveal from './screens/roleReveal.js';
import * as game from './screens/game.js';
import * as meeting from './screens/meeting.js';
import { sfx } from './sound.js';
import { setMusic } from './music.js';

document.title = GAME_NAME;

const SCREENS = { title, room, roleReveal, game };
const SCREEN_NODES = {
  title: $('screen-title'),
  room: $('screen-room'),
  roleReveal: $('screen-reveal'),
  game: $('screen-game'),
};
const TOKEN_KEY = 'mafia11.token';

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
  missions: [], // 내 미션 목록 (missionAssigned / missionListUpdate). 진짜/가짜 구분 정보는 오지 않는다
  clockOffset: 0, // serverNow - Date.now()
  current: null, // 현재 화면 이름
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

const ctx = {
  state,
  net,
  send: (t, payload) => net.send(t, payload) || (toast('서버와 연결되어 있지 않아요'), false),
  sendQuiet: (t, payload) => net.send(t, payload),
  toast,
  token: sessionToken,
  serverNow: () => Date.now() + state.clockOffset,
};

/* ───── 화면 전환 ───── */

function screenFor() {
  if (!state.room) return 'title';
  switch (state.phase) {
    case PHASE.LOBBY: return 'room';
    case PHASE.ROLE_REVEAL: return 'roleReveal';
    default: return 'game';
  }
}

function route() {
  const next = screenFor();
  if (next !== state.current) {
    SCREENS[state.current]?.leave?.(ctx);
    for (const [name, node] of Object.entries(SCREEN_NODES)) show(node, name === next);
    state.current = next;
    setStarsActive(next === 'title' || next === 'room');
    SCREENS[next].enter?.(ctx);
  }
  SCREENS[next].render?.(ctx);
  syncMusic();
}

/** 배경 음악: 플레이 중·토론·결과에만, 투표 중에는 멈춘다 */
function syncMusic() {
  const p = state.room ? state.phase : null;
  if (p === PHASE.PLAYING) setMusic({ active: true, mode: 'play' });
  else if (p === PHASE.MEETING_DISCUSS || p === PHASE.MEETING_RESULT) setMusic({ active: true, mode: 'meeting' });
  else setMusic({ active: false });
}

/* ───── 서버 메시지 ───── */

net.on(S2C.WELCOME, (m) => {
  state.dev = !!m.dev;
  state.clockOffset = m.serverNow - Date.now();
});

net.on(S2C.ROOM_STATE, (m) => {
  state.room = m;
  state.you = m.you;
  state.settings = m.settings;
  state.phase = m.phase;
  if (m.phase === PHASE.LOBBY) { state.role = null; state.teammates = []; state.gameOver = null; state.missions = []; }
  route();
});

net.on(S2C.SETTINGS, (m) => {
  state.settings = m.settings;
  if (state.room) state.room.settings = m.settings;
  room.onSettings?.(ctx, m);
});

net.on(S2C.CHAT_MSG, (m) => {
  if (m.meeting) { meeting.onChat(ctx, m); return; } // 회의 채팅은 대기실 기록과 분리
  if (m.history) state.chat = [...m.messages];
  else state.chat.push(...m.messages);
  if (state.chat.length > 100) state.chat.splice(0, state.chat.length - 100);
  room.onChat?.(ctx, m);
});

net.on(S2C.ROLE_REVEAL, (m) => {
  state.role = m.role;
  state.teammates = m.teammates;
  sfx('reveal');
});

net.on(S2C.PHASE_CHANGE, (m) => {
  state.clockOffset = m.serverNow - Date.now();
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
};
net.on(S2C.ABILITY_DENIED, (m) => {
  if (meeting.isOpen()) meeting.onAbilityDenied(ctx, m);
  const text = DENY_TEXT[m.reason];
  if (text) { toast(text); sfx('deny'); }
});
net.on(S2C.ABILITY_RESULT, (m) => meeting.onAbilityResult(ctx, m));

/* ───── 5단계: 신고 · 긴급 버튼 · 회의 · 벤트 ───── */
const REPORT_DENY = { range: '시체가 너무 멀어요', blocked: '벽에 가로막혀 있어요', vent: '벤트 안에서는 신고할 수 없어요' };
net.on(S2C.REPORT_DENIED, (m) => { const t = REPORT_DENY[m.reason]; if (t) { toast(t); sfx('deny'); } });
net.on(S2C.EMERGENCY_DENIED, (m) => {
  const t = m.reason === 'cooldown' ? `긴급 버튼은 ${Math.ceil((m.remainingMs ?? 0) / 1000)}초 뒤에 누를 수 있어요`
    : m.reason === 'range' ? '긴급 버튼에 더 가까이 가야 해요'
      : m.reason === 'vent' ? '벤트 안에서는 누를 수 없어요' : null;
  if (t) { toast(t); sfx('deny'); }
});
net.on(S2C.VENT_DENIED, (m) => game.onVentDenied?.(ctx, m));
net.on(S2C.MEETING_START, (m) => { state.clockOffset = m.serverNow - Date.now(); meeting.onStart(ctx, m); game.onMeetingStart?.(ctx, m); });
net.on(S2C.VOTE_STATUS, (m) => meeting.onVoteStatus(ctx, m));
net.on(S2C.MEETING_RESULT, (m) => meeting.onResult(ctx, m));
net.on(S2C.DISCUSS_SKIP, (m) => meeting.onDiscussSkip(ctx, m));

net.on(S2C.YOU_DIED, (m) => game.onDied?.(ctx, m?.cause));

/* ───── 미션 (판정은 서버, 여기는 표시) ───── */
net.on(S2C.MISSION_ASSIGNED, (m) => { state.missions = m.list ?? []; game.onMissions?.(ctx); });
net.on(S2C.MISSION_LIST_UPDATE, (m) => { state.missions = m.list ?? []; game.onMissions?.(ctx); });
net.on(S2C.MISSION_PUZZLE, (m) => game.onMissionPuzzle?.(ctx, m));
net.on(S2C.MISSION_RESULT, (m) => game.onMissionResult?.(ctx, m));

net.on(S2C.GAME_OVER, (m) => {
  state.gameOver = m;
  const myTeam = m.players?.find((p) => p.id === state.you)?.role?.team;
  const won = m.winnerIds ? m.winnerIds.includes(state.you) : !!myTeam && myTeam === m.winner; // 중립 단독 승리는 winnerIds
  sfx(won ? 'win' : 'lose');
  if (state.current === 'game') game.render?.(ctx);
});

net.on(S2C.LEFT_ROOM, () => {
  state.room = null;
  state.phase = null;
  state.role = null;
  state.chat = [];
  state.gameOver = null;
  state.missions = [];
  route();
});

net.on(S2C.ERROR, (m) => {
  if (state.current === 'title') title.showMessage(m.msg, m.code);
  else toast(m.msg);
});

/* ───── 연결 상태 ───── */

const banner = $('conn-banner');
const STATUS_TEXT = {
  failed: '서버에 연결할 수 없어요. 주소와 인터넷 연결을 확인한 뒤 다시 연결해 주세요.',
  lost: '서버와 연결이 끊어졌어요. 다시 연결하면 처음 화면으로 돌아갑니다.',
  connecting: '서버에 연결하는 중',
};
net.onStatus((s) => {
  if (s === 'open') { show(banner, false); return; }
  $('conn-text').textContent = STATUS_TEXT[s] ?? '';
  show($('conn-retry'), s !== 'connecting');
  show(banner, true);
  if (s === 'lost' || s === 'failed') {
    state.room = null;
    state.phase = null;
    route();
  }
});
$('conn-retry').addEventListener('click', () => net.connect());

/* ───── 버튼 클릭음 (자기 소리가 따로 있는 버튼은 data-quiet) ───── */
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.btn, .icon-btn, .tab, .seg button, .step, .color-swatch, .toggle input');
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
route();
net.connect();
