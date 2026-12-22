// 로비 — 방 생성/입장/퇴장, 설정, 준비, 색상, 채팅, 게임 시작/복귀, 재접속(세션 토큰·유예), 강퇴/잠금.
// 네트워크를 모른다: client = { id, send(obj), close?(), ip? } 만 있으면 된다(테스트에서 가짜 client 사용).
//
// 플레이어 id = 처음 입장한 연결의 client.id. 재접속(resume)하면 새 연결의 client.id를 그 플레이어 id로 바꿔 끼운다
// (그래서 모든 핸들러가 client.id를 플레이어 id로 그대로 쓴다). 밀려난 옛 연결은 sessions에서 빠져 무시된다.
// 메시지의 "모양"은 net.js가 이미 검증했고, 여기서는 값의 범위·권한·페이즈를 검증한다.
import { randomInt, randomBytes } from 'node:crypto';
import {
  C2S, S2C, PHASE, ERR, ERR_MSG, LIMITS, COLOR_IDS, DEFAULT_SETTINGS, MEETING_CAUSE, DEBUG_ACTION, TIMING, RESUME_FAIL_MSG,
} from '../shared/constants.js';
import { publicList } from './systems/missions.js';
import { sanitizeSettings } from './settings.js';
import { Game } from './game.js';
import { getVisibleRoleInfo, getRole, serializeRole } from './roles/index.js';
import { emergencyRemainingMs } from './emergency.js';
import { WIN_REASON_LABEL } from './systems/winCheck.js';
import { discussSkipNeeded } from './systems/meeting.js';
import { markVisibleTo } from './systems/marks.js';
import { loverInfoFor } from './systems/lovers.js';
import { getMap, mapIdOf } from './map/index.js';
import { MAP_IDS } from '../shared/theme.js';
import { makeGrid } from '../shared/physics.js';
import { makePractice, practiceBotCount, practiceStartRole, changePracticeRole, resetPracticeBots, practiceSettings, PRACTICE_BOT_NAMES } from './practice.js';

const MEETING_PHASES = new Set([PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE, PHASE.MEETING_RESULT]);

/* ───────── 텍스트 정리 ───────── */

/** 제어문자·보이지 않는 문자 제거, 공백 정리. (HTML은 클라가 textContent로만 렌더 → 이스케이프 보장) */
export function cleanText(s) {
  return String(s).normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{C}]/gu, '').replace(/ {2,}/g, ' ').trim();
}

/** HTML 특수문자 이스케이프 (서버 로그/향후 HTML 출력용 유틸) */
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const len = (s) => [...s].length;

export function validateName(raw) {
  const name = cleanText(raw).replace(/[<>&"'`]/g, '');
  const n = len(name);
  return n >= LIMITS.NAME_MIN && n <= LIMITS.NAME_MAX ? name : null;
}

/** 방 안에서 닉네임이 겹치면 뒤에 숫자를 붙인다 (최대 길이 유지). */
export function dedupeName(name, takenNames) {
  if (!takenNames.has(name)) return name;
  for (let i = 2; ; i++) {
    const suffix = String(i);
    const base = [...name].slice(0, LIMITS.NAME_MAX - suffix.length).join('');
    const candidate = base + suffix;
    if (!takenNames.has(candidate)) return candidate;
  }
}

/* ───────── Room ───────── */

class Room {
  constructor(code) {
    this.code = code;
    this.hostId = null;
    /** @type {Map<string, {id,client,name,color,ready,token,lastChatAt}>} 입장 순서 유지 */
    this.players = new Map();
    this.settings = { ...DEFAULT_SETTINGS };
    this.game = null;
    this.chat = [];
    this.chatSeq = 0;
    this.meetingChat = []; // 이번 회의 채팅 [{msg, channel}] — 재접속 fullState용 (회의마다 비움)
    this.ghostChat = []; // 유령 채팅(게임 내내 이어짐) — 재접속 fullState용 (게임마다 비움)
    this.locked = false; // 방장이 잠그면 신규 입장 불가
    this.kickedDevices = new Set(); // 강퇴된 기기 id (create/join의 token 필드) — 이 방 재입장 불가
    this.lastActive = 0; // 유휴 방 정리용
    this.graceTimers = new Map(); // playerId → 재접속 유예 타이머
    this.errors = 0; // 처리 중 예외 누적 (계속 터지면 방 정리)
    this.practice = false; // 체험 모드 방(server/practice.js): 목록에 없음·입장 불가·봇·승패 없음
    /** 관전하는 사람(플레이어 아님 — 입력·채팅·능력 없음, 직업 정보 없음) @type {Map<string, {id, client}>} */
    this.spectators = new Map();
  }

  get phase() {
    return this.game ? this.game.phase : PHASE.LOBBY;
  }

  takenColors(exceptId) {
    return new Set([...this.players.values()].filter((p) => p.id !== exceptId).map((p) => p.color));
  }

  firstFreeColor() {
    const taken = this.takenColors();
    return COLOR_IDS.find((c) => !taken.has(c)) ?? COLOR_IDS[0];
  }
}

const LEAVE_TEXT = {
  left: ['떠났습니다', '떠나'],
  kicked: ['강퇴되었습니다', '강퇴되어'],
  expired: ['연결이 끊겨 나갔습니다', '연결이 끊겨 나가'],
};

/** 연결이 끊긴 플레이어 자리의 송신 대상 — 보내는 메시지는 버린다(복귀하면 fullState로 다시 받는다) */
function offlineClient(id) {
  return { id, offline: true, send() {} };
}

/* ───────── Lobby ───────── */

export class Lobby {
  /**
   * @param {{ dev?: boolean, clock?: object, rand?: Function, log?: object }} opts
   */
  constructor(opts = {}) {
    this.dev = opts.dev ?? false;
    this.timeScale = opts.timeScale ?? 1; // 개발용 시간 배속 (MAFIA_TIME_SCALE)
    this.clock = opts.clock ?? {};
    this.now = this.clock.now ?? Date.now;
    this.rand = opts.rand; // 직업 배정용(테스트 주입)
    this.log = opts.log ?? console;
    this._setTimeout = this.clock.setTimeout ?? setTimeout;
    this._clearTimeout = this.clock.clearTimeout ?? clearTimeout;
    this.maxRooms = opts.maxRooms ?? LIMITS.MAX_ROOMS;
    this.version = opts.version ?? 'dev';
    this.accounts = opts.accounts ?? null; // 선택: 계정 저장소(server/accounts.js) — 통계·칭호
    /** @type {Map<string, Room>} */
    this.rooms = new Map();
    /** 연결별 세션 (key = client.id = 플레이어 id). 밀려난 옛 연결은 여기 없다 @type {Map<string, { client, roomCode: string|null }>} */
    this.sessions = new Map();
    /** 재접속 토큰 → 플레이어 @type {Map<string, { roomCode: string, playerId: string }>} */
    this.tokens = new Map();
    /** 더 이상 쓸 수 없는 토큰 → 실패 사유 (최근 것만 보관) */
    this.deadTokens = new Map();
    /** IP별 없는 방 코드 입장 시도 { start, n } (코드 대입 방지) */
    this.joinFails = new Map();

    this.handlers = {
      [C2S.CREATE_ROOM]: this.createRoom,
      [C2S.JOIN_ROOM]: this.joinRoom,
      [C2S.LEAVE_ROOM]: this.leaveRoom,
      [C2S.SET_SETTINGS]: this.setSettings,
      [C2S.SET_READY]: this.setReady,
      [C2S.SET_COLOR]: this.setColor,
      [C2S.CHAT]: this.chat,
      [C2S.START_GAME]: this.startGame,
      [C2S.BACK_TO_LOBBY]: this.backToLobby,
      [C2S.DEBUG]: this.debug,
      [C2S.INPUT]: this.input,
      [C2S.USE_ABILITY]: this.useAbility,
      [C2S.BOMB_PASS]: this.bombPass,
      [C2S.MISSION_START]: this.missionStart,
      [C2S.MISSION_SUBMIT]: this.missionSubmit,
      [C2S.MISSION_CANCEL]: this.missionCancel,
      [C2S.REPORT]: this.report,
      [C2S.EMERGENCY]: this.emergency,
      [C2S.VOTE]: this.vote,
      [C2S.SKIP_DISCUSS]: this.skipDiscuss,
      [C2S.VENT]: this.vent,
      [C2S.SABOTAGE]: this.sabotage,
      [C2S.RESUME]: this.resume,
      [C2S.PING]: this.ping,
      [C2S.KICK]: this.kick,
      [C2S.TRANSFER_HOST]: this.transferHost,
      [C2S.SET_LOCK]: this.setLock,
      [C2S.CREATE_PRACTICE]: this.createPractice,
      [C2S.PRACTICE_ROLE]: this.practiceRole,
      [C2S.PRACTICE_RESET]: this.practiceReset,
      [C2S.SPECTATE]: this.spectate,
    };
  }

  /* ───── 연결 ───── */

  connect(client) {
    this.sessions.set(client.id, { client, roomCode: null });
    client.send({ t: S2C.WELCOME, dev: this.dev, serverNow: this.now(), serverVersion: this.version });
  }

  /** 지금 이 연결이 그 플레이어의 현재 연결인가 (재접속으로 밀려난 옛 연결이면 false) */
  isCurrent(client) {
    return this.sessions.get(client.id)?.client === client;
  }

  /**
   * 연결이 끊김. 방에 있었다면 바로 내보내지 않고 "연결 끊김" 상태로 유예(대기실 60초, 게임 중 45초)를 준다.
   * 유예 안에 같은 토큰으로 resume하면 그대로 복귀, 넘기면 기존 퇴장 처리.
   */
  disconnect(client) {
    if (!this.isCurrent(client)) return; // 밀려난 옛 연결
    this.stopSpectating(client); // 관전은 유예 없이 끝(다시 연결되면 클라가 다시 관전을 청한다)
    const room = this.roomOf(client);
    this.sessions.delete(client.id);
    if (!room) return;
    const p = room.players.get(client.id);
    if (!p) return;
    p.client = offlineClient(p.id);
    p.offline = true;
    room.game?.setConnected(p.id, false);
    this.presence(room, p, 'left');
    const graceMs = [PHASE.LOBBY, PHASE.GAME_OVER].includes(room.phase) ? TIMING.GRACE_LOBBY_MS : TIMING.GRACE_GAME_MS;
    this.clearGrace(room, p.id);
    room.graceTimers.set(p.id, this._setTimeout(() => {
      room.graceTimers.delete(p.id);
      try { this.expireGrace(room, p.id); } catch (e) { this.log.error?.('[lobby] 유예 만료 처리 오류', e); }
    }, graceMs));
    if (room.phase === PHASE.LOBBY) this.sendRoomState(room); // 대기실에서만 "연결 끊김" 표시 (게임 중엔 정보 누출 방지로 표시 안 함)
    this.log.info?.('[lobby] 연결 끊김 유예 시작', { room: room.code, graceMs });
  }

  clearGrace(room, playerId) {
    const h = room.graceTimers.get(playerId);
    if (h !== undefined) this._clearTimeout(h);
    room.graceTimers.delete(playerId);
  }

  /** 유예 초과: 기존 퇴장 처리(제거 · 미완료 미션 total 감소 · checkGameEnd · 방장 위임 · 빈 방 정리) */
  expireGrace(room, playerId) {
    if (this.rooms.get(room.code) !== room) return;
    const p = room.players.get(playerId);
    if (!p || !p.offline) return;
    this.removeFromRoom(room, playerId, { reason: 'expired' });
  }

  /** net.js가 모양 검증을 마친 메시지를 넘긴다. */
  handle(client, msg) {
    if (!this.sessions.has(client.id)) this.sessions.set(client.id, { client, roomCode: null }); // connect 없이 온 테스트 클라
    if (!this.isCurrent(client)) return false; // 재접속으로 밀려난 옛 연결의 메시지는 무시
    const h = this.handlers[msg.t];
    if (!h) return this.error(client, ERR.BAD_MESSAGE);
    const room = this.roomOf(client);
    if (room && msg.t !== C2S.INPUT && msg.t !== C2S.PING) room.lastActive = this.now();
    try {
      return h.call(this, client, msg);
    } catch (e) {
      this.log.error?.('[lobby] 처리 중 오류', { type: msg.t, room: room?.code }, e);
      this.error(client, ERR.BAD_MESSAGE);
      // 같은 방에서 예외가 계속되면 그 방만 정리한다 (다른 방·프로세스는 계속)
      if (room && ++room.errors >= 5) this.closeRoom(room, 'error');
      return false;
    }
  }

  /* ───── 재접속 ───── */

  issueToken(room, playerId) {
    for (const [tok, v] of this.tokens) if (v.playerId === playerId) this.tokens.delete(tok);
    const token = randomBytes(16).toString('hex'); // 128bit 암호학적 난수
    this.tokens.set(token, { roomCode: room.code, playerId });
    return token;
  }

  killTokensOf(playerId, reason) {
    for (const [tok, v] of this.tokens) {
      if (v.playerId !== playerId) continue;
      this.tokens.delete(tok);
      this.deadTokens.set(tok, reason);
    }
    while (this.deadTokens.size > 5000) this.deadTokens.delete(this.deadTokens.keys().next().value);
  }

  /** resume {token}: 같은 플레이어로 복귀. 이미 연결된 곳이 있으면 새 연결이 인수하고 옛 연결엔 replaced */
  resume(client, msg) {
    const fail = (reason) => { client.send({ t: S2C.RESUME_FAILED, reason, msg: RESUME_FAIL_MSG[reason] }); return false; };
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    this.stopSpectating(client);
    const token = typeof msg.token === 'string' ? msg.token : '';
    const entry = this.tokens.get(token);
    if (!entry) return fail(this.deadTokens.get(token) ?? 'expired');
    const room = this.rooms.get(entry.roomCode);
    if (!room) { this.tokens.delete(token); return fail('roomGone'); }
    const p = room.players.get(entry.playerId);
    if (!p) { this.tokens.delete(token); return fail('expired'); }

    // 이전 연결이 살아 있으면 밀어낸다
    const old = this.sessions.get(p.id);
    if (old && old.client !== client) {
      old.client.send({ t: S2C.REPLACED });
      try { old.client.close?.(4001, 'replaced'); } catch { /* 이미 닫힘 */ }
    }
    this.sessions.delete(client.id);
    client.id = p.id;
    this.sessions.set(p.id, { client, roomCode: room.code });
    p.client = client;
    p.offline = false;
    this.clearGrace(room, p.id);
    room.game?.setConnected(p.id, true);
    this.presence(room, p, 'back');
    room.lastActive = this.now();
    client.send(this.buildFullState(room, p.id));
    if (room.phase === PHASE.LOBBY) this.sendRoomState(room);
    this.log.info?.('[lobby] 재접속', { room: room.code, phase: room.phase });
    return true;
  }

  /**
   * fullState — 어느 페이즈에서든 화면을 다시 그릴 수 있는 전부(멱등). 직업 정보는 전부 getVisibleRoleInfo 경유.
   */
  buildFullState(room, playerId) {
    const game = room.game;
    const gp = game?.getPlayer(playerId) ?? null;
    const out = {
      t: S2C.RESUMED,
      serverNow: this.now(),
      serverVersion: this.version,
      room: this.buildRoomState(room, playerId),
      settings: room.settings,
      chat: room.chat,
      phase: {
        phase: room.phase,
        endsAt: game?.timer.endsAt ?? null,
        emergencyReadyAt: game?.emergency?.readyAt ?? null,
        round: game?.round ?? 0,
      },
    };
    if (!game || !gp) return out;
    out.role = this.roleRevealFor(game, gp);
    out.missions = publicList(gp);
    out.alive = gp.alive;
    if (!gp.alive) out.ghostChat = room.ghostChat.slice(-LIMITS.MEETING_CHAT_KEEP); // 유령 채팅 기록
    const bg = game.bellyGroup(playerId);
    if (bg) out.bellyChat = (game.bellyChat.get(bg.eaterId) ?? []).slice(-LIMITS.MEETING_CHAT_KEEP);
    const lover = loverInfoFor(game, gp);
    if (lover) out.lover = lover;
    if (game.phase === PHASE.PLAYING) out.snapshot = game.buildSnapshot(gp);
    if (game.meeting && [PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE, PHASE.MEETING_RESULT].includes(game.phase)) {
      const m = game.meeting;
      out.meeting = {
        start: this.meetingStartFor(room, game, gp),
        votedIds: [...m.votes.keys()],
        myVote: m.votes.get(playerId) ?? null,
        skipIds: [...(m.skipDiscuss ?? [])],
        skipNeeded: discussSkipNeeded(game),
        chat: room.meetingChat.filter((c) => c.channel === 'alive' || !gp.alive).slice(-LIMITS.MEETING_CHAT_KEEP).map((c) => c.msg),
        result: game.phase === PHASE.MEETING_RESULT ? game.lastMeetingResult : null,
        ...(m.whistle?.toId === playerId ? { whistle: { killerId: m.whistle.killerId, victimId: m.whistle.victimId } } : {}),
      };
    }
    if (game.phase === PHASE.GAME_OVER && game.result) out.gameOver = this.buildGameOver(room, game, game.result);
    return out;
  }

  ping(client, msg) {
    client.send({ t: S2C.PONG, c: msg.c, serverNow: this.now() });
    return true;
  }

  /* ───── 방 정리 · 유휴 ───── */

  /** 방 전체 정리 (오류·유휴). 남은 사람에게 이유를 알리고 토큰을 무효화 */
  closeRoom(room, reason) {
    const msg = reason === 'error' ? '오류가 발생해 게임을 종료했어요.' : '오래 아무 활동이 없어 방을 정리했어요.';
    for (const p of room.players.values()) {
      p.client.send({ t: S2C.ROOM_CLOSED, reason, msg });
      const sess = this.sessions.get(p.id);
      if (sess?.client === p.client) sess.roomCode = null;
      this.killTokensOf(p.id, 'roomGone');
    }
    for (const id of [...room.graceTimers.keys()]) this.clearGrace(room, id);
    room.players.clear();
    this.deleteRoom(room);
    this.log.warn?.('[lobby] 방 정리', { room: room.code, reason });
  }

  /** 주기 점검: 대기실/결과 화면에서 30분 넘게 활동이 없는 방 정리 */
  housekeep() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      if (![PHASE.LOBBY, PHASE.GAME_OVER].includes(room.phase)) continue;
      if (now - room.lastActive > TIMING.ROOM_IDLE_MS) this.closeRoom(room, 'idle');
    }
    for (const [ip, f] of this.joinFails) if (now - f.start > 60000) this.joinFails.delete(ip);
  }

  stats() {
    let players = 0, offline = 0, playing = 0;
    for (const r of this.rooms.values()) {
      players += r.players.size;
      for (const p of r.players.values()) if (p.offline) offline += 1;
      if (r.game) playing += 1;
    }
    return { rooms: this.rooms.size, roomsInGame: playing, players, offline, connections: this.sessions.size };
  }

  /* ───── 유틸 ───── */

  error(client, code, msg) {
    client.send({ t: S2C.ERROR, code, msg: msg ?? ERR_MSG[code] ?? '오류가 발생했어요.' });
    return false;
  }

  roomOf(client) {
    const code = this.sessions.get(client.id)?.roomCode;
    return code ? this.rooms.get(code) ?? null : null;
  }

  /** 방에 있어야 하는 요청의 공통 검증 */
  requireRoom(client, { host = false, phase = null } = {}) {
    const room = this.roomOf(client);
    if (!room) return this.error(client, ERR.NOT_IN_ROOM) && null;
    if (host && room.hostId !== client.id) return this.error(client, ERR.NOT_HOST) && null;
    if (phase && room.phase !== phase) return this.error(client, ERR.WRONG_PHASE) && null;
    return room;
  }

  generateCode() {
    const { ROOM_CODE_CHARS: chars, ROOM_CODE_LENGTH: n } = LIMITS;
    for (let tries = 0; tries < 1000; tries++) {
      let code = '';
      for (let i = 0; i < n; i++) code += chars[randomInt(chars.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('방 코드를 만들 수 없음');
  }

  /* ───── 상태 전송 (직업 정보는 반드시 getVisibleRoleInfo 경유) ───── */

  buildRoomState(room, viewerId, { spectator = false } = {}) {
    const game = room.game;
    const revealAll = room.phase === PHASE.GAME_OVER;
    const viewerG = spectator ? null : game?.getPlayer(viewerId) ?? null; // 관전자: 직업은 결과 화면에서만(revealAll)
    const opts = { revealAll, settings: game?.settings };
    // 생사 정보는 유령(죽은 사람)·관전자와 게임 종료 화면에만 보낸다 — 살아있는 사람은 시체를 직접 봐야만 안다
    const seesAlive = revealAll || spectator || viewerG?.alive === false;
    return {
      t: S2C.ROOM_STATE,
      code: room.code,
      you: spectator ? null : viewerId,
      ...(spectator ? { spectator: true } : {}),
      hostId: room.hostId,
      phase: room.phase,
      locked: room.locked,
      ...(room.practice ? { practice: true } : {}),
      settings: room.settings,
      players: [...room.players.values()].map((p) => {
        const gp = game?.getPlayer(p.id) ?? null;
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          ready: p.ready,
          isHost: p.id === room.hostId,
          inGame: !!gp,
          offline: room.phase === PHASE.LOBBY && p.offline ? true : undefined, // 대기실에서만 표시 (게임 중엔 정보 누출 방지)
          role: gp ? getVisibleRoleInfo(viewerG, gp, opts) : null,
          alive: gp && seesAlive ? gp.alive : undefined,
          title: room.phase === PHASE.LOBBY ? this.accounts?.titleOf(p.accountId) ?? undefined : undefined, // 칭호는 게임 밖(대기실)에서만
        };
      }),
    };
  }

  sendRoomState(room, filter = null) {
    for (const p of room.players.values()) {
      if (filter && !filter(p)) continue;
      p.client.send(this.buildRoomState(room, p.id));
    }
    if (room.spectators.size) {
      const msg = this.buildRoomState(room, null, { spectator: true });
      for (const sp of room.spectators.values()) sp.client.send(msg);
    }
  }

  /** 모두에게(공개 정보만 — 관전자도 받는다) */
  broadcast(room, msg) {
    for (const p of room.players.values()) p.client.send(msg);
    for (const sp of room.spectators.values()) sp.client.send(msg);
  }

  pushChat(room, entry) {
    const msg = { id: ++room.chatSeq, at: this.now(), ...entry };
    room.chat.push(msg);
    if (room.chat.length > LIMITS.CHAT_HISTORY) room.chat.shift();
    this.broadcast(room, { t: S2C.CHAT_MSG, messages: [msg] });
  }

  systemChat(room, text) {
    this.pushChat(room, { system: true, text });
  }

  /**
   * 타이틀 화면의 "열린 방" 목록 (GET /api/rooms). 방 코드·방장 이름·인원·상태만 — 직업/게임 정보 없음.
   * 대기 중인 방을 먼저, 그다음 게임 중인 방(입장 불가 표시용).
   */
  listOpenRooms() {
    const out = [];
    for (const room of this.rooms.values()) {
      if (!room.players.size || room.practice) continue; // 체험 방은 목록에 없다
      const host = room.players.get(room.hostId);
      out.push({
        code: room.code,
        host: host?.name ?? '',
        players: room.players.size,
        max: room.settings.maxPlayers,
        joinable: room.phase === PHASE.LOBBY && !room.locked && room.players.size < room.settings.maxPlayers,
        locked: room.locked,
        playing: room.phase !== PHASE.LOBBY,
        spectatable: this.canSpectate(room), // 게임 중 + 관전 허용 + 자리 있음
      });
    }
    out.sort((a, b) => Number(b.joinable) - Number(a.joinable) || b.players - a.players);
    return out.slice(0, 30);
  }

  /* ───── 방 생성/입장/퇴장 ───── */

  createRoom(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    this.stopSpectating(client);
    const name = validateName(msg.name);
    if (!name) return this.error(client, ERR.INVALID_NAME);
    if (this.rooms.size >= this.maxRooms) return this.error(client, ERR.SERVER_FULL);
    const room = new Room(this.generateCode());
    room.lastActive = this.now();
    this.rooms.set(room.code, room);
    this.addPlayer(room, client, name, msg.token, msg.account);
    this.log.info?.('[lobby] 방 생성', { room: room.code, rooms: this.rooms.size });
    return room;
  }

  /**
   * 체험 모드: 혼자 방을 만들고 봇을 세운 뒤 대기실 없이 바로 시작(ROLE_REVEAL → PLAYING). 처음 직업은 시민.
   * 봇은 연결 끊긴 자리와 같다(offlineClient) — 유예 타이머가 없어 사라지지 않는다.
   */
  createPractice(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    this.stopSpectating(client);
    const name = validateName(msg.name);
    if (!name) return this.error(client, ERR.INVALID_NAME);
    if (this.rooms.size >= this.maxRooms) return this.error(client, ERR.SERVER_FULL);
    const room = new Room(this.generateCode());
    room.practice = true;
    room.locked = true;
    room.settings = practiceSettings(room.settings, typeof msg.map === 'string' && MAP_IDS.includes(msg.map) ? msg.map : undefined);
    room.lastActive = this.now();
    this.rooms.set(room.code, room);
    this.addPlayer(room, client, name, msg.token, msg.account, { quiet: true });
    const map = getMap(mapIdOf(room.settings));
    const n = practiceBotCount(map, makeGrid(map));
    for (let i = 0; i < n; i++) {
      const id = `bot-${room.code}-${i + 1}`;
      room.players.set(id, {
        id, client: offlineClient(id), name: PRACTICE_BOT_NAMES[i] ?? `더미 ${i + 1}`, color: room.firstFreeColor(),
        ready: true, device: null, offline: false, bot: true, lastChatAt: -Infinity, accountId: null,
      });
    }
    this.startPracticeGame(room);
    this.log.info?.('[lobby] 체험 방 생성', { room: room.code, bots: n });
    return room;
  }

  /** 체험 방에 새 판: 곧바로 ROLE_REVEAL(대기실 없음), 모두 시작 직업. "다시 체험"도 여기로 */
  startPracticeGame(room) {
    room.game?.dispose();
    const startRole = practiceStartRole();
    room.ghostChat = [];
    room.meetingChat = [];
    const game = new Game({
      players: [...room.players.values()].map(({ id, name: nm, color, bot }) => ({ id, name: nm, color, bot })),
      settings: room.settings,
      clock: this.clock,
      rand: this.rand,
      log: this.log,
      timeScale: this.timeScale,
      practice: makePractice,
      fixedRoles: new Map([...room.players.keys()].map((id) => [id, startRole])),
    });
    room.game = game;
    this.bindGame(room, game);
    game.start();
    return game;
  }

  /** 체험 모드 방의 PLAYING 중인 게임 (아니면 null + 에러) */
  practiceGame(client) {
    const room = this.roomOf(client);
    if (!room?.practice || !room.game) return this.error(client, ERR.WRONG_PHASE) && null;
    if (room.phase !== PHASE.PLAYING) return this.error(client, ERR.WRONG_PHASE) && null;
    return room;
  }

  /** 체험 모드: 내 직업 바꾸기 → 직업 공개를 다시(replay:'role') */
  practiceRole(client, msg) {
    const room = this.practiceGame(client);
    if (!room) return false;
    const r = changePracticeRole(room.game, client.id, msg.roleId);
    if (!r.ok) return this.error(client, ERR.ACTION_DENIED);
    const me = room.game.getPlayer(client.id);
    client.send({ ...this.roleRevealFor(room.game, me), replay: 'role' });
    this.sendRoomState(room);
    return true;
  }

  /** 체험 모드: 봇 되살리기 → 직업 공개 연출만 다시(replay:'reset') */
  practiceReset(client) {
    const room = this.practiceGame(client);
    if (!room) return false;
    resetPracticeBots(room.game);
    const me = room.game.getPlayer(client.id);
    client.send({ ...this.roleRevealFor(room.game, me), replay: 'reset' });
    this.sendRoomState(room);
    return true;
  }

  joinRoom(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    this.stopSpectating(client);
    const name = validateName(msg.name);
    if (!name) return this.error(client, ERR.INVALID_NAME);
    const code = String(msg.code).trim().toUpperCase();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) return this.error(client, ERR.INVALID_CODE);
    if (this.joinBlocked(client)) return this.error(client, ERR.RATE_LIMITED);
    const room = this.rooms.get(code);
    if (!room || room.practice) { this.noteJoinFail(client); return this.error(client, ERR.ROOM_NOT_FOUND); }
    if (typeof msg.token === 'string' && room.kickedDevices.has(msg.token)) return this.error(client, ERR.KICKED_BEFORE);
    if (room.phase !== PHASE.LOBBY) return this.error(client, ERR.GAME_IN_PROGRESS);
    if (room.locked) return this.error(client, ERR.ROOM_LOCKED);
    if (room.players.size >= room.settings.maxPlayers) return this.error(client, ERR.ROOM_FULL);
    this.addPlayer(room, client, name, msg.token, msg.account);
    return room;
  }

  /* ───── 관전 ───── */

  /** 관전 가능한 방: 게임 중(대기실 아님) · 체험 방 아님 · 방장이 관전을 허용 · 자리 있음 */
  canSpectate(room) {
    return !!room.game && room.phase !== PHASE.LOBBY && !room.practice && room.settings.allowSpectate !== false
      && room.spectators.size < LIMITS.MAX_SPECTATORS;
  }

  /**
   * spectate {code}: 게임 중인 방을 구경한다. 플레이어가 아니라서 입력·채팅·능력·투표가 없고(roomOf가 null),
   * 받는 것은 공개 정보(페이즈·회의 진행·결과)와 직업 없는 유령 시점 스냅샷·회의 카드뿐이다.
   */
  spectate(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    this.stopSpectating(client);
    const code = String(msg.code).trim().toUpperCase();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) return this.error(client, ERR.INVALID_CODE);
    if (this.joinBlocked(client)) return this.error(client, ERR.RATE_LIMITED);
    const room = this.rooms.get(code);
    if (!room || room.practice) { this.noteJoinFail(client); return this.error(client, ERR.ROOM_NOT_FOUND); }
    if (!this.canSpectate(room)) return this.error(client, ERR.SPECTATE_DENIED);
    room.spectators.set(client.id, { id: client.id, client });
    this.sessions.get(client.id).spectating = room.code;
    room.game.spectating = true;
    client.send(this.spectatorState(room));
    this.log.info?.('[lobby] 관전 시작', { room: room.code, spectators: room.spectators.size });
    return room;
  }

  /** 관전 그만(나가기·연결 끊김·다른 방 입장). 관전 중이었으면 true */
  stopSpectating(client) {
    const sess = this.sessions.get(client.id);
    const code = sess?.spectating;
    if (!code) return false;
    sess.spectating = null;
    const room = this.rooms.get(code);
    if (room) {
      room.spectators.delete(client.id);
      if (room.game && !room.spectators.size) room.game.spectating = false;
    }
    return true;
  }

  /** 방의 관전자를 모두 내보낸다(대기실 복귀 = 판 끝 · 방 삭제) */
  endSpectators(room, reason) {
    if (!room.spectators.size) return;
    const msg = { t: S2C.SPECTATE_END, reason, msg: reason === 'lobby' ? '게임이 끝나 관전이 끝났어요.' : '방이 사라져 관전이 끝났어요.' };
    for (const sp of room.spectators.values()) {
      sp.client.send(msg);
      const sess = this.sessions.get(sp.id);
      if (sess?.spectating === room.code) sess.spectating = null;
    }
    room.spectators.clear();
    if (room.game) room.game.spectating = false;
  }

  /** 관전 시작 때 한 번: 화면을 그릴 전부(직업 정보 없음 — 결과 화면이면 전원 공개) */
  spectatorState(room) {
    const game = room.game;
    const out = {
      t: S2C.SPECTATE_START,
      serverNow: this.now(),
      room: this.buildRoomState(room, null, { spectator: true }),
      settings: room.settings,
      phase: { phase: room.phase, endsAt: game.timer.endsAt ?? null, emergencyReadyAt: game.emergency?.readyAt ?? null, round: game.round ?? 0 },
    };
    if (game.phase === PHASE.PLAYING) out.snapshot = game.buildSnapshot(game.spectatorView());
    if (game.meeting && MEETING_PHASES.has(game.phase)) {
      const m = game.meeting;
      out.meeting = {
        start: this.meetingStartFor(room, game, game.spectatorView()),
        votedIds: [...m.votes.keys()],
        myVote: null,
        skipIds: [...(m.skipDiscuss ?? [])],
        skipNeeded: discussSkipNeeded(game),
        chat: room.meetingChat.filter((c) => c.channel === 'alive').slice(-LIMITS.MEETING_CHAT_KEEP).map((c) => c.msg),
        result: game.phase === PHASE.MEETING_RESULT ? game.lastMeetingResult : null,
      };
    }
    if (game.phase === PHASE.GAME_OVER && game.result) out.gameOver = this.buildGameOver(room, game, game.result);
    return out;
  }

  /** 없는 방 코드로 들어오려는 시도: IP당 분당 JOIN_FAIL_PER_MIN회 (같은 공유기의 정상 입장은 세지 않는다) */
  joinBlocked(client) {
    const f = client.ip ? this.joinFails.get(client.ip) : null;
    return !!f && this.now() - f.start < 60000 && f.n >= LIMITS.JOIN_FAIL_PER_MIN;
  }

  noteJoinFail(client) {
    if (!client.ip) return;
    const now = this.now();
    const f = this.joinFails.get(client.ip);
    if (!f || now - f.start >= 60000) this.joinFails.set(client.ip, { start: now, n: 1 });
    else f.n += 1;
  }

  addPlayer(room, client, rawName, token, accountToken, { quiet = false } = {}) {
    const name = dedupeName(rawName, new Set([...room.players.values()].map((p) => p.name)));
    room.players.set(client.id, {
      id: client.id,
      client,
      name,
      color: room.firstFreeColor(),
      ready: false,
      device: typeof token === 'string' ? token : null, // 기기 id (강퇴 재입장 막기용). 재접속 토큰은 서버가 따로 발급
      offline: false,
      lastChatAt: -Infinity,
      accountId: this.accounts?.byToken(accountToken)?.id ?? null, // 로그인했으면 계정(통계·칭호), 아니면 null
    });
    if (!room.hostId) room.hostId = client.id;
    this.sessions.get(client.id).roomCode = room.code;
    client.send({ t: S2C.SESSION, token: this.issueToken(room, client.id), roomCode: room.code });
    client.send({ t: S2C.CHAT_MSG, messages: room.chat, history: true });
    if (quiet) return; // 체험 모드: 대기실 화면을 거치지 않는다(바로 직업 공개)
    this.systemChat(room, `${name}님이 탑승했습니다.`);
    this.sendRoomState(room);
  }

  leaveRoom(client, _msg, { silent = false } = {}) {
    if (this.stopSpectating(client)) { if (!silent) client.send({ t: S2C.LEFT_ROOM }); return true; }
    const room = this.roomOf(client);
    if (!room) return silent ? false : this.error(client, ERR.NOT_IN_ROOM);
    this.removeFromRoom(room, client.id, { reason: 'left' });
    if (!silent) client.send({ t: S2C.LEFT_ROOM });
    return true;
  }

  /**
   * 방에서 한 사람을 뺀다 (나가기 · 강퇴 · 재접속 유예 초과 공통). 게임 중이면 퇴장 처리(Game.removePlayer → checkGameEnd),
   * 방장이었으면 다음 사람에게 위임, 아무도 안 남으면 방 정리.
   */
  /**
   * 게임 중(대기실·결과 화면 아님) 누가 끊기거나(left) 돌아오거나(back) 아주 나가면(gone) 나머지에게 위 작은 알림(10.24 — 사용자 요청).
   * 이름만 보낸다(직업·위치 없음). 체험 방·봇은 없음.
   */
  presence(room, p, kind) {
    if (!room.game || room.practice || p.bot || [PHASE.LOBBY, PHASE.GAME_OVER].includes(room.phase)) return;
    const msg = { t: S2C.PRESENCE, name: p.name, kind };
    for (const o of room.players.values()) if (o.id !== p.id) o.client.send(msg);
  }

  removeFromRoom(room, playerId, { reason = 'left' } = {}) {
    const p = room.players.get(playerId);
    if (!p) return false;
    this.clearGrace(room, playerId);
    room.players.delete(playerId);
    const sess = this.sessions.get(playerId);
    if (sess) sess.roomCode = null;
    this.killTokensOf(playerId, reason === 'kicked' ? 'kicked' : 'expired');
    room.game?.removePlayer(playerId);
    this.presence(room, p, 'gone');

    if (room.players.size === 0 || (room.practice && ![...room.players.values()].some((x) => !x.bot))) {
      this.deleteRoom(room);
      return true;
    }
    const [done, linking] = LEAVE_TEXT[reason] ?? LEAVE_TEXT.left;
    if (room.hostId === playerId) {
      room.hostId = room.players.keys().next().value; // 입장 순서상 다음 사람
      const host = room.players.get(room.hostId);
      host.ready = false;
      this.systemChat(room, `${p.name}님이 ${linking} ${host.name}님이 방장이 되었습니다.`);
    } else {
      this.systemChat(room, `${p.name}님이 ${done}.`);
    }
    this.sendRoomState(room);
    return true;
  }

  deleteRoom(room) {
    this.endSpectators(room, 'roomGone');
    for (const id of [...room.graceTimers.keys()]) this.clearGrace(room, id);
    for (const [tok, v] of this.tokens) if (v.roomCode === room.code) { this.tokens.delete(tok); this.deadTokens.set(tok, 'roomGone'); }
    room.game?.dispose();
    room.game = null;
    room.chat = [];
    room.meetingChat = [];
    room.ghostChat = [];
    this.rooms.delete(room.code);
    this.log.info?.('[lobby] 방 삭제', { room: room.code, rooms: this.rooms.size });
  }

  /* ───── 강퇴 · 잠금 (대기실, 방장만) ───── */

  kick(client, msg) {
    const room = this.requireRoom(client, { host: true, phase: PHASE.LOBBY });
    if (!room) return false;
    const target = room.players.get(msg.playerId);
    if (!target || target.id === client.id) return this.error(client, ERR.ACTION_DENIED);
    if (target.device) room.kickedDevices.add(target.device);
    target.client.send({ t: S2C.KICKED, msg: '방장이 강퇴했어요.' });
    this.removeFromRoom(room, target.id, { reason: 'kicked' });
    this.log.info?.('[lobby] 강퇴', { room: room.code });
    return true;
  }

  /** 방장 넘기기: 대기실에서만, 방에 있고 연결된 사람(봇 제외)에게. 넘긴 사람은 일반 참가자(준비 안 함)가 된다. */
  transferHost(client, msg) {
    const room = this.requireRoom(client, { host: true, phase: PHASE.LOBBY });
    if (!room) return false;
    const target = room.players.get(msg.playerId);
    if (!target || target.id === client.id || target.bot || target.offline) return this.error(client, ERR.ACTION_DENIED);
    const from = room.players.get(client.id);
    room.hostId = target.id;
    target.ready = false;
    if (from) from.ready = false;
    this.systemChat(room, `${from?.name ?? '방장'}님이 ${target.name}님에게 방장을 넘겼습니다.`);
    this.sendRoomState(room);
    this.log.info?.('[lobby] 방장 넘김', { room: room.code });
    return true;
  }

  setLock(client, msg) {
    const room = this.requireRoom(client, { host: true, phase: PHASE.LOBBY });
    if (!room) return false;
    room.locked = !!msg.locked;
    this.systemChat(room, room.locked ? '방장이 방을 잠갔습니다. 새로 들어올 수 없어요.' : '방 잠금이 풀렸습니다.');
    this.sendRoomState(room);
    return true;
  }

  /* ───── 대기실 ───── */

  setSettings(client, msg) {
    const room = this.requireRoom(client, { host: true, phase: PHASE.LOBBY });
    if (!room) return false;
    const { settings, rejected, corrected } = sanitizeSettings(msg.settings, room.settings, { playerCount: room.players.size });
    room.settings = settings;
    if (rejected.length) this.error(client, ERR.BAD_MESSAGE, `허용되지 않는 설정 값: ${rejected.join(', ')}`);
    this.broadcast(room, { t: S2C.SETTINGS, settings, corrected });
    return true;
  }

  setReady(client, msg) {
    const room = this.requireRoom(client, { phase: PHASE.LOBBY });
    if (!room) return false;
    room.players.get(client.id).ready = !!msg.ready;
    this.sendRoomState(room);
    return true;
  }

  setColor(client, msg) {
    const room = this.requireRoom(client, { phase: PHASE.LOBBY });
    if (!room) return false;
    if (!COLOR_IDS.includes(msg.color)) return this.error(client, ERR.INVALID_COLOR);
    if (room.takenColors(client.id).has(msg.color)) return this.error(client, ERR.COLOR_TAKEN);
    room.players.get(client.id).color = msg.color;
    this.sendRoomState(room);
    return true;
  }

  /**
   * 채팅 — 채널은 서버가 말하는 사람 상태로 정한다(클라가 고르지 않는다):
   *  - 대기실: 모두
   *  - 회의(토론·투표·결과) 중 산 사람의 말 → 모두(산 사람 + 유령)       channel 'alive'
   *  - 유령의 말(회의 중이든 게임 중이든) → 유령에게만                  channel 'ghost'
   *    (서버에서 분리 — 산 사람에게는 아예 보내지 않는다. 게임 내내 이어지는 기록 room.ghostChat)
   *  - 게임 중 배 속(삼킨 사람 + 삼켜진 사람)의 말 → 그 무리에게만         channel 'belly' (회의마다 비움)
   *  - 그 밖(게임 중 산 사람·결과 화면)은 불가
   * 회의 채팅은 대기실 기록(room.chat)에 남기지 않는다.
   */
  chat(client, msg) {
    const room = this.requireRoom(client);
    if (!room) return false;
    const inMeeting = MEETING_PHASES.has(room.phase);
    const game = room.game;
    const gp = game?.getPlayer(client.id);
    const playing = room.phase === PHASE.PLAYING && !!gp;
    const belly = playing ? game.bellyGroup(client.id) : null;
    const ghostTalk = (inMeeting || playing) && gp && !gp.alive;
    if (room.phase !== PHASE.LOBBY && !inMeeting && !belly && !ghostTalk) return this.error(client, ERR.WRONG_PHASE, '지금은 채팅할 수 없어요.');
    const p = room.players.get(client.id);
    const text = cleanText(msg.text);
    if (len(text) < 1 || len(text) > LIMITS.CHAT_MAX) return this.error(client, ERR.CHAT_INVALID);
    const now = this.now();
    if (now - p.lastChatAt < LIMITS.CHAT_INTERVAL_MS) return this.error(client, ERR.CHAT_TOO_FAST);
    p.lastChatAt = now;
    const from = { id: p.id, name: p.name, color: p.color };
    if (room.phase === PHASE.LOBBY) {
      this.pushChat(room, { from, text });
      return true;
    }
    if (belly) {
      const entry = { id: ++room.chatSeq, at: now, from, text, channel: 'belly' };
      const log = game.bellyChat.get(belly.eaterId) ?? [];
      log.push(entry);
      if (log.length > LIMITS.MEETING_CHAT_KEEP) log.shift();
      game.bellyChat.set(belly.eaterId, log);
      const out = { t: S2C.CHAT_MSG, channel: 'belly', messages: [entry] };
      for (const id of belly.ids) room.players.get(id)?.client.send(out);
      return true;
    }
    if (inMeeting && game.isMuted(p.id)) return this.error(client, ERR.CHAT_MUTED, '이번 회의에서는 말할 수 없어요.');
    const speakerAlive = gp?.alive === true;
    const entry = { id: ++room.chatSeq, at: now, from, text, channel: speakerAlive ? 'alive' : 'ghost' };
    if (inMeeting) {
      room.meetingChat.push({ msg: entry, channel: entry.channel });
      if (room.meetingChat.length > LIMITS.MEETING_CHAT_KEEP * 2) room.meetingChat.shift();
    }
    if (!speakerAlive) {
      room.ghostChat.push(entry);
      if (room.ghostChat.length > LIMITS.MEETING_CHAT_KEEP * 2) room.ghostChat.shift();
    }
    const out = { t: S2C.CHAT_MSG, channel: entry.channel, ...(inMeeting ? { meeting: true } : {}), messages: [entry] };
    for (const rp of room.players.values()) {
      const listenerAlive = game.getPlayer(rp.id)?.alive === true;
      if (!speakerAlive && listenerAlive) continue; // 유령 말은 유령끼리만
      rp.client.send(out);
    }
    if (inMeeting && speakerAlive) for (const sp of room.spectators.values()) sp.client.send(out); // 관전자: 회의의 산 사람 말만
    return true;
  }

  /** 방장은 준비 없이 시작 가능, 나머지는 전원 준비 */
  canStart(room) {
    if (room.players.size < LIMITS.MIN_PLAYERS) return ERR.NOT_ENOUGH_PLAYERS;
    for (const p of room.players.values()) if (p.id !== room.hostId && !p.ready) return ERR.NOT_ALL_READY;
    return null;
  }

  /* ───── 게임 시작/복귀 ───── */

  startGame(client) {
    const room = this.requireRoom(client, { host: true, phase: PHASE.LOBBY });
    if (!room) return false;
    const problem = this.canStart(room);
    if (problem) return this.error(client, problem);

    room.ghostChat = []; // 유령 채팅은 게임마다 새로
    // 맵 "무작위": 이번 판 맵을 정해 설정에 넣고(대기실로 돌아오면 되돌림), 최근에 한 맵은 덜 나오게
    if (room.settings.map === 'random') {
      const pick = pickRandomMap(room.mapHistory ?? [], (n) => (this.rand ? this.rand(n) : randomInt(n)));
      room.settings = { ...room.settings, map: pick };
      room.randomMap = true;
      this.broadcast(room, { t: S2C.SETTINGS, settings: room.settings, corrected: [] });
    }
    room.mapHistory = [...(room.mapHistory ?? []), room.settings.map].slice(-4);
    const game = new Game({
      players: [...room.players.values()].map(({ id, name, color }) => ({ id, name, color })),
      settings: room.settings,
      clock: this.clock,
      rand: this.rand,
      log: this.log,
      timeScale: this.timeScale,
    });
    room.game = game;
    this.bindGame(room, game);
    game.start();
    return true;
  }

  bindGame(room, game) {
    game.on('rolesAssigned', () => this.sendRoleReveals(room));
    game.on('private', ({ playerId, msg }) => room.players.get(playerId)?.client.send(msg));
    game.on('broadcast', ({ msg }) => this.broadcast(room, msg)); // 모두에게(저격 결과 등)
    game.on('snapshot', ({ playerId, msg }) => room.players.get(playerId)?.client.send(msg));
    game.on('spectatorSnapshot', ({ msg }) => { for (const sp of room.spectators.values()) sp.client.send(msg); });
    game.on('death', ({ playerId, cause }) => {
      room.players.get(playerId)?.client.send({ t: S2C.YOU_DIED, cause });
      // 유령에게만 갱신(직업 공개·생사). 살아있는 사람에게 보내면 "방금 누가 죽었다"는 타이밍이 새어 나간다
      this.sendRoomState(room, (p) => game.getPlayer(p.id)?.alive === false);
    });
    game.on('roleChanged', ({ playerId }) => {
      const gp = game.getPlayer(playerId);
      const rp = room.players.get(playerId);
      if (!gp || !rp) return;
      rp.client.send({ ...this.roleRevealFor(game, gp), replay: 'role' }); // 게임 위에 새 직업 카드만 다시(체험 직업 바꾸기와 같은 연출)
      this.sendRoomState(room, (p) => p.id === playerId);
    });
    game.on('meetingStart', () => { room.meetingChat = []; this.sendMeetingStart(room, game); });
    game.on('fatal', () => this.closeRoom(room, 'error'));
    game.on('discussSkip', ({ ids, needed }) => this.broadcast(room, { t: S2C.DISCUSS_SKIP, ids, needed }));
    game.on('voteStatus', ({ votedIds }) => this.broadcast(room, { t: S2C.VOTE_STATUS, votedIds }));
    game.on('meetingResult', ({ result }) => this.broadcast(room, { t: S2C.MEETING_RESULT, ...result }));
    game.on('phase', (ev) => {
      if (ev.phase === PHASE.LOBBY) {
        this.endSpectators(room, 'lobby'); // 판이 끝나 대기실로: 관전 끝(방 목록에서 들어올 수 있다)
        room.game = null;
        for (const p of room.players.values()) p.ready = false;
        if (room.randomMap) {
          room.randomMap = false;
          room.settings = { ...room.settings, map: 'random' };
          this.broadcast(room, { t: S2C.SETTINGS, settings: room.settings, corrected: [] });
        }
      }
      this.broadcast(room, {
        t: S2C.PHASE_CHANGE,
        phase: ev.phase,
        prev: ev.prev,
        endsAt: ev.endsAt,
        serverNow: this.now(),
        emergencyReadyAt: game.emergency?.readyAt ?? null,
        reasonText: ev.data?.reason ? WIN_REASON_LABEL[ev.data.reason] ?? '' : undefined,
        data: ev.data,
      });
      this.sendRoomState(room); // GAME_OVER면 여기서 revealAll로 전원 공개
      if (ev.phase === PHASE.GAME_OVER) {
        this.broadcast(room, this.buildGameOver(room, game, ev.data));
        this.recordAccounts(room, game, ev.data);
      }
    });
  }

  /**
   * 로그인한 사람의 통계·경험치·도전과제 기록 → 본인에게만 accountResult.
   * 이긴 사람 = winnerIds가 있으면 그 사람들(중립·연인), 없으면 승리 팀 직업. 디버그 종료는 기록하지 않는다.
   */
  recordAccounts(room, game, data) {
    if (!this.accounts || room.practice || !data?.winner || data.reason === 'debug' || game.accountsRecorded) return;
    game.accountsRecorded = true;
    for (const gp of game.playerList()) {
      const rp = room.players.get(gp.id);
      if (!rp?.accountId) continue;
      const role = getRole(gp.roleId);
      const won = data.winnerIds ? data.winnerIds.includes(gp.id) : role?.team === data.winner;
      // 통계 키: 팀 승리는 팀, 중립 단독 승리는 그 직업 id, 연인은 lovers
      const winKey = !won ? null : data.winner === 'neutral' ? gp.roleId : data.winner;
      const result = this.accounts.recordGame(rp.accountId, { winKey, solo: !!data.winnerIds });
      if (result) rp.client.send({ t: S2C.ACCOUNT_RESULT, won, ...result });
    }
  }

  /** 칭호를 바꾸면 그 계정이 있는 대기실에 바로 반영 */
  refreshAccount(accountId) {
    for (const room of this.rooms.values()) {
      if (room.phase !== PHASE.LOBBY) continue;
      if ([...room.players.values()].some((p) => p.accountId === accountId)) this.sendRoomState(room);
    }
  }

  /**
   * 회의 시작 — 수신자별로 보낸다. 직업 정보는 getVisibleRoleInfo를 거친 것만(동료 마피아 표시 등).
   * 시체가 발견된 장소는 showBodyRoom이 켜져 있고 신고일 때만.
   */
  sendMeetingStart(room, game) {
    const m = game.meeting;
    if (!m) return;
    const s = game.settings;
    const bodyRoom = s.showBodyRoom && m.cause === MEETING_CAUSE.REPORT && m.bodyRoomId ? game.map.rooms.find((r) => r.id === m.bodyRoomId) : null;
    for (const viewer of game.players.values()) {
      const conn = room.players.get(viewer.id);
      if (!conn) continue;
      conn.client.send(this.meetingStartFor(room, game, viewer, bodyRoom));
    }
    if (room.spectators.size) {
      const msg = this.meetingStartFor(room, game, game.spectatorView(), bodyRoom); // 직업 없음 · 투표 불가
      for (const sp of room.spectators.values()) sp.client.send(msg);
    }
  }

  /** 한 사람에게 보낼 meetingStart (재접속 fullState에도 그대로 쓴다) */
  meetingStartFor(room, game, viewer, bodyRoom = undefined) {
    const m = game.meeting;
    const s = game.settings;
    if (bodyRoom === undefined) bodyRoom = s.showBodyRoom && m.cause === MEETING_CAUSE.REPORT && m.bodyRoomId ? game.map.rooms.find((r) => r.id === m.bodyRoomId) : null;
    const caller = game.getPlayer(m.callerId);
    const players = game.playerList().map((gp) => {
      const o = { id: gp.id, name: gp.name, color: gp.color, alive: gp.alive };
      const info = getVisibleRoleInfo(viewer, gp, { settings: s });
      if (info) o.role = info;
      const mark = gp.id !== viewer.id ? markVisibleTo(game, viewer, gp.id) : null; // 표식: 붙인 사람·유령에게만
      if (mark) o.mark = mark;
      if (gp.id === viewer.loverId) o.lover = true; // 내 연인(분홍)
      return o;
    });
    return {
        t: S2C.MEETING_START,
        ...(game.isMuted(viewer.id) ? { muted: true } : {}), // 본인만: 이번 회의 채팅 금지
        kind: m.cause,
        callerId: m.callerId,
        callerName: caller?.name ?? '',
        ...(bodyRoom ? { bodyRoomId: bodyRoom.id, bodyRoomName: bodyRoom.name } : {}),
        players,
        discussMs: Math.round(game.scaled(s.discussTime * 1000)),
        voteMs: Math.round(game.scaled(s.voteTime * 1000)),
        resultMs: Math.round(game.scaled(TIMING.MEETING_RESULT_MS)),
        anonymousVotes: !!s.anonymousVotes,
        skipNeeded: discussSkipNeeded(game), // 토론 건너뛰기에 필요한 수 (산 사람 - 1)
        plagueDeaths: (m.plagueDeathIds ?? []).map((id) => ({ id, name: game.getPlayer(id)?.name ?? '' })), // 역병으로 쓰러진 사람
        canVote: viewer.alive,
        ...(viewer.alive && game.getRoleOf(viewer)?.abilities.some((a) => a.guessRoles) ? { guessRoles: game.guessableRoles() } : {}), // 저격수: 이번 판 마피아팀이 아닌 직업 목록
        serverNow: this.now(),
    };
  }

  /** 게임 종료: 승리 팀 + 전원 직업/생존 공개 (getVisibleRoleInfo의 revealAll 규칙) */
  buildGameOver(room, game, data) {
    return {
      t: S2C.GAME_OVER,
      winner: data?.winner ?? null,
      reason: data?.reason ?? null,
      reasonText: data?.reason ? WIN_REASON_LABEL[data.reason] ?? '' : '',
      ...(data?.winnerIds ? { winnerIds: data.winnerIds, winnerName: data.winnerName ?? null } : {}), // 중립 단독 승리
      players: game.playerList().map((gp) => ({
        id: gp.id, name: gp.name, color: gp.color, alive: gp.alive,
        role: getVisibleRoleInfo(null, gp, { revealAll: true }),
        stats: { kills: gp.stats?.kills ?? 0, missionsDone: gp.stats?.missionsDone ?? 0 },
      })),
    };
  }

  /** 각자에게 자기 직업 + (보이는 경우) 동료. getVisibleRoleInfo가 null이면 절대 포함하지 않는다. */
  sendRoleReveals(room) {
    const game = room.game;
    for (const viewer of game.players.values()) {
      const conn = room.players.get(viewer.id);
      if (!conn) continue;
      conn.client.send(this.roleRevealFor(game, viewer));
    }
  }

  roleRevealFor(game, viewer) {
    const teammates = [];
    for (const target of game.players.values()) {
      if (target.id === viewer.id) continue;
      const info = getVisibleRoleInfo(viewer, target, { settings: game.settings });
      if (info) teammates.push({ id: target.id, name: target.name, color: target.color, role: info });
    }
    const lover = loverInfoFor(game, viewer); // 연인: 내 짝만 (직업은 모른다)
    return { t: S2C.ROLE_REVEAL, role: serializeRole(getRole(viewer.roleId)), teammates, ...(lover ? { lover } : {}) };
  }

  /** 이동 입력: PLAYING이 아니면 조용히 무시 (에러 응답으로 대역폭을 쓰지 않는다) */
  input(client, msg) {
    const room = this.roomOf(client);
    room?.game?.handleInput(client.id, msg);
    return true;
  }

  /** 능력 사용: 실패하면 에러 대신 요청자에게만 abilityDenied {id, reason} */
  useAbility(client, msg) {
    const room = this.roomOf(client);
    const game = room?.game;
    if (!game) return false;
    const r = game.useAbility(client.id, msg);
    if (!r.ok) client.send({ t: S2C.ABILITY_DENIED, id: msg.id, reason: r.reason });
    return r.ok;
  }

  /** 폭탄 넘기기: 실패하면 요청자에게만 abilityDenied {id:'bombPass', reason} */
  bombPass(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.passBomb(client.id, msg.targetId);
    if (!r.ok) client.send({ t: S2C.ABILITY_DENIED, id: 'bombPass', reason: r.reason });
    return r.ok;
  }

  /* ───── 미션 (검증·판정은 systems/missions.js) ───── */

  missionStart(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.startMission(client.id, { missionId: msg.missionId });
    if (!r.ok) client.send({ t: S2C.MISSION_RESULT, ok: false, reason: r.reason, stage: 'start' });
    return r.ok;
  }

  missionSubmit(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.submitMission(client.id, { answer: msg.answer });
    // 성공 결과는 미션 시스템이 목록 갱신과 함께 보낸다
    if (!r.ok) client.send({ t: S2C.MISSION_RESULT, ok: false, reason: r.reason, closed: !!r.closed });
    return r.ok;
  }

  missionCancel(client) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    return game.cancelMission(client.id);
  }

  /* ───── 회의 트리거 · 투표 · 벤트 (검증은 systems/meeting.js · vents.js) ───── */

  report(client) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.report(client.id);
    if (!r.ok) client.send({ t: S2C.REPORT_DENIED, reason: r.reason });
    return r.ok;
  }

  emergency(client) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.emergencyButton(client.id);
    if (!r.ok) {
      const reason = r.reason === 'emergencyCooldown' ? 'cooldown' : r.reason;
      client.send({ t: S2C.EMERGENCY_DENIED, reason, remainingMs: Math.round(r.remainingMs ?? emergencyRemainingMs(game, this.now())) });
    }
    return r.ok;
  }

  vote(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.vote(client.id, msg.target);
    if (!r.ok) client.send({ t: S2C.VOTE_STATUS, denied: r.reason, votedIds: game.meeting ? [...game.meeting.votes.keys()] : [] });
    return r.ok;
  }

  skipDiscuss(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    return game.skipDiscuss(client.id, msg.on).ok;
  }

  vent(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.vent(client.id, { action: msg.action, ventId: msg.ventId });
    if (!r.ok) client.send({ t: S2C.VENT_DENIED, action: msg.action, reason: r.reason });
    return r.ok;
  }

  sabotage(client, msg) {
    const game = this.roomOf(client)?.game;
    if (!game) return false;
    const r = game.requestSabotage(client.id, { kind: msg.kind, doorId: msg.doorId, trackId: msg.trackId });
    if (!r.ok) client.send({ t: S2C.SABOTAGE_DENIED, kind: msg.kind, reason: r.reason, ...(r.remainingMs ? { remainingMs: r.remainingMs } : {}) });
    return r.ok;
  }

  /** 게임 중엔 방장만(방 전체 복귀), 게임 종료 화면에선 누구나 */
  backToLobby(client) {
    const room = this.requireRoom(client);
    if (!room) return false;
    // 체험 모드: 대기실이 없다 — 결과 화면이면 같은 방에서 새 판, 게임 중이면 방을 닫고 첫 화면으로
    if (room.practice) { if (room.phase === PHASE.GAME_OVER) { this.startPracticeGame(room); return true; } return this.leaveRoom(client); }
    if (!room.game) return this.error(client, ERR.WRONG_PHASE);
    if (room.phase !== PHASE.GAME_OVER && room.hostId !== client.id) return this.error(client, ERR.NOT_HOST, '게임 중에는 방장만 대기실로 돌아갈 수 있어요.');
    room.game.transition(PHASE.LOBBY);
    return true;
  }

  /* ───── 디버그 (개발 모드 전용) ───── */

  debug(client, msg) {
    if (!this.dev) return this.error(client, ERR.DEBUG_DISABLED);
    const room = this.requireRoom(client);
    if (!room) return false;
    const game = room.game;
    if (!game) return this.error(client, ERR.WRONG_PHASE);

    switch (msg.action) {
      case DEBUG_ACTION.CALL_EMERGENCY:
      case DEBUG_ACTION.REPORT_BODY: {
        const cause = msg.action === DEBUG_ACTION.CALL_EMERGENCY ? MEETING_CAUSE.EMERGENCY : MEETING_CAUSE.REPORT;
        const r = game.callMeeting(cause, client.id);
        if (!r.ok) {
          const extra = r.reason === 'emergencyCooldown' ? ` (긴급 버튼 쿨타임 ${Math.ceil(r.remainingMs / 1000)}초 남음)` : '';
          return this.error(client, ERR.ACTION_DENIED, ERR_MSG.ACTION_DENIED + extra);
        }
        return true;
      }
      case DEBUG_ACTION.NEXT_PHASE:
        return game.timer.fireNow() || this.error(client, ERR.ACTION_DENIED, '이 페이즈에는 넘길 타이머가 없어요.');
      case DEBUG_ACTION.WIN_MAFIA:
      case DEBUG_ACTION.WIN_CITIZEN: {
        const winner = msg.action === DEBUG_ACTION.WIN_MAFIA ? 'mafia' : 'citizen';
        return game.endGame(winner, 'debug') || this.error(client, ERR.WRONG_PHASE);
      }
      default:
        return this.error(client, ERR.BAD_MESSAGE);
    }
  }

  /** 디버그/HUD용 (테스트에서도 사용) */
  emergencyRemaining(room) {
    return room.game ? emergencyRemainingMs(room.game, this.now()) : null;
  }
}

/**
 * 맵 "무작위": 최근에 한 맵일수록 덜 나오게 고른다(직전 판 0.12, 그 전 0.4, 그 전 0.75, 나머지 1).
 * @param {string[]} history 오래된 → 최근 순
 * @param {(n:number)=>number} randInt 0..n-1
 */
export function pickRandomMap(history, randInt) {
  const recent = [...history].reverse();
  const FACTORS = [0.12, 0.4, 0.75];
  const weights = MAP_IDS.map((id) => {
    const i = recent.indexOf(id);
    return i < 0 || i >= FACTORS.length ? 1 : FACTORS[i];
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const STEPS = 10000;
  let r = (randInt(STEPS) / STEPS) * total;
  for (let i = 0; i < MAP_IDS.length; i += 1) { r -= weights[i]; if (r < 0) return MAP_IDS[i]; }
  return MAP_IDS[MAP_IDS.length - 1];
}
