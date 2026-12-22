// MAFIA 11 — 서버와 클라이언트가 함께 쓰는 상수.
// 매직 넘버는 전부 여기로 모은다. (브라우저/Node 양쪽에서 import 가능한 순수 ES 모듈)

export const GAME_NAME = 'MAFIA 11';

/* ───────────── 메시지 타입 ───────────── */

/** 클라이언트 → 서버 */
export const C2S = Object.freeze({
  CREATE_ROOM: 'createRoom',
  JOIN_ROOM: 'joinRoom',
  LEAVE_ROOM: 'leaveRoom',
  SET_SETTINGS: 'setSettings',
  SET_READY: 'setReady',
  SET_COLOR: 'setColor',
  CHAT: 'chat',
  START_GAME: 'startGame',
  BACK_TO_LOBBY: 'backToLobby',
  DEBUG: 'debug', // 개발 모드 전용 (NODE_ENV !== 'production')
  INPUT: 'input', // { seq, dx, dy } — PLAYING 중 이동 입력. 1개 = 고정 1/30초 분량의 이동 (이동 중에만 초당 30회)
  USE_ABILITY: 'useAbility', // { id, targetId?, guess? } — 직업 능력 사용 (최종 판정은 서버)
  MISSION_START: 'missionStart', // { missionId } — 내 현재 단계 지점에서 미션 시작 (퍼즐은 서버가 만든다)
  MISSION_SUBMIT: 'missionSubmit', // { answer } — 진행 중인 세션에 답 제출
  MISSION_CANCEL: 'missionCancel', // {} — 진행 중인 세션 취소
  REPORT: 'report', // {} — 근처 시체 신고 (긴급 쿨타임 무관)
  EMERGENCY: 'emergency', // {} — 허브 긴급 버튼 (공용 쿨타임)
  VOTE: 'vote', // { target: playerId | 'skip' } — 투표(한 번, 변경 불가)
  SKIP_DISCUSS: 'skipDiscuss', // { on: boolean } — 토론 건너뛰기 요청/취소 (산 사람 - 1명이 누르면 바로 투표)
  VENT: 'vent', // { action: 'enter'|'move'|'exit', ventId? } — 벤트 (직업 canVent)
  SABOTAGE: 'sabotage', // { kind: 'power'|'oxygen'|'doors', doorId? } — 사보타주 (직업 canSabotage)
  RESUME: 'resume', // { token } — 재접속: 연결 직후 먼저 보낸다 (서버가 발급한 세션 토큰)
  PING: 'ping', // { c } — 왕복 지연 측정 (서버가 pong {c}로 그대로 돌려준다)
  KICK: 'kick', // { playerId } — 대기실에서 방장이 강퇴
  TRANSFER_HOST: 'transferHost', // { playerId } — 대기실에서 방장이 다른 사람에게 방장을 넘김
  SET_LOCK: 'setLock', // { locked } — 방장이 방 잠금(신규 입장 불가)
  CREATE_PRACTICE: 'createPractice', // { name, token? } — 체험 모드: 혼자 + 가만히 있는 봇, 대기실 없이 바로 시작
  PRACTICE_ROLE: 'practiceRole', // { roleId } — 체험 모드: 내 직업 바꾸기 (PLAYING)
  PRACTICE_RESET: 'practiceReset', // {} — 체험 모드: 봇 전부 되살리기 (PLAYING)
  BOMB_PASS: 'bombPass', // { targetId } — 폭탄을 받은 사람이 가까운 아무에게나 넘긴다 (받고 3초 뒤부터)
  SPECTATE: 'spectate', // { code } — 게임 중인 방 관전(플레이어가 아님 — 입력·채팅·능력 없음). 나갈 땐 leaveRoom
});

/** 서버 → 클라이언트 */
export const S2C = Object.freeze({
  WELCOME: 'welcome', // 접속 직후: { dev, serverNow }
  ROOM_STATE: 'roomState',
  SETTINGS: 'settings',
  CHAT_MSG: 'chatMsg',
  ROLE_REVEAL: 'roleReveal',
  PHASE_CHANGE: 'phaseChange',
  LEFT_ROOM: 'leftRoom',
  SNAPSHOT: 'snap', // 수신자별 스냅샷 { tick, st, ack, self, others[{…, busy?}], bodies, phase, progress? } (시야 필터 적용)
  ABILITY_DENIED: 'abilityDenied', // { id, reason } — 능력 사용 거부 (요청자에게만)
  YOU_DIED: 'youDied', // {} — 본인 사망 (사유 없음). 이후 유령
  GAME_OVER: 'gameOver', // { winner, reason, reasonText, players:[{id,name,color,role,alive}] } — 전원 직업 공개
  MISSION_ASSIGNED: 'missionAssigned', // { list } — 내 미션 목록 (게임 시작 시 1회). 진짜/가짜 구분 정보 없음
  MISSION_LIST_UPDATE: 'missionListUpdate', // { list } — 내 목록이 바뀜 (단계 완료 등)
  MISSION_PUZZLE: 'missionPuzzle', // { missionId, stepIndex, type, puzzle } — 공개 퍼즐 (정답 없음)
  MISSION_RESULT: 'missionResult', // { ok, reason?, closed? } — 시작 거부 / 제출 결과 / 세션 종료(closed)
  EMERGENCY_DENIED: 'emergencyDenied', // { reason:'cooldown'|'range'|'phase'|'dead', remainingMs } — 요청자에게만
  REPORT_DENIED: 'reportDenied', // { reason } — 요청자에게만
  MEETING_START: 'meetingStart', // { kind, callerId, bodyRoomId?, bodyRoomName?, players[{id,name,color,alive,mate?}], discussMs, voteMs, canVote } — 수신자별
  VOTE_STATUS: 'voteStatus', // { votedIds } — 누가 투표했는지만 (대상 비공개)
  DISCUSS_SKIP: 'discussSkip', // { ids, needed } — 토론 건너뛰기를 누른 사람 · 필요한 수
  MEETING_RESULT: 'meetingResult', // { ejectedId, reason, tally{id|'skip':n}, voteMap?, ejectedRole?, roleHidden? }
  VENT_STATE: 'ventState', // { ventId|null, links:[{id,x,y}] } — 본인에게만
  VENT_DENIED: 'ventDenied', // { action, reason }
  SABOTAGE_DENIED: 'sabotageDenied', // { kind, reason, remainingMs? } — 요청자에게만
  WHISTLE: 'whistle', // { killerId, victimId } — 휘슬블로어: 죽은 뒤 첫 회의 투표 시작 때 휘슬이 걸린 사람에게만
  SNIPE: 'snipe', // { ok, deadId } — 저격수: 모두에게(성공이면 맞은 사람, 실패면 저격수가 죽음)
  PRESENCE: 'presence', // { name, kind: 'left'|'back'|'gone' } — 게임 중 누가 나가거나 다시 들어옴(모두에게, 위 작은 알림)
  ACCOUNT_RESULT: 'accountResult', // { won, xpGained, levelBefore, level, levelXp, levelNeed, ..., newAchievements[{id,name,desc}] } — 로그인한 본인에게만(GAME_OVER)
  ABILITY_RESULT: 'abilityResult', // 직업 능력이 본인에게만 보내는 결과 (예: 조사 → { ability, targetId, team })
  ERROR: 'error',
  SESSION: 'session', // { token, roomCode } — 방에 들어가면 발급되는 재접속 토큰 (본인에게만)
  RESUMED: 'resumed', // fullState — 재접속 성공: 방·페이즈·내 직업·미션·회의·결과 등 화면을 다시 그릴 전부
  RESUME_FAILED: 'resumeFailed', // { reason: 'expired'|'roomGone'|'kicked', msg }
  REPLACED: 'replaced', // {} — 같은 토큰으로 다른 곳에서 접속해 이 연결이 밀려남
  KICKED: 'kicked', // { msg } — 방장에게 강퇴됨
  ROOM_CLOSED: 'roomClosed', // { reason: 'error'|'idle', msg } — 방이 정리됨
  PONG: 'pong', // { c, serverNow }
  SPECTATE_START: 'spectateStart', // { room, settings, phase, meeting?, gameOver?, snapshot? } — 관전 시작(직업 정보 없음)
  SPECTATE_END: 'spectateEnd', // { reason: 'lobby'|'roomGone', msg } — 관전 끝(게임이 끝나 대기실로·방 사라짐)
});

/* ───────────── 페이즈 ───────────── */

export const PHASE = Object.freeze({
  LOBBY: 'LOBBY',
  ROLE_REVEAL: 'ROLE_REVEAL',
  PLAYING: 'PLAYING',
  MEETING_DISCUSS: 'MEETING_DISCUSS',
  MEETING_VOTE: 'MEETING_VOTE',
  MEETING_RESULT: 'MEETING_RESULT',
  GAME_OVER: 'GAME_OVER',
});

/** 허용된 페이즈 전환표. 여기에 없는 전환은 서버가 거부한다. */
export const PHASE_TRANSITIONS = Object.freeze({
  [PHASE.LOBBY]: [PHASE.ROLE_REVEAL],
  [PHASE.ROLE_REVEAL]: [PHASE.PLAYING, PHASE.LOBBY],
  [PHASE.PLAYING]: [PHASE.MEETING_DISCUSS, PHASE.GAME_OVER, PHASE.LOBBY],
  [PHASE.MEETING_DISCUSS]: [PHASE.MEETING_VOTE, PHASE.GAME_OVER, PHASE.LOBBY],
  [PHASE.MEETING_VOTE]: [PHASE.MEETING_RESULT, PHASE.GAME_OVER, PHASE.LOBBY],
  [PHASE.MEETING_RESULT]: [PHASE.PLAYING, PHASE.GAME_OVER, PHASE.LOBBY],
  [PHASE.GAME_OVER]: [PHASE.LOBBY],
});

export const PHASE_LABEL = Object.freeze({
  LOBBY: '대기실',
  ROLE_REVEAL: '직업 공개',
  PLAYING: '임무 수행 중',
  MEETING_DISCUSS: '회의 · 토론',
  MEETING_VOTE: '회의 · 투표',
  MEETING_RESULT: '회의 · 결과',
  GAME_OVER: '게임 종료',
});

/** 회의가 열린 원인 */
export const MEETING_CAUSE = Object.freeze({
  REPORT: 'report', // 시체 신고 (긴급 버튼 쿨타임 영향 없음)
  EMERGENCY: 'emergency', // 긴급 버튼
});

/* ───────────── 진영(팀) ───────────── */

export const TEAM = Object.freeze({
  MAFIA: 'mafia',
  CITIZEN: 'citizen',
  NEUTRAL: 'neutral', // 중립 — 자기만의 승리 조건(사이코패스). 승패 집계는 직업 countsAs를 따른다
});
export const TEAMS = Object.freeze(Object.values(TEAM));

/* ───────────── 시간(ms) ───────────── */

export const TIMING = Object.freeze({
  ROLE_REVEAL_COUNTDOWN_MS: 3000, // "3, 2, 1" 카운트다운
  ROLE_REVEAL_SHOW_MS: 3400, // "당신은 ○○입니다" 노출 시간
  MAP_INTRO_MS: 3800, // 직업 카드 다음 맵 시작 연출(맵 이름 로고) — 끝나면 PLAYING, 클라는 그 순간 페이드아웃
  MEETING_RESULT_MS: 7000, // 추방 결과 노출 시간 (RESULT_SHOW_MS)
  VOTE_EARLY_END_MS: 2000, // 산 사람 전원이 투표하면 이만큼 뒤 결과로
  HEARTBEAT_MS: 25000, // 서버 ping 간격 — 무료 호스팅/프록시의 유휴 연결 끊김(보통 30~60초)보다 짧게
  DEAD_AFTER_MS: 60000, // 이만큼 pong이 없으면 연결 종료
  GRACE_LOBBY_MS: 60000, // 재접속 유예: 대기실·게임 종료 화면
  GRACE_GAME_MS: 45000, // 재접속 유예: 게임 중(직업 공개·플레이·회의)
  ROOM_IDLE_MS: 30 * 60 * 1000, // 대기실/결과 화면에서 이만큼 아무 활동이 없으면 방 정리
  HOUSEKEEP_MS: 60000, // 유휴 방 정리 주기
});

/** 재접속 클라 백오프: 0.5s → 1s → 2s → 4s → 5s(최대). attempt는 0부터 */
export function reconnectDelayMs(attempt) {
  return Math.min(5000, 500 * 2 ** Math.max(0, attempt));
}

/* ───────────── 제한값 ───────────── */

export const LIMITS = Object.freeze({
  MIN_PLAYERS: 4,
  NAME_MIN: 2,
  NAME_MAX: 8,
  CHAT_MAX: 100,
  CHAT_INTERVAL_MS: 1000, // 플레이어당 1초에 1메시지
  CHAT_HISTORY: 50, // 대기실에 새로 들어온 사람에게 보여줄 최근 채팅 수
  ROOM_CODE_LENGTH: 4,
  ROOM_CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ', // 헷갈리는 O·I 제외 (숫자는 원래 안 씀)
  MSG_MAX_BYTES: 4096, // 메시지 1개 최대 크기
  RATE_LIMIT_PER_SEC: 20, // 연결당 초당 메시지 상한
  RATE_LIMIT_KICK_STRIKES: 10, // 초과가 이만큼 누적되면 연결 종료
  TOKEN_MAX: 64,
  MAX_ROOMS: 40, // 기본값 (환경변수 MAX_ROOMS)
  MAX_SPECTATORS: 10, // 방 하나를 동시에 관전할 수 있는 사람 수
  MAX_CONN_PER_IP: 80, // 기본값 (환경변수 MAX_CONN_PER_IP). 학교는 공유기 하나 뒤에 반 전체가 있어 넉넉하게
  JOIN_FAIL_PER_MIN: 20, // 없는 방 코드로 입장 시도: IP당 분당 (코드 대입 방지 — 성공한 입장은 세지 않는다)
  MEETING_CHAT_KEEP: 50, // 재접속 때 다시 보내 줄 회의 채팅 수
  INPUT_PER_SEC: 40, // input 토큰 버킷 충전 속도(클라는 이동 중 30회/초). 초과분은 조용히 버리고 끊지 않는다
  INPUT_BURST: 60, // 토큰 버킷 용량 — 모바일망에서 몰려 도착하는 입력 묶음 허용
});

/* ───────────── 맵 · 이동 · 시야 ───────────── */

export const DEFAULT_MAP_ID = 'ship';

export const WORLD = Object.freeze({
  TILE: 32, // 타일 한 변(px). 월드 좌표는 px 단위
  CHUNK: 16, // 렌더 캐시 청크 한 변(타일)
  PLAYER_RADIUS: 10, // 충돌 반지름(px)
  BASE_SPEED_TILES: 3.7, // 기본 이동 속도(타일/초) × settings.moveSpeed (10.10: 4.2 → 3.7)
  MAX_SUBSTEP: 6, // 한 서브스텝 최대 이동(px) — 터널링 방지
  TICK_HZ: 20, // 서버 시뮬레이션/스냅샷 주기
  INPUT_HZ: 30, // 클라 입력 샘플링 주기. 입력 1개가 이동 1/INPUT_HZ초 분량 (서버·클라 예측이 똑같이 계산)
  INPUT_QUEUE_MAX: 45, // 서버 입력 대기열 상한(1.5초 분량)
  MOVE_BUDGET_MAX: 0.5, // 쌓아둘 수 있는 이동 시간 상한(초). 네트워크가 이만큼 멈췄다 몰려 와도 입력을 잃지 않고, 그 이상 빨라질 수는 없다
  MAX_DT: 0.25, // 서버 틱 dt 상한(초) — 서버가 멈췄다 깨어나도 순간이동 방지
  SPAWN_RADIUS_TILES: 4.5, // 허브 긴급 버튼 둘레 스폰 반지름
  INTERACT_EMERGENCY_TILES: 3.4, // 긴급 버튼 상호작용 거리(중심 기준)
  INTERACT_MISSION_TILES: 1.5, // 미션 지점 상호작용 거리 (= MISSION.STATION_RANGE_TILES)
  INTERACT_VENT_TILES: 1.3, // 벤트 상호작용 거리
  VIEW_HEIGHT_TILES: 13, // 화면 높이에 보이는 타일 수(카메라 줌) — 18 → 13(10.9, 더 가까이)
});

/* ───────────── 능력 · 킬 · 시체 ───────────── */

/** 사거리 프리셋(중심 간 거리, 타일). 설정 enum 값 → 타일 */
export const RANGE_PRESETS = Object.freeze({ short: 1.5, normal: 2.2, long: 3.2 });

export const KILL = Object.freeze({
  FAIL_COOLDOWN_MS: 3000, // 방어형 직업이 킬을 막았을 때 킬러에게 걸리는 짧은 쿨타임
  TELEPORT: true, // 킬 성공 시 킬러를 시체 위치로 옮긴다 (능력 정의 teleport: false면 제자리 — 총잡이)
});

/** 총격 연출(능력 fx: 'shot') */
export const SHOT = Object.freeze({
  FX_MS: 600, // 스냅샷에 연출을 싣는 시간
  HEAR_TILES: 22, // 이 거리 안이면 총소리가 들린다(가까울수록 크게)
});

/** 폭탄(폭탄마): 심고 5초 뒤 받은 사람이 알아채고, 심은 순간부터 15초 뒤 터진다. 받은 사람은 3초 뒤부터 넘길 수 있다 */
export const BOMB = Object.freeze({
  REVEAL_MS: 5000, // 심은 뒤 받은 사람 화면에 뜨기까지
  FUSE_MS: 15000, // 심은 순간부터 터지기까지(고정, 10.28)
  PASS_DELAY_MS: 3000, // 받은 뒤 넘기기까지
  COUNTDOWN_MS: 5000, // 이만큼 남으면 받은 사람 화면에 카운트다운 (10.24: 3 → 5초)
  AFTER_MEETING_MIN_MS: 5000, // 회의가 끝났을 때 이보다 적게 남았으면 이만큼으로
  PASS_RANGE_TILES: 2, // 넘기기 사거리
  FX_MS: 900, // 폭발 연출을 스냅샷에 싣는 시간
  HEAR_TILES: 26, // 폭발음이 들리는 거리
});

/** 역병(시체 감염 → 신고자 감염 → 다음 회의 시작 때 사망) */
export const INFECTION = Object.freeze({
  INFECT_RANGE_TILES: 2.2, // 시체 감염 사거리
});

/* ───────────── 미션 ───────────── */

export const MISSION = Object.freeze({
  STATION_RANGE_TILES: 1.5, // 미션 지점 상호작용 거리(중심 간)
  SUBMIT_SLACK_TILES: 0.5, // 제출 시점 거리 여유
  SESSION_TIMEOUT_MS: 60_000, // 세션 자동 취소
  START_PER_SEC: 3, // missionStart 초당 최대
  MIN_MS: {
    holdRatio: 0.9, wires: 1500, switchesBase: 600, switchesPer: 150, leversPer: 500, calibratePer: 600, oxygenBase: 1200, oxygenPer: 250,
    waterPer: 700, prunePer: 250, bloomPer: 800, seedsPer: 300, nutrient: 2000, pipesPer: 120,
    solarPer: 600, signal: 2000, roverPer: 90, balancePer: 300, fusesPer: 500, crankPer: 700, tank: 2400,
    drillPer: 1100, starsPer: 450, crystalPer: 400, plasma: 2400, relay: 1800, specimenPer: 700,
    glyphsPer: 450, ringsPer: 700, brush: 2500, dialsPer: 600, scannerPer: 1000, tilesPer: 300,
  }, // 최소 소요 시간
});

export const MISSION_BAR_MODE = Object.freeze({ ALWAYS: 'always', MEETING: 'meeting', HIDDEN: 'hidden' });

/**
 * 사보타주 (마피아팀 — 직업 속성 canSabotage). 위기(power/oxygen)는 제한 시간 안에 고치지 못하면 마피아 승리.
 * 고치는 미션은 그 방의 수리 지점(레이아웃 sabotage.<kind>)에서 일반 미션과 같은 세션으로 진행한다(missionId 'sabotage:<kind>').
 * 문 닫기는 방(레이아웃 doorRooms)의 출입구 하나하나(문)를 잠시 벽으로 만든다. 쿨타임은 문마다.
 */
export const SABOTAGE = Object.freeze({
  // 위기 kind는 모든 맵에서 겹치지 않는다. mapId = 이 위기를 쓰는 맵(맵마다 시야 위기 1개 + 고유 위기 1개).
  // 성격은 속성으로만 갈린다: timed(제한 시간 → 마피아 승리) · blackout(시야 축소, visionMul 배율 · zone 'indoor'|'outdoor'면 그 구역에서만) · slow(이동 속도 배율)
  CRISES: Object.freeze({
    // 우주선 — 전력: 제한 시간 없음, 시민 시야 축소. 배선판 두 개를 모두 이어야 발전기가 켜진다
    power: Object.freeze({ mapId: 'ship', roomId: 'power', name: '전력 차단', fixName: '발전기 재가동', fixDesc: '배선판 두 개를 모두 이어 발전기를 켜세요.', type: 'wires', params: Object.freeze({ count: 6, panels: 2 }), timed: false, blackout: true }),
    // 우주선 — 산소: 제한 시간 안에 못 고치면 마피아 승리. 산소 생성실 전용 미니게임
    oxygen: Object.freeze({ mapId: 'ship', roomId: 'oxygen', name: '산소 공급 중단', fixName: '산소 공급 재개', fixDesc: '막힌 필터를 모두 뽑고 펌프 압력을 초록 구간에 맞추세요.', type: 'oxygen', params: Object.freeze({ slots: 8, clogged: 3, band: Object.freeze([70, 80]) }), timed: true, alarm: true }),
    // 외계 온실 — 조명: 돔 전체 생장등이 꺼져 시민 시야 축소
    gh_lights: Object.freeze({ mapId: 'greenhouse', roomId: 'gh_lights', name: '조명 차단', fixName: '생장등 다시 켜기', fixDesc: '조명 스위치를 표시등과 똑같이 맞춰 다시 켜세요.', type: 'switches', params: Object.freeze({ count: 8 }), timed: false, blackout: true }),
    // 외계 온실 — 포자: 덩굴이 포자를 뿜어 시민이 느려진다. 제한 시간 안에 공조실 덕트를 못 이으면 마피아 승리
    gh_spores: Object.freeze({ mapId: 'greenhouse', roomId: 'gh_air', name: '포자 폭발', fixName: '환기 덕트 잇기', fixDesc: '덕트 조각을 돌려 환기 길을 끝까지 이으세요.', type: 'pipes', params: Object.freeze({ cols: 5, rows: 4 }), timed: true, alarm: true }),
    // 사막 기지 — 기지 정전: 기지 안에서만 시야 축소(바깥은 햇빛)
    ds_blackout: Object.freeze({ mapId: 'desert', roomId: 'ds_power', name: '기지 정전', fixName: '퓨즈함 복구', fixDesc: '끊어진 퓨즈를 같은 숫자의 새 퓨즈로 모두 바꾸세요.', type: 'fuses', params: Object.freeze({ slots: 8, blown: 3 }), timed: false, blackout: true, zone: 'indoor' }),
    // 사막 기지 — 모래폭풍: 바깥 시야가 확 줄고, 제한 시간 안에 레이더 탑 방풍 셔터를 못 내리면 마피아 승리
    // 협곡 기지 — 일식: 큰 달이 해를 가려 기지 전체가 어두워진다(시민 시야 축소). 발전실 중계기를 다시 켜면 조명이 돌아온다
    cn_eclipse: Object.freeze({ mapId: 'canyon', roomId: 'cn_power', name: '일식 정전', fixName: '조명 중계기 재부팅', fixDesc: '중계기를 전부 켜세요. 누르면 옆 칸도 같이 바뀌어요.', type: 'relay', params: Object.freeze({ size: 3, presses: 4 }), timed: false, blackout: true }),
    // 협곡 기지 — 지진: 케이블카가 멈추고(메사는 고립), 제한 시간 안에 수정 동굴 공명을 가라앉히지 못하면 마피아 승리
    cn_quake: Object.freeze({ mapId: 'canyon', roomId: 'cn_crystal', name: '협곡 지진', fixName: '공명 수정 진정', fixDesc: '흔들리는 수정을 어두운 것부터 밝은 순서로 놓아 공명을 가라앉히세요.', type: 'crystal', params: Object.freeze({ count: 6 }), timed: true, alarm: true, stopsCables: true }),
    // 고대 사원 — 횃불 소등: 사원의 횃불·조명이 모두 꺼져 시민 시야 축소. 대신전 태양 원반을 맞추면 다시 타오른다(제한 시간 없음)
    tp_dark: Object.freeze({ mapId: 'temple', roomId: 'tp_hall', name: '횃불 소등', fixName: '태양 원반 맞추기', fixDesc: '원반을 눌러 돌려 금빛 홈을 모두 맨 위 태양에 맞추면 횃불이 다시 타올라요.', type: 'rings', params: Object.freeze({ rings: 3 }), timed: false, blackout: true }),
    ds_storm: Object.freeze({ mapId: 'desert', roomId: 'ds_radar', name: '모래폭풍', fixName: '방풍 셔터 내리기', fixDesc: '셔터 손잡이를 끝까지 돌려 레이더를 덮으세요.', type: 'crank', params: Object.freeze({ turns: 5 }), timed: true, blackout: true, zone: 'outdoor', visionMul: 0.45, alarm: true }),
  }),
  BLACKOUT_VISION: 0.38, // 정전 중 시민(canSabotage 아님) 시야 배율 — 발전기를 켤 때까지
  BLACKOUT_MIN_TILES: 2, // 정전 시야 하한(타일)
  DOOR_CLOSE_MS: 10_000, // 문이 닫혀 있는 시간
  DOOR_COOLDOWN_MS: 60_000, // 같은 문을 다시 닫을 수 있을 때까지(다시 열린 뒤부터, 문마다 따로)
  DOOR_INITIAL_MS: 10_000, // 게임 시작·회의가 끝난 직후 문 대기
  ACTION_GAP_MS: 500, // 사보타주 요청 최소 간격
});
export const sabotageFixId = (kind) => `sabotage:${kind}`;
/** 맵에서 쓸 수 있는 위기 kind 목록(정의 순서) */
export const crisesOfMap = (mapId) => Object.keys(SABOTAGE.CRISES).filter((k) => SABOTAGE.CRISES[k].mapId === (mapId ?? DEFAULT_MAP_ID));

/**
 * 바깥 공기(사막 기지): 기지(선체) 밖으로는 걸어 나갈 수 없다. 산소 장비실 에어록에서 산소통을 끼우면(EXIT 미니게임)
 * 해치를 지나 바깥으로 나가고, 산소통은 TANK_MS 동안 버틴다(바깥에서 다시 차지 않는다). 바깥 해치(어느 것이든) 앞에서 ENTER 작업을 하면 기지로 돌아온다.
 * 바깥에서 다 떨어지면(다시 들어가는 작업 중이어도) SUFFOCATE_MS 동안 점점 느려지다가 시체 없이 죽고, 그 자리에 모래 더미(장식)가 쌓인다.
 * 유령·배 속·체험 봇은 해당 없음. 벤트 안·에어록 통과 중에는 줄지 않는다.
 */
export const AIR = Object.freeze({
  TANK_MS: 100_000, // 산소통 하나로 바깥에 있을 수 있는 시간
  LOW_MS: 20_000, // 이 아래면 경고(클라 HUD 빨강·삑)
  SUFFOCATE_MS: 3000, // 다 떨어진 뒤 쓰러질 때까지
  SUFFOCATE_MIN_SPEED: 0.15, // 쓰러지기 직전 이동 속도 배율(그동안 선형으로 줄어든다)
  TRANSIT_MS: 1700, // 에어록 통과 연출 전체(이동 불가)
  TRANSIT_SWAP_MS: 850, // 이 시각에 해치 반대편으로 옮겨진다(앞은 해치로 걸어 들어감, 뒤는 걸어 나옴)
  EXIT: Object.freeze({ type: 'tank', params: Object.freeze({ notches: 6 }), name: '밖으로 나가기', desc: '바깥은 숨을 쉴 수 없어서 산소통을 끼워야 나갈 수 있어요. ① ◀ ▶로 산소통을 돌려 노란 홈을 점선 자리에 맞추고 ② 왼쪽 소켓으로 끌어 넣은 뒤 ③ 밸브를 누르면 자동으로 밖에 나가요. 산소는 100초, 다 쓰기 전에 아무 해치로나 돌아와야 해요.' }),
  ENTER: Object.freeze({ type: 'hold', params: Object.freeze({ durationMs: 2500 }), name: '안으로 들어가기', desc: '해치 손잡이를 꾹 누르고 있으면 기압이 맞춰지고 기지 안으로 들어가요. 손을 떼면 게이지가 천천히 줄어요.' }),
});
export const airlockMissionId = (id, side) => `airlock:${id}:${side}`;

/**
 * 케이블카(협곡 기지): 승강장 지점에서 E를 누르면 곤돌라를 타고 반대편 지점으로 건너간다(미니게임 없음, 그동안 이동·능력 불가, 킬 대상 아님).
 * 레이아웃 cables: [{ id, a:[x,y], b:[x,y] }] — 양 끝은 협곡 가장자리 바닥. 위기 stopsCables(지진) 중에는 새로 탈 수 없다.
 */
export const CABLE = Object.freeze({
  BOARD_MS: 420, // 곤돌라에 올라타는 시간(지점 → 출발점)
  MS_PER_TILE: 230, // 건너는 속도
  MIN_RIDE_MS: 2200,
});
export const cableMissionId = (id, side) => `cable:${id}:${side}`;
/** 케이블 한 번 타는 시간(ms, 올라타기 포함) — 서버·클라 같은 식 */
export const cableRideMs = (c) => CABLE.BOARD_MS + Math.max(CABLE.MIN_RIDE_MS, Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * CABLE.MS_PER_TILE);

export const VENT = Object.freeze({
  ACTION_GAP_MS: 350, // 벤트 동작(들어가기/이동/나오기) 사이 최소 간격
  FX_MS: 500, // 벤트 열림 연출(스냅샷 ventFx) 표시 시간
});

/** 능력 phases 값 → 실제 페이즈 */
export const ABILITY_PHASES = Object.freeze({
  playing: [PHASE.PLAYING],
  meeting: [PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE],
});

/** 시체 신고 가능 거리(타일, 중심 간) */
export const REPORT_RANGE_TILES = 2.5;

/**
 * 능력 정의의 range(설정 키 | 타일 수 | null) → 타일 수. 서버 판정과 클라 하이라이트가 같은 함수를 쓴다.
 * 예: range: 'killRange' → settings.killRange('normal') → 2.2
 */
export function resolveRangeTiles(range, settings) {
  if (typeof range === 'number') return range;
  if (typeof range === 'string') {
    const v = settings?.[range];
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && Object.hasOwn(RANGE_PRESETS, v)) return RANGE_PRESETS[v];
  }
  return Infinity;
}

/** 능력의 실제 사거리(타일) = range + rangeBonus. 서버 판정과 클라 대상 표시가 같은 함수를 쓴다 */
export function abilityRangeTiles(ability, settings) {
  return resolveRangeTiles(ability.range, settings) + (ability.rangeBonus ?? 0);
}

/** 능력 쿨타임(ms) = cooldown × cooldownScale (총잡이: 킬 쿨타임 × 2) */
export function abilityCooldownMs(ability, settings) {
  return resolveSecondsMs(ability.cooldown, settings) * (ability.cooldownScale ?? 1);
}

/** 능력 정의의 cooldown/initialCooldown(설정 키(초) | 초 | null) → ms */
export function resolveSecondsMs(value, settings) {
  if (typeof value === 'number') return value * 1000;
  if (typeof value === 'string' && typeof settings?.[value] === 'number') return settings[value] * 1000;
  return 0;
}

/** 타일 코드 — 맵 데이터 문자열의 각 글자 */
export const TILE_CODE = Object.freeze({
  VOID: '0', // 선체 바깥 우주 (통과 불가, 시야 차단)
  WALL: '1', // 벽 (통과 불가, 시야 차단)
  ROOM: '2', // 방 바닥
  HALL: '3', // 복도 바닥
  PROP: '4', // 바닥 위 충돌 소품 (통과 불가, 시야는 통과)
  CHASM: '5', // 협곡(낭떠러지): 통과 불가, 시야는 통과 — 건너편이 보인다
});

/* ───────────── 방 설정 스키마 ─────────────
 * type: int | float | enum | bool
 * 서버(server/settings.js)가 이 스키마로 검증/보정하고,
 * 클라(대기실 설정 패널)가 이 스키마로 UI를 자동 생성한다.
 */

export const MAFIA_WIN_MODE = Object.freeze({
  PARITY: 'parity', // 살아있는 마피아 ≥ 살아있는 시민팀
  WIPEOUT: 'wipeout', // 시민 전멸
});

export const SETTINGS_SCHEMA = Object.freeze({
  map: {
    type: 'enum', default: 'ship', label: '맵',
    options: [
      { value: 'ship', label: '우주선' },
      { value: 'greenhouse', label: '외계 온실' },
      { value: 'desert', label: '사막 기지' },
      { value: 'canyon', label: '협곡 기지' },
      { value: 'temple', label: '고대 사원' },
      { value: 'random', label: '무작위' },
    ],
  },
  maxPlayers: { type: 'int', default: 10, min: 4, max: 15, step: 1, label: '최대 인원', unit: '명' },
  mafiaCount: {
    type: 'int', default: 0, min: 0, max: 7, step: 1, label: '마피아 수', unit: '명',
    hint: '0 = 자동 · 항상 전체의 절반 미만',
  },
  moveSpeed: { type: 'float', default: 1, min: 0.75, max: 1.5, step: 0.25, label: '이동 속도 배율', unit: '배' },
  killCooldown: { type: 'int', default: 25, min: 10, max: 60, step: 5, label: '킬 쿨타임', unit: '초' },
  killRange: {
    type: 'enum', default: 'normal', label: '킬 사거리',
    options: [
      { value: 'short', label: '짧게' },
      { value: 'normal', label: '보통' },
      { value: 'long', label: '길게' },
    ],
  },
  visionCrew: { type: 'float', default: 5.5, min: 3, max: 11, step: 0.5, label: '시민 시야', unit: '타일' },
  visionMafia: { type: 'float', default: 6.5, min: 3, max: 11, step: 0.5, label: '마피아 시야', unit: '타일' },
  missionsPerPlayer: { type: 'int', default: 3, min: 2, max: 6, step: 1, label: '플레이어당 미션 수', unit: '개' },
  missionBarMode: {
    type: 'enum', default: 'always', label: '미션 진행 바',
    options: [
      { value: 'always', label: '항상' },
      { value: 'meeting', label: '회의 때만' },
      { value: 'hidden', label: '숨김' },
    ],
  },
  emergencyPerPlayer: {
    type: 'int', default: 3, min: 0, max: 9, step: 1, label: '긴급 회의 횟수', unit: '회',
    hint: '한 사람이 한 판에 누를 수 있는 횟수 · 0 = 무제한 (시체 신고는 횟수 없음)',
  },
  emergencyCooldown: {
    type: 'int', default: 40, min: 10, max: 120, step: 5, label: '긴급 회의 쿨타임', unit: '초',
    hint: '회의 종료 후 · 전원 공용',
  },
  emergencyInitialCooldown: {
    type: 'int', default: 15, min: 0, max: 60, step: 5, label: '긴급 회의 초기 쿨타임', unit: '초',
    hint: '게임 시작 직후',
  },
  sabotageTime: { type: 'int', default: 45, min: 30, max: 90, step: 5, label: '위기 제한 시간', unit: '초', hint: '산소·포자·모래폭풍을 이 안에 못 고치면 마피아 승리 (정전·조명은 제한 시간 없음)' },
  sabotageCooldown: { type: 'int', default: 50, min: 30, max: 180, step: 10, label: '사보타주 쿨타임', unit: '초', hint: '위기 사보타주 두 개가 함께 쓰는 마피아팀 공용 쿨타임' },
  sabotageInitialCooldown: { type: 'int', default: 30, min: 0, max: 120, step: 5, label: '첫 사보타주 대기', unit: '초', hint: '게임 시작 직후 위기 사보타주를 쓸 수 있을 때까지' },
  missionWinPercent: { type: 'int', default: 100, min: 50, max: 100, step: 10, label: '미션 승리 조건', unit: '%', hint: '전체 미션 중 이만큼 끝내면 시민 승리 · 미션 진행 바도 이 목표 기준으로 차요' },
  discussTime: { type: 'int', default: 45, min: 0, max: 180, step: 15, label: '토론 시간', unit: '초', hint: '0 = 바로 투표' },
  voteTime: { type: 'int', default: 30, min: 15, max: 120, step: 15, label: '투표 시간', unit: '초' },
  revealRoleOnEject: { type: 'bool', default: true, label: '추방 시 마피아 여부 공개', hint: '마피아였는지 + 남은 마피아 수' },
  showBodyRoom: { type: 'bool', default: true, label: '시체 발견 장소 표시', hint: '신고 회의 때 방 이름' },
  anonymousVotes: { type: 'bool', default: false, label: '익명 투표', hint: '결과에 득표 수만' },
  roleDetail: { type: 'bool', default: false, label: '직업 세부 설정', hint: '끄면 자리마다 그 팀 특수 직업이 무작위로 나와요(겹치지 않게) · 켜면 직업마다 인원을 정해요' },
  roleGoose: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '캐나다 거위', unit: '명', hint: '죽으면 죽인 사람이 즉시 신고' },
  roleMechanic: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '기계공', unit: '명', hint: '벤트 사용' },
  roleVigilante: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '보안관', unit: '명', hint: '쿨타임마다 킬 · 시민을 쏘면 나도 죽음' },
  roleDetective: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '탐정', unit: '명', hint: '이번 라운드에 죽였는지 조사' },
  roleStalker: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '스토커', unit: '명', hint: '찍은 사람을 화살표로 계속 추적' },
  roleSniper: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '저격수', unit: '명', hint: '투표 중 직업을 맞혀 저격(2발)' },
  roleGunner: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '총잡이', unit: '명', hint: '먼 거리 원격 킬 · 쿨타임 2배' },
  rolePlague: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '역병의사', unit: '명', hint: '킬 1번 · 시체 감염' },
  roleBomber: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '폭탄마', unit: '명', hint: '킬 대신 폭탄 · 넘길 수 있음' },
  roleUndertaker: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '장의사', unit: '명', hint: '시체 조사 · 가장 먼 시체 추적' },
  rolePolitician: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '정치인', unit: '명', hint: '추방되지 않음 · 한 표가 두 표' },
  roleMedium: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '영매사', unit: '명', hint: '유령 수·위치 확인' },
  roleSpy: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '스파이', unit: '명', hint: '가짜 미션을 다 하면 골드건' },
  roleDisciplinarian: { type: 'int', default: 0, min: 0, max: 3, step: 1, label: '군기반장', unit: '명', hint: '킬 + 회의 음소거' },
  rolePsycho: { type: 'int', default: 0, min: 0, max: 1, step: 1, label: '사이코패스', unit: '명', hint: '투표로 추방되면 단독 승리' },
  rolePsychoSocio: { type: 'bool', default: false, seats: 2, replaces: 'rolePsycho', label: '사이코소시오패스', hint: '둘 중 상대를 먼저 죽인 쪽이 사이코패스 · 켜면 사이코패스 대신' },
  roleWhistle: { type: 'int', default: 0, min: 0, max: 2, step: 1, label: '휘슬블로어', unit: '명', hint: '휘슬 건 사람에게 내 범인 공개' },
  roleAop: { type: 'int', default: 0, min: 0, max: 1, step: 1, label: '아옵', unit: '명', hint: '사람을 통째로 삼킴 · 혼자 남으면 승리' },
  loversPairs: { type: 'int', default: 0, min: 0, max: 1, step: 1, label: '연인', unit: '쌍', hint: '함께 죽고, 둘 다 마지막 3명 안이면 연인 승리' },
  killInitialCooldown: {
    type: 'int', default: 15, min: 0, max: 60, step: 5, label: '첫 킬 대기', unit: '초',
    hint: '게임 시작 직후',
  },
  ghostSeesRoles: { type: 'bool', default: false, label: '유령에게 직업 공개', hint: '죽은 사람이 모든 직업을 봄' },
  allowSpectate: { type: 'bool', default: true, label: '관전 허용', hint: '게임 중 방 목록에서 구경 가능' },
  mafiaWinMode: {
    type: 'enum', default: MAFIA_WIN_MODE.PARITY, label: '마피아 승리 조건',
    options: [
      { value: MAFIA_WIN_MODE.PARITY, label: '동수 이상' },
      { value: MAFIA_WIN_MODE.WIPEOUT, label: '시민 전멸' },
    ],
  },
});

/** 대기실 설정 패널의 그룹(탭) 구성 */
export const SETTINGS_GROUPS = Object.freeze([
  { id: 'flow', label: '진행', keys: ['map', 'maxPlayers', 'missionsPerPlayer', 'missionWinPercent', 'missionBarMode', 'ghostSeesRoles', 'allowSpectate'] },
  {
    id: 'roles', label: '직업', keys: ['mafiaCount', 'rolePsycho', 'rolePsychoSocio', 'roleAop', 'loversPairs', 'roleDetail', 'roleGunner', 'rolePlague', 'roleSpy', 'roleDisciplinarian', 'roleBomber', 'roleSniper', 'roleGoose', 'roleMechanic', 'roleVigilante', 'roleUndertaker', 'rolePolitician', 'roleMedium', 'roleWhistle', 'roleDetective', 'roleStalker'],
    // 탭 안 소제목. 기본 = 마피아 수·중립·연인만, 나머지 직업은 자리마다 같은 확률(randomRoleCounts).
    // detail: true인 칸은 '직업 세부 설정'(roleDetail)을 켰을 때만 보인다 — 팀 특수 직업을 채우고 남은 자리는 일반 마피아 / 일반 시민
    sections: [
      { label: '기본', team: 'mafia', keys: ['mafiaCount'], note: ' ' },
      { label: '중립', team: 'neutral', keys: ['rolePsycho', 'rolePsychoSocio', 'roleAop'], note: '시민팀 자리에서 뽑아요' },
      { label: '특수', team: 'lovers', keys: ['loversPairs'], note: '직업과 따로 붙는 관계' },
      { label: '세부', team: 'detail', keys: ['roleDetail'] },
      { label: '마피아팀', team: 'mafia', detail: true, keys: ['roleGunner', 'rolePlague', 'roleSpy', 'roleDisciplinarian', 'roleBomber', 'roleSniper'], note: '나머지 자리는 일반 마피아' },
      { label: '시민팀', team: 'citizen', detail: true, keys: ['roleGoose', 'roleMechanic', 'roleVigilante', 'roleUndertaker', 'rolePolitician', 'roleMedium', 'roleWhistle', 'roleDetective', 'roleStalker'], note: '나머지 자리는 일반 시민' },
    ],
  },
  { id: 'mafia', label: '마피아', keys: ['killCooldown', 'killInitialCooldown', 'killRange', 'mafiaWinMode', 'sabotageTime', 'sabotageCooldown', 'sabotageInitialCooldown'] },
  { id: 'sight', label: '시야·속도', keys: ['moveSpeed', 'visionCrew', 'visionMafia'] },
  { id: 'meeting', label: '회의', keys: ['emergencyPerPlayer', 'emergencyCooldown', 'emergencyInitialCooldown', 'discussTime', 'voteTime', 'revealRoleOnEject', 'showBodyRoom', 'anonymousVotes'] },
]);

/** 시민 미션 승리에 필요한 단계 수 — 설정 missionWinPercent(%) 기준, 최소 1 (서버 판정·클라 진행 바가 같이 쓴다) */
export function missionGoal(total, settings) {
  const pct = settings?.missionWinPercent ?? 100;
  return total > 0 ? Math.max(1, Math.min(total, Math.ceil((total * pct) / 100 - 1e-9))) : 0;
}

/** 미션 진행도가 승리 목표에 닿았나 */
export function missionsReached(progress, settings) {
  return !!progress && progress.total > 0 && progress.done >= missionGoal(progress.total, settings);
}

export const DEFAULT_SETTINGS = Object.freeze(
  Object.fromEntries(Object.entries(SETTINGS_SCHEMA).map(([k, s]) => [k, s.default])),
);

/** mafiaCount = 0(자동)일 때 인원별 마피아 수 */
export const AUTO_MAFIA_TABLE = Object.freeze([
  { upTo: 6, mafia: 1 },
  { upTo: 10, mafia: 2 },
  { upTo: 15, mafia: 3 },
]);

/* ───────────── 플레이어 색상 (오리지널 팔레트) ───────────── */

export const COLORS = Object.freeze([
  // 한 방 안에서는 같은 색을 못 고른다(lobby.setColor). 비슷해 보이는 색이 없도록 색상·밝기를 고르게 벌려 둔다
  // (test/colors.test.js가 모든 쌍의 색 차이를 검사한다)
  { id: 'crimson', name: '빨강', hex: '#e5484d' },
  { id: 'tangerine', name: '주황', hex: '#f76b15' },
  { id: 'amber', name: '노랑', hex: '#ffd23f' },
  { id: 'lime', name: '연두', hex: '#a6e22e' },
  { id: 'jade', name: '초록', hex: '#1f8a3d' },
  { id: 'sky', name: '하늘', hex: '#6fd6f5' },
  { id: 'cobalt', name: '파랑', hex: '#3e63dd' },
  { id: 'navy', name: '남색', hex: '#1d2a6b' },
  { id: 'violet', name: '보라', hex: '#8e4ec6' },
  { id: 'pink', name: '분홍', hex: '#ff8fc8' },
  { id: 'maroon', name: '자주', hex: '#7a1f3d' },
  { id: 'cocoa', name: '갈색', hex: '#8a5a32' },
  { id: 'silver', name: '회색', hex: '#9aa3ab' },
  { id: 'graphite', name: '검정', hex: '#2b2f36' },
  { id: 'ivory', name: '흰색', hex: '#f4f1e8' },
]);
export const COLOR_IDS = Object.freeze(COLORS.map((c) => c.id));

/* ───────────── 에러 코드 ───────────── */

export const ERR = Object.freeze({
  BAD_MESSAGE: 'BAD_MESSAGE',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_NAME: 'INVALID_NAME',
  INVALID_CODE: 'INVALID_CODE',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  GAME_IN_PROGRESS: 'GAME_IN_PROGRESS',
  ALREADY_IN_ROOM: 'ALREADY_IN_ROOM',
  NOT_IN_ROOM: 'NOT_IN_ROOM',
  NOT_HOST: 'NOT_HOST',
  WRONG_PHASE: 'WRONG_PHASE',
  COLOR_TAKEN: 'COLOR_TAKEN',
  INVALID_COLOR: 'INVALID_COLOR',
  CHAT_TOO_FAST: 'CHAT_TOO_FAST',
  CHAT_MUTED: 'CHAT_MUTED',
  CHAT_INVALID: 'CHAT_INVALID',
  NOT_ENOUGH_PLAYERS: 'NOT_ENOUGH_PLAYERS',
  NOT_ALL_READY: 'NOT_ALL_READY',
  DEBUG_DISABLED: 'DEBUG_DISABLED',
  ACTION_DENIED: 'ACTION_DENIED',
  SERVER_FULL: 'SERVER_FULL',
  ROOM_LOCKED: 'ROOM_LOCKED',
  KICKED_BEFORE: 'KICKED_BEFORE',
  SPECTATE_DENIED: 'SPECTATE_DENIED',
});

export const ERR_MSG = Object.freeze({
  BAD_MESSAGE: '잘못된 요청이에요.',
  RATE_LIMITED: '요청이 너무 빨라요. 잠시 후 다시 시도해 주세요.',
  INVALID_NAME: `닉네임은 ${LIMITS.NAME_MIN}~${LIMITS.NAME_MAX}자로 입력해 주세요.`,
  INVALID_CODE: `방 코드는 영문 대문자 ${LIMITS.ROOM_CODE_LENGTH}자리예요.`,
  ROOM_NOT_FOUND: '그 코드의 방을 찾을 수 없어요.',
  ROOM_FULL: '방이 가득 찼어요.',
  GAME_IN_PROGRESS: '게임이 진행 중이에요. 끝나면 들어올 수 있어요.',
  ALREADY_IN_ROOM: '이미 방에 들어가 있어요.',
  NOT_IN_ROOM: '방에 들어가 있지 않아요.',
  NOT_HOST: '방장만 할 수 있어요.',
  WRONG_PHASE: '지금은 할 수 없는 행동이에요.',
  COLOR_TAKEN: '다른 사람이 이미 고른 색이에요.',
  INVALID_COLOR: '없는 색이에요.',
  CHAT_TOO_FAST: '채팅은 1초에 한 번만 보낼 수 있어요.',
  CHAT_MUTED: '이번 회의에서는 말할 수 없어요.',
  CHAT_INVALID: `채팅은 1~${LIMITS.CHAT_MAX}자로 보내 주세요.`,
  NOT_ENOUGH_PLAYERS: `최소 ${LIMITS.MIN_PLAYERS}명이 모여야 시작할 수 있어요.`,
  NOT_ALL_READY: '모든 참가자가 준비해야 시작할 수 있어요.',
  DEBUG_DISABLED: '디버그 기능은 개발 모드에서만 쓸 수 있어요.',
  ACTION_DENIED: '지금은 그 행동을 할 수 없어요.',
  SERVER_FULL: '지금은 방이 너무 많아요. 잠시 후 다시 시도해 주세요.',
  ROOM_LOCKED: '방장이 방을 잠갔어요.',
  KICKED_BEFORE: '이 방에서 강퇴되어 다시 들어갈 수 없어요.',
  SPECTATE_DENIED: '지금은 이 방을 관전할 수 없어요.',
});

/** 재접속 실패 안내 */
export const RESUME_FAIL_MSG = Object.freeze({
  expired: '연결이 너무 오래 끊겨 게임에서 나가게 됐어요.',
  roomGone: '방이 사라졌어요. 서버가 다시 시작됐거나 모두 나갔어요.',
  kicked: '방장이 강퇴했어요.',
});

/** 디버그 패널 동작 (개발 모드 전용) */
export const DEBUG_ACTION = Object.freeze({
  CALL_EMERGENCY: 'callEmergency', // 긴급 버튼 (쿨타임 검사함)
  REPORT_BODY: 'reportBody', // 모의 시체 신고 (쿨타임 무시, 거리 무시)
  NEXT_PHASE: 'nextPhase', // 현재 페이즈 타이머를 즉시 만료
  WIN_MAFIA: 'winMafia',
  WIN_CITIZEN: 'winCitizen',
});

/** 인원 n명일 때 허용되는 최대 마피아 수 (항상 전체의 절반 미만) */
export function maxMafiaFor(n) {
  return Math.max(1, Math.floor((n - 1) / 2));
}

/** 실제 게임에 쓸 마피아 수. setting = 0이면 자동(AUTO_MAFIA_TABLE). 서버 배정과 대기실 표시가 같은 함수를 쓴다 */
export function resolveMafiaCount(playerCount, setting = 0) {
  let wanted = setting;
  if (!wanted) {
    const row = AUTO_MAFIA_TABLE.find((r) => playerCount <= r.upTo) ?? AUTO_MAFIA_TABLE.at(-1);
    wanted = row.mafia;
  }
  return Math.min(Math.max(1, wanted), maxMafiaFor(playerCount));
}
