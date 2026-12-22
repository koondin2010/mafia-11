// Game — 한 판의 게임 상태와 페이즈 상태머신.
// 네트워크를 모른다. 바깥(lobby.js)에는 이벤트로만 알린다:
//   'phase'         { phase, prev, endsAt, data }
//   'rolesAssigned' { }                (직업 배정 직후. 개별 전송은 lobby가 getVisibleRoleInfo로 필터)
//   'ended'         { }                (LOBBY로 복귀 → 방이 Game을 정리)
//   'snapshot'      { playerId, msg }  (PLAYING 중 20Hz, 수신자별로 시야 필터 적용)
//   'death'         { playerId, cause } (사망 → lobby가 본인에게만 youDied, 유령들에게 상태 갱신)
//   'meetingStart'  { }                (회의 시작 → lobby가 수신자별 meetingStart 전송)
//   'voteStatus'    { votedIds }       (누가 투표했는지만)
//   'meetingResult' { result }         (집계·추방 결과 — 공개 규칙 적용 후)
//   'roleChanged'   { playerId }       (게임 중 직업이 바뀜 → lobby가 본인에게만 roleReveal{replay:'role'})
//   'fatal'         { error }          (이 방에서 복구할 수 없는 오류 → lobby가 방만 정리)
import { randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { performance } from 'node:perf_hooks';
import { metrics } from './log.js';
import { PHASE, PHASE_TRANSITIONS, TIMING, MEETING_CAUSE, WORLD, S2C, SHOT, SABOTAGE, missionsReached } from '../shared/constants.js';
import { makeGrid } from '../shared/physics.js';
import { getMap, mapIdOf } from './map/index.js';
import { applyInput, stepMovement, placeAtSpawns, initMovementState } from './systems/movement.js';
import { canSee, visionRadiusTiles } from './systems/vision.js';
import { PhaseTimer } from './phaseTimer.js';
import { assignRoles, getRole, callRoleHook } from './roles/index.js';
import { initEmergency, onMeetingEnded, canCallEmergency, canReportBody, emergencyRemainingMs } from './emergency.js';
import { checkWin, countAliveByCamp, countTotalByCamp } from './systems/winCheck.js';
import { initAbilityCooldowns, useAbility, cooldownRemaining, resetAbilityCooldowns, usesLeft, pauseCooldowns, resumeCooldowns, unlockAbility } from './systems/abilities.js';
import { initSabotage, tickSabotage, cancelSabotageForMeeting, afterMeetingSabotage, sabotageSnapshot, requestSabotage, visionMulOf } from './systems/sabotage.js';
import { initBoulders, tickBoulders, cancelBouldersForMeeting, afterMeetingBoulders, boulderSnapshot } from './systems/boulders.js';
import { initAir, tickAir, airSnapshot, speedMulOf, inHatch } from './systems/air.js';
import { onGondola } from './systems/cable.js';
import { clearMarks, markVisibleTo, isMuted } from './systems/marks.js';
import { performKill, clearBodies, killPlayer } from './systems/kill.js';
import { swallow, tickBelly, releaseBelly, digestAll, bellyGroup, isActive } from './systems/belly.js';
import { assignLovers } from './systems/lovers.js';
import { reportBody, callEmergency, emergencyLeft, beginMeeting, castVote, checkAllVoted, resolveMeeting, publicResult, requestSkipDiscuss, checkDiscussSkip, emitDiscussSkip, whistleOnVote } from './systems/meeting.js';
import { ventAction, exitAllVents, pruneVentFx, enforceVentLimits, ventTimeLeft } from './systems/vents.js';
import { checkGameEnd } from './systems/gameEnd.js';
import { tickPointers, pointersFor } from './systems/pointers.js';
import { initBombs, plantBomb, passBomb, tickBombs, resumeBombs, bombSelf, bombVisibleOn, bombFxFor, bombHeldBy } from './systems/bombs.js';
import { plagueDeaths, advanceInfections, infectionVisibleTo, isSick } from './systems/infection.js';
import {
  assignMissions, startMission, submitMission, cancelMissionSession, tickMissionSessions,
  removePlayerMissions, progressForSnapshot,
} from './systems/missions.js';

const SEC = 1000;

export class Game extends EventEmitter {
  /**
   * @param {object} opts
   * @param {Array<{id:string,name:string,color:string}>} opts.players
   * @param {object} opts.settings      방 설정 스냅샷 (게임 중에는 바뀌지 않음)
   * @param {object} [opts.clock]       { now, setTimeout, clearTimeout } — 테스트용 주입
   * @param {Function} [opts.rand]      직업 배정용 rand(n)
   * @param {object} [opts.log]         { info, warn }
   * @param {object} [opts.map]         런타임 맵 (기본: 우주선)
   * @param {number} [opts.timeScale]   개발용 시간 배속(MAFIA_TIME_SCALE): 페이즈 타이머·쿨타임을 나눈다
   */
  constructor({ players, settings, clock = {}, rand, log = console, map, timeScale = 1, practice = null, fixedRoles = null }) {
    super();
    this.settings = Object.freeze({ ...settings });
    this.clock = { now: clock.now ?? Date.now };
    this._setTimeout = clock.setTimeout ?? setTimeout;
    this._clearTimeout = clock.clearTimeout ?? clearTimeout;
    this.timer = new PhaseTimer(clock);
    this.timer.onError = (e) => this.fail(e, 'timer');
    this.tickErrors = 0; // 연속 틱 오류 수 — 계속 터지면 방을 정리한다
    this.map = map ?? getMap(mapIdOf(settings));
    this.grid = makeGrid(this.map);
    this.tickNo = 0;
    this.tickHandle = null;
    this.lastTickAt = 0;
    this.rand = rand;
    this.log = log;
    this.timeScale = timeScale > 0 ? timeScale : 1;
    this.pendingActions = []; // afterAction으로 예약된 일 (한 동작이 끝난 뒤 실행)
    // 체험 모드(server/practice.js): 라운드마다 봇 자리 배치(승패 판정은 실제와 같다). fixedRoles = 정해진 직업 배정(Map id→roleId)
    this.practice = practice ? practice(this.map, this.grid) : null;
    this.fixedRoles = fixedRoles;

    /** @type {Map<string, {id,name,color,roleId,alive,connected,state:object}>} */
    this.players = new Map(
      players.map((p) => {
        const pl = {
          id: p.id, name: p.name, color: p.color, roleId: null, alive: true, ghost: false, connected: !p.bot, state: {},
          bot: !!p.bot, // 체험 모드 봇: 연결 끊긴 사람처럼 멈춰 있다(입력 없음·킬 대상·회의 기권), 미션 없음
          cooldowns: {}, // { abilityId: readyAt(ms) } — 서버만 안다
          missions: [], missionSession: null, missionStarts: [], // 미션 (systems/missions.js)
          abilityUses: {}, // { abilityId: 사용 횟수 } — 능력 uses 제한
          vent: null, ventAt: -Infinity, // 벤트 안이면 벤트 id (systems/vents.js)
          infection: null, // { stage: 'incubating' | 'sick' } (systems/infection.js)
          stats: { kills: 0, missionsDone: 0 }, // 결과 화면 통계
          x: 0, y: 0, facing: 1, roomId: null, // 이동 상태 (px)
        };
        initMovementState(pl);
        return [p.id, pl];
      }),
    );
    this.phase = PHASE.LOBBY;
    this.emergency = null; // { readyAt }
    this.meeting = null; // { cause, callerId, bodyId, bodyRoomId, startedAt, votes: Map, earlyEnd, outcome } (systems/meeting.js)
    this.ventFx = []; // 벤트 출입 연출 [{x,y,at,kind:'enter'|'exit',id,color,facing}]
    this.shotFx = []; // 총격 연출 [{id,x1,y1,x2,y2,at}] (능력 fx 'shot')
    this.shotSeq = 0;
    this.cooldownPausedAt = null; // 회의 중이면 능력 쿨타임이 멈춘 시각 (systems/abilities.js)
    this.declaredWin = null; // 직업 훅이 선언한 승리(사이코패스 추방 등) — 다음 승패 판정에서 우선
    this.round = 0;
    /** @type {Array<{id,playerId,color,x,y,roomId}>} 시체 (스냅샷엔 시야 안의 것만, 색·좌표만) */
    this.bodies = [];
    this.sandPiles = []; // 질식 자리 모래 더미(사막 — 장식, 판 내내 남는다) [{id,x,y,at}]
    this.sandSeq = 0;
    this.hatchFx = []; // 에어록 해치 열림 연출 [{airlockId,side,x,y,at}]
    this.marks = new Map(); // 직업 표식 (systems/marks.js) — 군기 등
    this.bellyChat = new Map(); // 삼킨 사람 id → 배 속 채팅 기록 (systems/belly.js · 회의마다 비움)
    this.bodySeq = 0;
    this.missionStats = { done: 0, total: 0 }; // 진짜 미션 단계 진행도
    this.meetingProgress = { done: 0, total: 0 }; // missionBarMode='meeting'용 고정값
    this.result = null; // { winner, reason }
    this.lastMeetingResult = null; // 회의 결과 공개본 (재접속 fullState용)
    this.spectating = false; // 관전하는 사람이 있으면 틱마다 관전 스냅샷을 만든다(lobby가 켜고 끔)
    this.disposed = false;
  }

  /**
   * 관전 시점: 직업도 미션도 없는 "유령". buildSnapshot이 이 자리로 유령 시점(전원·모든 시체)을 만들고,
   * 직업(roleId 없음)·쿨타임·미션·폭탄 등 본인 정보는 비어 있다. 회의 카드도 이 자리로 만든다(직업 없음·투표 불가).
   */
  spectatorView() {
    if (!this._spectator) {
      const e = this.map.emergency ?? { x: this.map.width / 2, y: this.map.height / 2 };
      const ts = this.map.tileSize ?? 32;
      this._spectator = {
        id: '__spectator', name: '', alive: false, ghost: true, roleId: null, connected: true, state: {}, cooldowns: {}, abilityUses: {},
        missions: [], vent: null, infection: null, lastSeq: -1, x: e.x * ts, y: e.y * ts, facing: 1, roomId: null, spectator: true,
      };
    }
    return this._spectator;
  }

  now() {
    return this.clock.now();
  }

  /* ───────── 조회 ───────── */

  getPlayer(id) {
    return this.players.get(id) ?? null;
  }

  getRoleOf(player) {
    return player?.roleId ? getRole(player.roleId) : null;
  }

  playerList() {
    return [...this.players.values()];
  }

  /** 직업 훅에 넘길 컨텍스트 */
  ctxFor(player, extra = {}) {
    return { game: this, player, now: this.now(), sendPrivate: (msg) => this.emit('private', { playerId: player.id, msg }), ...extra };
  }

  /** 한 동작(능력 사용 등)이 다 끝난 뒤 실행할 일을 예약한다. 훅 안에서 페이즈를 바꾸고 싶을 때 쓴다 */
  afterAction(fn) {
    this.pendingActions.push(fn);
  }

  flushActions() {
    while (this.pendingActions.length) {
      const fn = this.pendingActions.shift();
      if (this.disposed) { this.pendingActions.length = 0; return; }
      try { fn(); } catch (e) { this.log.error?.('[game] 예약 동작 오류', e); }
    }
  }

  /** 서버 난수 0..n-1 (테스트는 rand 주입) */
  randInt(n) {
    return this.rand ? this.rand(n) : randomInt(n);
  }

  /** ms(실제 시간) → 배속 적용 */
  scaled(ms) {
    return ms / this.timeScale;
  }

  /** 모든 플레이어에게 직업 훅 호출 (직업 ID로 분기하지 않는다) */
  callHookAll(hookName, extra = {}) {
    for (const p of this.players.values()) {
      if (p.roleId) callRoleHook(p.roleId, hookName, this.ctxFor(p, extra));
    }
  }

  /* ───────── 상태머신 ───────── */

  canTransition(to) {
    return (PHASE_TRANSITIONS[this.phase] ?? []).includes(to);
  }

  /**
   * 페이즈 전환. 허용되지 않은 전환은 거부하고 로그를 남긴다.
   * @returns {boolean}
   */
  transition(to, data = {}) {
    if (this.disposed) return false;
    if (!this.canTransition(to)) {
      this.log.warn?.(`[game] 거부된 페이즈 전환: ${this.phase} → ${to}`);
      return false;
    }
    const prev = this.phase;
    this.timer.cancel();
    if (prev === PHASE.PLAYING) this.stopTicker();
    this.phase = to;
    const enter = this.enterHandlers[to];
    const outData = enter.call(this, prev, data) ?? {};
    this.emit('phase', { phase: to, prev, endsAt: this.timer.endsAt, data: outData });
    if (to === PHASE.LOBBY) {
      this.emit('ended', {});
      this.dispose(); // 대기실로 돌아가면 이 Game 인스턴스는 끝
    }
    return true;
  }

  start() {
    return this.transition(PHASE.ROLE_REVEAL);
  }

  /** 페이즈별 진입 처리. 반환값은 클라에 보낼 공개 데이터(직업 정보 금지). */
  enterHandlers = {
    [PHASE.ROLE_REVEAL]() {
      const assignment = this.fixedRoles ?? assignRoles(this.playerList(), this.settings, { rand: this.rand });
      for (const [pid, roleId] of assignment) this.players.get(pid).roleId = roleId;
      assignLovers(this); // 특수: 연인 한 쌍(설정 loversPairs)
      this.callHookAll('onAssigned');
      this.emit('rolesAssigned', {});
      this.timer.start(this.scaled(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS), () => this.transition(PHASE.PLAYING));
      return { countdownMs: TIMING.ROLE_REVEAL_COUNTDOWN_MS, showMs: TIMING.ROLE_REVEAL_SHOW_MS, introMs: TIMING.MAP_INTRO_MS };
    },

    [PHASE.PLAYING](prev) {
      const now = this.now();
      if (prev === PHASE.ROLE_REVEAL) {
        initEmergency(this, now);
        initAbilityCooldowns(this, now); // 킬은 killInitialCooldown부터
        initSabotage(this, now);
        initBoulders(this, now); // 돌 굴리기(사원)
        initBombs(this); // 폭탄(폭탄마)
        assignMissions(this); // 진짜/가짜 목록 배정 + 각자에게 missionAssigned
      } else if (prev === PHASE.MEETING_RESULT) {
        onMeetingEnded(this, now); // 긴급 공용 쿨타임 시작 — 원인(신고/긴급) 무관
        const paused = resumeCooldowns(this, now); // 회의 동안 멈춰 있던 능력 쿨타임을 이어서
        resumeBombs(this, paused, now); // 폭탄 시계도 이어서(5초 미만이면 5초로)
        resetAbilityCooldowns(this, { onlyAbility: 'kill' }, now); // 킬 쿨타임은 일반 쿨타임(killCooldown)으로 재시작
        advanceInfections(this); // 이번 회의에서 감염된 사람은 이제 발병(초록 연출)
        clearBodies(this);
        tickPointers(this, now); // 시체가 사라졌으니 시체 화살표는 끝(장의사 추적 쿨타임 시작)
        for (const p of this.players.values()) p.roundKills = 0; // 탐정: "이번 라운드에 죽였나"는 회의마다 새로
        afterMeetingSabotage(this, now); // 사보타주 공용 쿨타임 다시
        afterMeetingBoulders(this, now);
        clearMarks(this); // 표식은 "다음 회의까지" — 회의가 끝나면 사라진다
      }
      this.meeting = null;
      exitAllVents(this);
      this.ventFx = [];
      this.shotFx = [];
      this.round += 1;
      placeAtSpawns(this); // 라운드 시작마다 허브 긴급 버튼 둘레에 원형 배치
      initAir(this); // 라운드 시작 = 모두 기지 안(사막 기지 — 산소통·에어록 통과 초기화)
      this.practice?.place(this); // 체험 모드: 봇은 제자리, 나는 반대편 봇과 마주 보게
      this.callHookAll('onRoundStart', { round: this.round });
      this.startTicker();
      return { round: this.round, emergencyReadyAt: this.emergency.readyAt };
    },

    [PHASE.MEETING_DISCUSS](prev, data) {
      // 시작 처리(이동·미션·벤트 정지, 진행도 고정, onMeetingStart)는 systems/meeting.js
      pauseCooldowns(this); // 회의 동안 능력 쿨타임 정지
      cancelSabotageForMeeting(this); // 위기 취소 + 문 열기
      cancelBouldersForMeeting(this); // 굴러가던 돌은 사라진다
      beginMeeting(this, data);
      this.emit('meetingStart', {});
      // discussTime = 0이면 callMeeting이 곧바로 VOTE로 넘긴다
      if (this.settings.discussTime > 0) this.timer.start(this.scaled(this.settings.discussTime * SEC), () => this.transition(PHASE.MEETING_VOTE));
      return { cause: this.meeting.cause, callerId: this.meeting.callerId };
    },

    [PHASE.MEETING_VOTE]() {
      whistleOnVote(this); // 휘슬블로어 시체가 신고됐으면 한 명에게만 범인을 알린다
      this.timer.start(this.scaled(this.settings.voteTime * SEC), () => this.transition(PHASE.MEETING_RESULT));
      // 이미 투표할 사람이 없으면(전원 끊김 등) 바로 조기 종료 판정
      checkAllVoted(this);
      return { cause: this.meeting?.cause };
    },

    [PHASE.MEETING_RESULT]() {
      const r = resolveMeeting(this);
      const result = publicResult(this, r);
      this.lastMeetingResult = result;
      this.emit('meetingResult', { result });
      this.timer.start(this.scaled(TIMING.MEETING_RESULT_MS), () => this.afterMeeting());
      return { ejectedId: result.ejectedId, reason: result.reason };
    },

    [PHASE.GAME_OVER](prev, data) {
      this.result = { winner: data.winner ?? null, reason: data.reason ?? null };
      if (data.winnerIds) { this.result.winnerIds = data.winnerIds; this.result.winnerName = data.winnerName ?? null; } // 중립 단독 승리
      return { ...this.result };
    },

    [PHASE.LOBBY]() {
      this.timer.cancel();
      return {};
    },
  };

  /* ───────── 회의 ───────── */

  /**
   * 회의 소집(검증이 끝난 뒤의 공통 진입점). 긴급 버튼은 공용 쿨타임 검사, 시체 신고는 쿨타임 무시.
   * 거리·시체·벤트 검증은 systems/meeting.js의 reportBody/callEmergency가 한다(디버그는 바로 이걸 부른다).
   * 서버는 단일 스레드라 먼저 처리된 요청이 회의를 열고, 다음 요청은 페이즈가 달라 거부된다.
   * @returns {{ ok: boolean, reason?: string }}
   */
  callMeeting(cause, callerId, extra = {}) {
    const now = this.now();
    if (this.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
    if (cause === MEETING_CAUSE.EMERGENCY) {
      if (!canCallEmergency(this, now)) return { ok: false, reason: 'emergencyCooldown', remainingMs: emergencyRemainingMs(this, now) };
    } else if (cause === MEETING_CAUSE.REPORT) {
      if (!canReportBody(this)) return { ok: false, reason: 'phase' };
    } else {
      return { ok: false, reason: 'badCause' };
    }
    const caller = this.getPlayer(callerId);
    if (!caller || !isActive(caller)) return { ok: false, reason: 'notAlive' };
    // 배 속 사람은 회의가 열리는 순간 소화된다(시체 없음). 그걸로 승패가 나면 GAME_OVER
    const digested = digestAll(this, killPlayer);
    if (digested.length && checkGameEnd(this)) return { ok: true, gameOver: true };
    // 역병 발병자는 회의가 열리는 순간 쓰러진다. 그걸로 승패가 나면 회의 대신 GAME_OVER
    const plague = plagueDeaths(this);
    if (plague.length && checkGameEnd(this)) return { ok: true, gameOver: true };
    this.transition(PHASE.MEETING_DISCUSS, { cause, callerId, bodyId: extra.bodyId, plagueDeathIds: plague.map((p) => p.id), digestedIds: digested.map((p) => p.id) });
    if (this.phase === PHASE.MEETING_DISCUSS && this.settings.discussTime === 0) this.transition(PHASE.MEETING_VOTE);
    return { ok: true };
  }

  /** C→S report */
  report(playerId) {
    return reportBody(this, playerId);
  }

  /** C→S emergency */
  emergencyButton(playerId) {
    return callEmergency(this, playerId);
  }

  /** 직업 훅용: 검증 없이 신고 회의를 연다 (캐나다 거위 — 죽인 사람이 즉시 신고) */
  forceReport(callerId, bodyId) {
    if (this.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
    return this.callMeeting(MEETING_CAUSE.REPORT, callerId, { bodyId });
  }

  /** C→S vote */
  vote(playerId, target) {
    return castVote(this, playerId, target);
  }

  /** C→S skipDiscuss */
  skipDiscuss(playerId, on) {
    return requestSkipDiscuss(this, playerId, on);
  }

  /** C→S vent */
  vent(playerId, msg) {
    return ventAction(this, playerId, msg);
  }

  /** 결과를 보여 준 뒤: 승패가 났으면 GAME_OVER, 아니면 PLAYING 복귀(시체 정리·허브·쿨타임은 PLAYING 진입에서) */
  afterMeeting() {
    if (this.phase !== PHASE.MEETING_RESULT) return;
    if (!checkGameEnd(this)) this.transition(PHASE.PLAYING);
  }

  /** 시민(진짜 미션) 단계 진행도 */
  missionProgress() {
    return { ...this.missionStats };
  }

  /**
   * 직업 훅이 승리를 선언한다(예: 사이코패스 추방). 바로 끝내지 않고 다음 checkGameEnd에서 우선 적용된다
   * (추방이면 결과 화면을 보여 준 뒤). @param {{winner, reason, winnerIds?, winnerName?}} win
   */
  declareWin(win) {
    if (!this.declaredWin) this.declaredWin = { ...win };
  }

  evaluateWin() {
    if (this.declaredWin) return this.declaredWin;
    const list = this.playerList();
    // 배 속 사람은 소화되기 전까지 자기 직업 진영의 산 사람으로 센다(판에서는 빠져 있어도).
    // → 아옵이 누군가를 삼켜도 마피아가 바로 동수 승리하지 않고, 마피아는 소화(회의)시키거나 아옵을 잡고 나온 사람까지 잡아야 한다.
    // 단, 아옵의 "혼자 남음"은 판에 있는 사람(activeCount)으로 본다 — 마지막 사람을 삼키면 바로 아옵 승리(11).
    const alive = list.filter((p) => p.alive);
    const lovers = list.filter((p) => p.loverId);
    const totalByCamp = countTotalByCamp(list, getRole);
    // 체험 모드에서 나와 봇이 모두 시민이면 맞설 상대가 처음부터 없다 → "마피아 없음 = 시민 승리"는 쓰지 않고 미션 승리만 남긴다
    const noOpponents = this.practice && !(totalByCamp.mafia > 0) && !list.some((p) => getRole(p.roleId)?.soloKiller);
    const win = checkWin({
      aliveByCamp: countAliveByCamp(alive, getRole),
      aliveCount: alive.length,
      activeCount: alive.filter(isActive).length,
      soloAlive: alive.filter((p) => isActive(p) && getRole(p.roleId)?.soloKiller).map((p) => ({ id: p.id, name: getRole(p.roleId).name })),
      loverIds: lovers.length === 2 && lovers.every((p) => p.alive) ? lovers.map((p) => p.id) : null,
      totalByCamp,
      missionProgress: this.missionProgress(),
      settings: this.settings,
    });
    if (!noOpponents) return win;
    const mp = this.missionProgress();
    return missionsReached(mp, this.settings) ? { winner: 'citizen', reason: 'missionsComplete' } : { winner: null, reason: null };
  }

  endGame(winner, reason) {
    return this.transition(PHASE.GAME_OVER, { winner, reason });
  }

  /* ───────── 이동 · 틱 · 스냅샷 ───────── */

  /** input 메시지. PLAYING이 아니면 무시. 유령도 움직인다(벽 무시) */
  handleInput(playerId, msg) {
    if (this.phase !== PHASE.PLAYING) return false;
    const p = this.players.get(playerId);
    if (!p || !p.connected || p.eatenBy) return false; // 배 속에선 못 움직인다
    return applyInput(p, msg);
  }

  /* ───────── 능력 · 킬 ───────── */

  /** useAbility 메시지 → 검증·실행 (systems/abilities.js) */
  useAbility(playerId, msg) {
    const r = useAbility(this, playerId, msg);
    this.flushActions(); // 훅이 예약한 일(예: 캐나다 거위 신고)은 킬 처리가 다 끝난 뒤
    return r;
  }

  /* ───────── 미션 ───────── */

  startMission(playerId, msg) {
    return startMission(this, playerId, msg);
  }

  submitMission(playerId, msg) {
    return submitMission(this, playerId, msg);
  }

  cancelMission(playerId) {
    return cancelMissionSession(this, this.getPlayer(playerId), 'cancelled');
  }

  /** 총격 연출(능력 fx 'shot'): 쏜 사람 → 맞은 사람. 스냅샷 shots로 근처 사람에게 */
  addShotFx(from, to) {
    this.shotFx.push({ id: ++this.shotSeq, x1: from.x, y1: from.y, x2: to.x, y2: to.y, at: this.now() });
  }

  /** 킬 파이프라인 (능력 정의의 use에서 호출) */
  /** 잠긴 능력 해금 (직업 훅에서) */
  unlockAbility(player, abilityId, readyInMs = 0) {
    unlockAbility(this, player, abilityId, readyInMs);
  }

  /**
   * 게임 중 직업 바꾸기(직업 훅에서 — 사이코소시오패스가 상대를 죽이면 사이코패스).
   * 직업 상태·해금·화살표·쿨타임은 새로, 미션·통계·생사는 그대로. 본인에게만 알린다(이벤트 roleChanged).
   */
  changeRole(player, roleId) {
    getRole(roleId); // 없는 직업이면 에러
    player.roleId = roleId;
    player.state = {};
    player.unlocked = undefined;
    player.pointers = undefined;
    player.waiting = undefined;
    player.abilityUses = {};
    const now = this.now();
    player.cooldowns = {};
    for (const a of getRole(roleId).abilities ?? []) player.cooldowns[a.id] = now;
    callRoleHook(roleId, 'onAssigned', this.ctxFor(player));
    this.emit('roleChanged', { playerId: player.id });
  }

  /** 사보타주 요청 (systems/sabotage.js) */
  requestSabotage(playerId, req) {
    const r = requestSabotage(this, playerId, req);
    this.flushActions();
    return r;
  }

  /** 회의 중 채팅 금지인가 (표식 mutes — lobby 채팅 처리에서 본다) */
  isMuted(playerId) {
    return isMuted(this, playerId);
  }

  kill(killer, victim, ability) {
    return performKill(this, killer, victim, ability);
  }

  /** 폭탄 심기(능력 정의의 use에서 — systems/bombs.js). 쿨타임은 능력 시스템이 건다 */
  plantBomb(bomber, target) {
    return plantBomb(this, bomber, target);
  }

  holdsBomb(player) {
    return !!bombHeldBy(this, player.id);
  }

  /** 폭탄 넘기기 요청 (C2S bombPass) */
  passBomb(playerId, targetId) {
    return passBomb(this, playerId, targetId);
  }

  /** 삼키기 (능력 정의의 use에서 호출 — systems/belly.js). 쿨타임은 능력 시스템이 건다 */
  swallow(eater, victim) {
    const r = swallow(this, eater, victim);
    eater.stats.kills += 1;
    eater.roundKills = (eater.roundKills ?? 0) + 1;
    checkGameEnd(this);
    return r;
  }

  /** 이번 판에 있는 마피아팀이 아닌 직업(중복 없이, 죽은 사람 포함) — 저격수가 고르는 목록 */
  guessableRoles() {
    const seen = new Map();
    for (const p of this.players.values()) {
      const r = this.getRoleOf(p);
      if (r && r.team !== 'mafia' && !seen.has(r.id)) seen.set(r.id, { id: r.id, name: r.name, team: r.team, iconId: r.iconId ?? null });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')); // 이름순 — 자리 순서가 새지 않게
  }

  bellySizeOf(id) {
    let n = 0;
    for (const p of this.players.values()) if (p.eatenBy === id) n += 1;
    return n;
  }

  /** 배 속 채팅 무리 (lobby 채팅) */
  bellyGroup(playerId) {
    return bellyGroup(this, playerId);
  }

  startTicker() {
    this.stopTicker();
    this.lastTickAt = this.now();
    const interval = 1000 / WORLD.TICK_HZ;
    const loop = () => {
      this.tickHandle = null;
      if (this.disposed || this.phase !== PHASE.PLAYING) return;
      try {
        this.tick();
        this.tickErrors = 0;
      } catch (e) {
        // 한 틱의 오류로 서버 전체(다른 방 포함)가 죽지 않게 한다. 연속으로 터지면 이 방만 정리
        this.log.error?.('[game] 틱 오류', e);
        if (++this.tickErrors >= 5) { this.fail(e, 'tick'); return; }
      }
      if (!this.disposed && this.phase === PHASE.PLAYING && !this.tickHandle) this.tickHandle = this._setTimeout(loop, interval);
    };
    this.tick(); // 시작 위치를 바로 알려준다
    this.tickHandle = this._setTimeout(loop, interval);
  }

  stopTicker() {
    if (this.tickHandle !== null) this._clearTimeout(this.tickHandle);
    this.tickHandle = null;
  }

  /** 서버 시간 dt로 한 틱 진행 + 수신자별 스냅샷 발행 */
  tick() {
    const t0 = performance.now();
    this.tickInner();
    const ms = performance.now() - t0;
    metrics.ticks += 1;
    metrics.tickMsTotal += ms;
    if (ms > metrics.tickMsMax) metrics.tickMsMax = ms;
    // 예산: 틱 간격(50ms)의 절반. 넘으면 경고 (10초에 한 번만 기록)
    if (ms > 500 / WORLD.TICK_HZ) {
      metrics.ticksOverBudget += 1;
      const wall = Date.now();
      if (wall - metrics.lastWarnAt > 10000) { metrics.lastWarnAt = wall; this.log.warn?.('[game] 틱 예산 초과', { ms: Math.round(ms * 10) / 10, players: this.players.size }); }
    }
  }

  tickInner() {
    const now = this.now();
    const dt = Math.min(WORLD.MAX_DT, Math.max(0, (now - this.lastTickAt) / 1000));
    this.lastTickAt = now;
    for (const p of this.players.values()) p.speedMul = speedMulOf(this, p); // 포자·빈 산소통 (클라 예측도 self.speedMul)
    stepMovement(this, dt, now);
    tickAir(this, dt, now); // 에어록 통과 · 산소통 · 질식(사막)
    tickBelly(this); // 배 속 사람은 삼킨 사람을 따라간다
    tickMissionSessions(this, now);
    tickSabotage(this, now);
    if (this.phase !== PHASE.PLAYING) return; // 사보타주 시간 초과로 게임이 끝났다
    tickBoulders(this, now); // 굴러가는 돌에 치이면 가루(사원)
    if (this.phase !== PHASE.PLAYING) return;
    tickBombs(this, now); // 폭탄 폭발(폭탄마)
    tickPointers(this, now); // 화살표 대상이 사라졌나(장의사 추적·영매사 유령 위치)
    if (this.phase !== PHASE.PLAYING) return;
    enforceVentLimits(this, now); // 체류 제한(직업 ventMaxSec) — 시간이 다 되면 강제로 나온다
    pruneVentFx(this, now);
    if (this.shotFx.length) this.shotFx = this.shotFx.filter((f) => now - f.at < SHOT.FX_MS);
    this.tickNo += 1;
    this.lastTickNow = now;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      this.emit('snapshot', { playerId: p.id, msg: this.buildSnapshot(p) });
    }
    if (this.spectating) this.emit('spectatorSnapshot', { msg: this.buildSnapshot(this.spectatorView()) }); // 관전: 한 번 만들어 모두에게
  }

  /**
   * 수신자별 스냅샷. 직업·미션·닉네임은 절대 넣지 않는다(직업은 roomState의 getVisibleRoleInfo 경유).
   *  - 살아있는 사람: 시야(반경 + 벽 DDA) 안의 "살아있는" 플레이어와 시체만. 유령은 위치·존재 모두 빠진다.
   *  - 유령: 시야 제한 없이 전원(유령 포함, ghost 표시) + 모든 시체.
   */
  buildSnapshot(viewer) {
    const KILL_FX_MS = 400;
    const r1 = (v) => Math.round(v * 10) / 10;
    const now = this.now();
    const ghostView = !viewer.alive;
    // 배 속: 삼킨 사람의 눈으로 본다(위치는 tickBelly가 맞춰 둔다)
    const eye = viewer.eatenBy ? this.getPlayer(viewer.eatenBy) ?? viewer : viewer;
    const role = this.getRoleOf(eye);
    const baseRadius = role ? visionRadiusTiles(role, this.settings) : 0;
    const dim = visionMulOf(this, eye); // 시야 위기(시민만) × 빈 산소통(바깥)
    const radius = dim < 1 ? Math.max(SABOTAGE.BLACKOUT_MIN_TILES, baseRadius * dim) : baseRadius;
    const others = [];
    for (const p of this.players.values()) {
      // 연결이 끊긴 사람도 평소와 똑같이 보인다(그 자리에 멈춰 있을 뿐) — 끊김 여부는 정보로 새지 않는다
      if (p.id === viewer.id) continue;
      if (p.eatenBy) continue; // 배 속 사람은 아무에게도 보이지 않는다(유령에게도 — 자리가 삼킨 사람과 겹친다)
      if (!ghostView && (!p.alive || p.vent || inHatch(this, p) || !canSee(this.grid, viewer, p, radius))) continue;
      const o = { id: p.id, x: r1(p.x), y: r1(p.y), facing: p.facing, moving: p.moving };
      if (!p.alive) o.ghost = true; // 유령 수신자에게만 도달한다
      if (p.vent) o.inVent = true; // 벤트 안 — 유령 수신자에게만 도달한다
      if (p.missionSession) o.busy = true; // "작업 중" — 진짜/가짜 구분 없음
      if (onGondola(this, p)) o.cable = true; // 곤돌라 안(협곡) — 곤돌라와 함께 그린다
      if (isSick(p)) o.infected = true; // 역병 발병 — 모두에게 보이는 초록 연출
      const mark = markVisibleTo(this, viewer, p.id); // 표식은 붙인 사람과 유령에게만
      if (mark) o.mark = mark;
      if (bombVisibleOn(this, viewer, p)) o.bomb = true; // 폭탄을 든 사람 — 심은 사람과 유령에게만
      others.push(o);
    }
    const bodies = [];
    for (const b of this.bodies) {
      if (!ghostView && !canSee(this.grid, viewer, b, radius)) continue;
      const out = { id: b.id, color: b.color, x: r1(b.x), y: r1(b.y) };
      // 방금 생긴 시체: 클라가 튀김 연출을 한다 (그 순간 시체가 보이는 사람에게만 — 시체와 같은 시야 규칙)
      if (now - (b.createdAt ?? -Infinity) < KILL_FX_MS) out.fresh = true;
      if (infectionVisibleTo(this, viewer, b)) out.infected = true; // 감염 표식은 감염시킨 팀에게만
      if (b.burnt) out.burnt = true; // 폭탄에 탄 시체 — 신고 불가
      bodies.push(out);
    }
    // 모래 더미(질식 자리 — 장식): 시체와 같은 시야 규칙, 쌓이는 연출용 age
    const sand = [];
    for (const s of this.sandPiles ?? []) if (ghostView || canSee(this.grid, viewer, s, radius)) sand.push({ id: s.id, x: r1(s.x), y: r1(s.y), age: Math.round(now - s.at) });
    const hatchFx = [];
    for (const f of this.hatchFx ?? []) if (ghostView || canSee(this.grid, viewer, f, radius)) hatchFx.push({ id: f.airlockId, side: f.side, age: Math.round(now - f.at) });
    const ventFx = [];
    for (const f of this.ventFx) {
      if (ghostView || canSee(this.grid, viewer, f, radius)) ventFx.push({ x: r1(f.x), y: r1(f.y), age: Math.round(now - f.at), kind: f.kind, id: f.id, color: f.color, facing: f.facing });
    }
    // 총격: 들리는 거리 안이면 소리용 거리(d, 타일)만, 양 끝 중 하나라도 보이면 좌표까지(유령은 전부)
    const shots = [];
    const ts = WORLD.TILE;
    for (const f of this.shotFx) {
      const d = Math.hypot(f.x1 - viewer.x, f.y1 - viewer.y) / ts;
      const seen = ghostView || canSee(this.grid, viewer, { x: f.x1, y: f.y1 }, radius) || canSee(this.grid, viewer, { x: f.x2, y: f.y2 }, radius);
      if (!seen && d > SHOT.HEAR_TILES) continue;
      const s = { id: f.id, age: Math.round(now - f.at), d: Math.round(d * 10) / 10 };
      if (seen) Object.assign(s, { x1: r1(f.x1), y1: r1(f.y1), x2: r1(f.x2), y2: r1(f.y2) });
      shots.push(s);
    }
    const booms = bombFxFor(this, viewer, radius, now);
    const bomb = bombSelf(this, viewer, now);
    const ventLeft = ventTimeLeft(this, viewer, now);
    const pointers = pointersFor(this, viewer, now);
    const waiting = viewer.waiting ? Object.keys(viewer.waiting) : [];
    const snap = {
      t: S2C.SNAPSHOT,
      tick: this.tickNo,
      st: Math.round(this.lastTickNow ?? now), // 서버 시각(ms) — 클라 보간 시간축
      ack: viewer.lastSeq,
      phase: this.phase,
      self: {
        x: r1(viewer.x), y: r1(viewer.y), roomId: viewer.roomId, alive: viewer.alive,
        cooldowns: cooldownRemaining(viewer, now, this.cooldownPausedAt), uses: usesLeft(this, viewer), vent: viewer.vent,
        ...(isSick(viewer) ? { infected: true } : {}),
        ...(viewer.alive && viewer.whistleTo ? { whistleTo: viewer.whistleTo } : {}), // 휘슬 건 사람(본인만 — 발밑 파란 표시)
        ...(pointers ? { pointers } : {}), // 능력 화살표(본인만 — 장의사 추적·영매사 유령·스토커)
        ...(waiting.length ? { waiting } : {}), // 대기 중인 능력(화살표가 끝나야 쿨타임이 돈다)
        ...(bomb ? { bomb } : {}), // 내가 든 폭탄(알아챈 뒤부터, 본인만)
        ...(!viewer.spectator && emergencyLeft(this, viewer) !== null ? { emergencyLeft: emergencyLeft(this, viewer) } : {}), // 남은 긴급 회의 횟수(본인만, 무제한이면 없음)
        ...(ventLeft ? { ventLeft: ventLeft.left, ventTotal: ventLeft.total } : {}), // 벤트 체류 남은 시간(본인만 — 기계공)
        ...(viewer.eatenBy ? { eatenBy: viewer.eatenBy, visionTiles: baseRadius } : {}),
        ...(this.bellySizeOf(viewer.id) ? { belly: this.bellySizeOf(viewer.id) } : {}), // 삼킨 사람에게만: 배 속 인원 // 배 속 — 클라는 나를 그리지 않고 삼킨 사람을 따라간다
        ...(viewer.unlocked ? { unlocked: Object.keys(viewer.unlocked) } : {}),
        ...airSnapshot(this, viewer),
      },
      others,
      bodies,
      emergencyRemainingMs: Math.round(emergencyRemainingMs(this, now)), // 공용 정보(누출 아님)
    };
    Object.assign(snap, sabotageSnapshot(this, viewer, now));
    Object.assign(snap, boulderSnapshot(this, viewer, !!this.getRoleOf(viewer)?.canSabotage, now));
    if (ventFx.length) snap.ventFx = ventFx;
    if (sand.length) snap.sandPiles = sand;
    if (hatchFx.length) snap.hatchFx = hatchFx;
    if (shots.length) snap.shots = shots;
    if (booms.length) snap.booms = booms;
    const progress = progressForSnapshot(this); // missionBarMode에 따라 (숨김이면 없음)
    if (progress) snap.progress = progress;
    return snap;
  }

  /* ───────── 플레이어 이탈 / 정리 ───────── */

  /**
   * 연결 끊김/복귀 (재접속 유예 중). 끊긴 사람은 그 자리에 멈추고(입력 0), 다른 사람에게는 평소처럼 보이며 킬 당할 수 있다.
   * 진행 중이던 미션 세션은 취소. 회의 중이면 투표 기권 취급으로 회의가 멈추지 않게 한다(돌아오면 아직 투표 가능).
   */
  setConnected(id, on) {
    const p = this.players.get(id);
    if (!p || p.connected === on) return;
    p.connected = on;
    if (on) {
      // 복귀한 클라는 입력 번호(seq)를 처음부터 다시 센다(새로고침했을 수도 있으니) — 서버 쪽 순서 기록도 초기화
      p.lastQueuedSeq = -1;
      p.lastSeq = -1;
      p.inputQueue.length = 0;
      return;
    }
    p.inputQueue.length = 0;
    p.moveBudget = 0;
    p.moving = false;
    if (p.missionSession) cancelMissionSession(this, p, 'disconnected');
    if (this.meeting) {
      checkAllVoted(this);
      if (this.phase === PHASE.MEETING_DISCUSS) { emitDiscussSkip(this); checkDiscussSkip(this); }
    }
  }

  /** 방 단위 치명 오류: 기록하고 lobby에 알린다(lobby가 방만 정리). 프로세스는 살아 있다 */
  fail(error, where = 'game') {
    if (this.disposed) return;
    this.log.error?.(`[game] 방 오류(${where})`, error);
    this.stopTicker();
    this.timer.cancel();
    this.emit('fatal', { error, where });
  }

  /** 퇴장 처리(나가기·강퇴·재접속 유예 초과): 게임에서 제거하고 승패를 다시 본다 */
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    removePlayerMissions(this, p); // 미완료 진짜 단계만 total에서 뺀다
    releaseBelly(this, p); // 삼킨 사람이 나가면 배 속 사람은 그 자리에서 나온다
    const lover = p.loverId ? this.players.get(p.loverId) : null;
    if (lover) lover.loverId = null; // 짝이 나가면 연인 관계도 끝
    this.players.delete(id);
    if (checkGameEnd(this)) return;
    checkAllVoted(this); // 회의 중이면: 남은 산 사람이 다 투표했는지 (끊긴 사람 때문에 멈추지 않게)
    if (this.phase === PHASE.MEETING_DISCUSS) { emitDiscussSkip(this); checkDiscussSkip(this); } // 필요한 수가 줄었을 수 있다
  }

  dispose() {
    this.stopTicker();
    this.timer.cancel();
    this.disposed = true;
    this.removeAllListeners('phase');
    this.removeAllListeners('rolesAssigned');
    this.removeAllListeners('private');
    this.removeAllListeners('broadcast');
    this.removeAllListeners('ended');
    this.removeAllListeners('snapshot');
    this.removeAllListeners('spectatorSnapshot');
    this.removeAllListeners('death');
    this.removeAllListeners('meetingStart');
    this.removeAllListeners('voteStatus');
    this.removeAllListeners('meetingResult');
    this.removeAllListeners('discussSkip');
    this.removeAllListeners('fatal');
    this.pendingActions.length = 0;
  }
}
