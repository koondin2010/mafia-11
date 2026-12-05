// 로비 — 방 생성/입장/퇴장, 설정, 준비, 색상, 채팅, 게임 시작/복귀.
// 네트워크를 모른다: client = { id, send(obj) } 만 있으면 된다(테스트에서 가짜 client 사용).
// 메시지의 "모양"은 net.js가 이미 검증했고, 여기서는 값의 범위·권한·페이즈를 검증한다.
import { randomInt } from 'node:crypto';
import {
  C2S, S2C, PHASE, ERR, ERR_MSG, LIMITS, COLOR_IDS, DEFAULT_SETTINGS, MEETING_CAUSE, DEBUG_ACTION, TIMING,
} from '../shared/constants.js';
import { sanitizeSettings } from './settings.js';
import { Game } from './game.js';
import { getVisibleRoleInfo, getRole, serializeRole } from './roles/index.js';
import { emergencyRemainingMs } from './emergency.js';
import { WIN_REASON_LABEL } from './systems/winCheck.js';
import { discussSkipNeeded } from './systems/meeting.js';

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
    /** @type {Map<string, Room>} */
    this.rooms = new Map();
    /** @type {Map<string, { client, roomCode: string|null }>} */
    this.sessions = new Map();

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
      [C2S.MISSION_START]: this.missionStart,
      [C2S.MISSION_SUBMIT]: this.missionSubmit,
      [C2S.MISSION_CANCEL]: this.missionCancel,
      [C2S.REPORT]: this.report,
      [C2S.EMERGENCY]: this.emergency,
      [C2S.VOTE]: this.vote,
      [C2S.SKIP_DISCUSS]: this.skipDiscuss,
      [C2S.VENT]: this.vent,
    };
  }

  /* ───── 연결 ───── */

  connect(client) {
    this.sessions.set(client.id, { client, roomCode: null });
    client.send({ t: S2C.WELCOME, dev: this.dev, serverNow: this.now() });
  }

  disconnect(client) {
    this.leaveRoom(client, {}, { silent: true });
    this.sessions.delete(client.id);
  }

  /** net.js가 모양 검증을 마친 메시지를 넘긴다. */
  handle(client, msg) {
    const h = this.handlers[msg.t];
    if (!h) return this.error(client, ERR.BAD_MESSAGE);
    try {
      h.call(this, client, msg);
    } catch (e) {
      this.log.error?.('[lobby] 처리 중 오류', e);
      this.error(client, ERR.BAD_MESSAGE);
    }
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

  buildRoomState(room, viewerId) {
    const game = room.game;
    const revealAll = room.phase === PHASE.GAME_OVER;
    const viewerG = game?.getPlayer(viewerId) ?? null;
    const opts = { revealAll, settings: game?.settings };
    // 생사 정보는 유령(죽은 사람)과 게임 종료 화면에만 보낸다 — 살아있는 사람은 시체를 직접 봐야만 안다
    const seesAlive = revealAll || viewerG?.alive === false;
    return {
      t: S2C.ROOM_STATE,
      code: room.code,
      you: viewerId,
      hostId: room.hostId,
      phase: room.phase,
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
          role: gp ? getVisibleRoleInfo(viewerG, gp, opts) : null,
          alive: gp && seesAlive ? gp.alive : undefined,
        };
      }),
    };
  }

  sendRoomState(room, filter = null) {
    for (const p of room.players.values()) {
      if (filter && !filter(p)) continue;
      p.client.send(this.buildRoomState(room, p.id));
    }
  }

  broadcast(room, msg) {
    for (const p of room.players.values()) p.client.send(msg);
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
      if (!room.players.size) continue;
      const host = room.players.get(room.hostId);
      out.push({
        code: room.code,
        host: host?.name ?? '',
        players: room.players.size,
        max: room.settings.maxPlayers,
        joinable: room.phase === PHASE.LOBBY && room.players.size < room.settings.maxPlayers,
        playing: room.phase !== PHASE.LOBBY,
      });
    }
    out.sort((a, b) => Number(b.joinable) - Number(a.joinable) || b.players - a.players);
    return out.slice(0, 30);
  }

  /* ───── 방 생성/입장/퇴장 ───── */

  createRoom(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    const name = validateName(msg.name);
    if (!name) return this.error(client, ERR.INVALID_NAME);
    const room = new Room(this.generateCode());
    this.rooms.set(room.code, room);
    this.addPlayer(room, client, name, msg.token);
    this.log.info?.(`[lobby] 방 생성 ${room.code} (방 ${this.rooms.size}개)`);
    return room;
  }

  joinRoom(client, msg) {
    if (this.roomOf(client)) return this.error(client, ERR.ALREADY_IN_ROOM);
    const name = validateName(msg.name);
    if (!name) return this.error(client, ERR.INVALID_NAME);
    const code = String(msg.code).trim().toUpperCase();
    if (!new RegExp(`^[A-Z]{${LIMITS.ROOM_CODE_LENGTH}}$`).test(code)) return this.error(client, ERR.INVALID_CODE);
    const room = this.rooms.get(code);
    if (!room) return this.error(client, ERR.ROOM_NOT_FOUND);
    if (room.phase !== PHASE.LOBBY) return this.error(client, ERR.GAME_IN_PROGRESS);
    if (room.players.size >= room.settings.maxPlayers) return this.error(client, ERR.ROOM_FULL);
    this.addPlayer(room, client, name, msg.token);
    return room;
  }

  addPlayer(room, client, rawName, token) {
    const name = dedupeName(rawName, new Set([...room.players.values()].map((p) => p.name)));
    room.players.set(client.id, {
      id: client.id,
      client,
      name,
      color: room.firstFreeColor(),
      ready: false,
      // 세션 토큰: 지금은 저장만. 재접속 복구는 6단계에서 이 값으로 플레이어를 찾는다.
      token: typeof token === 'string' ? token : null,
      lastChatAt: -Infinity,
    });
    if (!room.hostId) room.hostId = client.id;
    this.sessions.get(client.id).roomCode = room.code;
    client.send({ t: S2C.CHAT_MSG, messages: room.chat, history: true });
    this.systemChat(room, `${name}님이 탑승했습니다.`);
    this.sendRoomState(room);
  }

  leaveRoom(client, _msg, { silent = false } = {}) {
    const room = this.roomOf(client);
    if (!room) return silent ? false : this.error(client, ERR.NOT_IN_ROOM);
    const p = room.players.get(client.id);
    room.players.delete(client.id);
    this.sessions.get(client.id).roomCode = null;
    room.game?.removePlayer(client.id);
    if (!silent) client.send({ t: S2C.LEFT_ROOM });

    if (room.players.size === 0) {
      this.deleteRoom(room);
      return true;
    }
    if (room.hostId === client.id) {
      room.hostId = room.players.keys().next().value; // 입장 순서상 다음 사람
      const host = room.players.get(room.hostId);
      host.ready = false;
      this.systemChat(room, `${p.name}님이 떠나 ${host.name}님이 방장이 되었습니다.`);
    } else {
      this.systemChat(room, `${p.name}님이 떠났습니다.`);
    }
    this.sendRoomState(room);
    return true;
  }

  deleteRoom(room) {
    room.game?.dispose();
    room.game = null;
    this.rooms.delete(room.code);
    this.log.info?.(`[lobby] 방 삭제 ${room.code} (방 ${this.rooms.size}개)`);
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
   * 채팅: 대기실 + 회의(토론·투표·결과) 중에만. 게임 플레이·종료 화면에선 불가.
   *  - 회의 중 산 사람의 말 → 모두(산 사람 + 유령)
   *  - 유령의 말 → 유령에게만 (서버에서 분리 — 산 사람에게는 아예 보내지 않는다)
   * 회의 채팅은 대기실 기록(room.chat)에 남기지 않는다.
   */
  chat(client, msg) {
    const room = this.requireRoom(client);
    if (!room) return false;
    const inMeeting = MEETING_PHASES.has(room.phase);
    if (room.phase !== PHASE.LOBBY && !inMeeting) return this.error(client, ERR.WRONG_PHASE, '지금은 채팅할 수 없어요.');
    const p = room.players.get(client.id);
    const text = cleanText(msg.text);
    if (len(text) < 1 || len(text) > LIMITS.CHAT_MAX) return this.error(client, ERR.CHAT_INVALID);
    const now = this.now();
    if (now - p.lastChatAt < LIMITS.CHAT_INTERVAL_MS) return this.error(client, ERR.CHAT_TOO_FAST);
    p.lastChatAt = now;
    const from = { id: p.id, name: p.name, color: p.color };
    if (!inMeeting) {
      this.pushChat(room, { from, text });
      return true;
    }
    const game = room.game;
    const speakerAlive = game.getPlayer(p.id)?.alive === true;
    const out = { t: S2C.CHAT_MSG, meeting: true, messages: [{ id: ++room.chatSeq, at: now, from, text, channel: speakerAlive ? 'alive' : 'ghost' }] };
    for (const rp of room.players.values()) {
      const listenerAlive = game.getPlayer(rp.id)?.alive === true;
      if (!speakerAlive && listenerAlive) continue; // 유령 말은 유령끼리만
      rp.client.send(out);
    }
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
    game.on('snapshot', ({ playerId, msg }) => room.players.get(playerId)?.client.send(msg));
    game.on('death', ({ playerId, cause }) => {
      room.players.get(playerId)?.client.send({ t: S2C.YOU_DIED, cause });
      // 유령에게만 갱신(직업 공개·생사). 살아있는 사람에게 보내면 "방금 누가 죽었다"는 타이밍이 새어 나간다
      this.sendRoomState(room, (p) => game.getPlayer(p.id)?.alive === false);
    });
    game.on('meetingStart', () => this.sendMeetingStart(room, game));
    game.on('discussSkip', ({ ids, needed }) => this.broadcast(room, { t: S2C.DISCUSS_SKIP, ids, needed }));
    game.on('voteStatus', ({ votedIds }) => this.broadcast(room, { t: S2C.VOTE_STATUS, votedIds }));
    game.on('meetingResult', ({ result }) => this.broadcast(room, { t: S2C.MEETING_RESULT, ...result }));
    game.on('phase', (ev) => {
      if (ev.phase === PHASE.LOBBY) {
        room.game = null;
        for (const p of room.players.values()) p.ready = false;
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
      if (ev.phase === PHASE.GAME_OVER) this.broadcast(room, this.buildGameOver(room, game, ev.data));
    });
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
    const caller = game.getPlayer(m.callerId);
    for (const viewer of game.players.values()) {
      const conn = room.players.get(viewer.id);
      if (!conn) continue;
      const players = game.playerList().map((gp) => {
        const o = { id: gp.id, name: gp.name, color: gp.color, alive: gp.alive };
        const info = getVisibleRoleInfo(viewer, gp, { settings: s });
        if (info) o.role = info;
        return o;
      });
      conn.client.send({
        t: S2C.MEETING_START,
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
        serverNow: this.now(),
      });
    }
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
      const teammates = [];
      for (const target of game.players.values()) {
        if (target.id === viewer.id) continue;
        const info = getVisibleRoleInfo(viewer, target, { settings: game.settings });
        if (info) teammates.push({ id: target.id, name: target.name, color: target.color, role: info });
      }
      conn.client.send({
        t: S2C.ROLE_REVEAL,
        role: serializeRole(getRole(viewer.roleId)),
        teammates,
      });
    }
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

  /** 게임 중엔 방장만(방 전체 복귀), 게임 종료 화면에선 누구나 */
  backToLobby(client) {
    const room = this.requireRoom(client);
    if (!room) return false;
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
