// Game — 한 판의 게임 상태와 페이즈 상태머신.
// 네트워크를 모른다. 바깥(lobby.js)에는 이벤트로만 알린다:
//   'phase'         { phase, prev, endsAt, data }
//   'rolesAssigned' { }                (직업 배정 직후. 개별 전송은 lobby가 getVisibleRoleInfo로 필터)
//   'ended'         { }                (LOBBY로 복귀 → 방이 Game을 정리)
//   'snapshot'      { playerId, msg }  (PLAYING 중 20Hz, 수신자별로 시야 필터 적용)
//   'death'         { playerId }       (사망 → lobby가 본인에게만 youDied, 유령들에게 상태 갱신)
import { EventEmitter } from 'node:events';
import { PHASE, PHASE_TRANSITIONS, TIMING, MEETING_CAUSE, WORLD, DEFAULT_MAP_ID, S2C } from '../shared/constants.js';
import { makeGrid } from '../shared/physics.js';
import { getMap } from './map/index.js';
import { applyInput, stepMovement, placeAtSpawns, initMovementState } from './systems/movement.js';
import { canSee, visionRadiusTiles } from './systems/vision.js';
import { PhaseTimer } from './phaseTimer.js';
import { assignRoles, getRole, callRoleHook } from './roles/index.js';
import { initEmergency, onMeetingEnded, canCallEmergency, canReportBody, emergencyRemainingMs } from './emergency.js';
import { checkWin, countAliveByCamp } from './systems/winCheck.js';
import { initAbilityCooldowns, useAbility, cooldownRemaining } from './systems/abilities.js';
import { performKill } from './systems/kill.js';
import { checkGameEnd } from './systems/gameEnd.js';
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
   */
  constructor({ players, settings, clock = {}, rand, log = console, map }) {
    super();
    this.settings = Object.freeze({ ...settings });
    this.clock = { now: clock.now ?? Date.now };
    this._setTimeout = clock.setTimeout ?? setTimeout;
    this._clearTimeout = clock.clearTimeout ?? clearTimeout;
    this.timer = new PhaseTimer(clock);
    this.map = map ?? getMap(DEFAULT_MAP_ID);
    this.grid = makeGrid(this.map);
    this.tickNo = 0;
    this.tickHandle = null;
    this.lastTickAt = 0;
    this.rand = rand;
    this.log = log;

    /** @type {Map<string, {id,name,color,roleId,alive,connected,state:object}>} */
    this.players = new Map(
      players.map((p) => {
        const pl = {
          id: p.id, name: p.name, color: p.color, roleId: null, alive: true, ghost: false, connected: true, state: {},
          cooldowns: {}, // { abilityId: readyAt(ms) } — 서버만 안다
          missions: [], missionSession: null, missionStarts: [], // 미션 (systems/missions.js)
          x: 0, y: 0, facing: 1, roomId: null, // 이동 상태 (px)
        };
        initMovementState(pl);
        return [p.id, pl];
      }),
    );
    this.phase = PHASE.LOBBY;
    this.emergency = null; // { readyAt }
    this.meeting = null; // { cause, callerId, bodyId, startedAt, votes }
    this.round = 0;
    /** @type {Array<{id,playerId,color,x,y,roomId}>} 시체 (스냅샷엔 시야 안의 것만, 색·좌표만) */
    this.bodies = [];
    this.bodySeq = 0;
    this.missionStats = { done: 0, total: 0 }; // 진짜 미션 단계 진행도
    this.meetingProgress = { done: 0, total: 0 }; // missionBarMode='meeting'용 고정값
    this.result = null; // { winner, reason }
    this.disposed = false;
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
      const assignment = assignRoles(this.playerList(), this.settings, { rand: this.rand });
      for (const [pid, roleId] of assignment) this.players.get(pid).roleId = roleId;
      this.callHookAll('onAssigned');
      this.emit('rolesAssigned', {});
      this.timer.start(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS, () => this.transition(PHASE.PLAYING));
      return { countdownMs: TIMING.ROLE_REVEAL_COUNTDOWN_MS, showMs: TIMING.ROLE_REVEAL_SHOW_MS };
    },

    [PHASE.PLAYING](prev) {
      const now = this.now();
      if (prev === PHASE.ROLE_REVEAL) {
        initEmergency(this, now);
        initAbilityCooldowns(this, now); // 킬은 killInitialCooldown부터
        assignMissions(this); // 진짜/가짜 목록 배정 + 각자에게 missionAssigned
      } else if (prev === PHASE.MEETING_RESULT) {
        onMeetingEnded(this, now); // 원인(신고/긴급) 무관
        // TODO(5단계): resetAbilityCooldowns(this, { onlyAbility: 'kill' }); clearBodies(this);
      }
      this.meeting = null;
      this.round += 1;
      placeAtSpawns(this); // 라운드 시작마다 허브 긴급 버튼 둘레에 원형 배치
      this.callHookAll('onRoundStart', { round: this.round });
      this.startTicker();
      return { round: this.round, emergencyReadyAt: this.emergency.readyAt };
    },

    [PHASE.MEETING_DISCUSS](prev, data) {
      this.meeting = {
        cause: data.cause,
        callerId: data.callerId ?? null,
        bodyId: data.bodyId ?? null,
        startedAt: this.now(),
        votes: new Map(),
      };
      this.callHookAll('onMeetingStart', { meeting: this.meeting });
      // TODO(5단계): cancelAllMissionSessions(this); snapshotProgressForMeeting(this);
      // TODO(5단계): 회의 UI용 생존자/사망자 목록
      this.timer.start(this.settings.discussTime * SEC, () => this.transition(PHASE.MEETING_VOTE));
      return { cause: this.meeting.cause, callerId: this.meeting.callerId };
    },

    [PHASE.MEETING_VOTE]() {
      // TODO(5단계): 투표 접수 (castVote)
      this.timer.start(this.settings.voteTime * SEC, () => this.transition(PHASE.MEETING_RESULT));
      return { cause: this.meeting?.cause };
    },

    [PHASE.MEETING_RESULT]() {
      const outcome = this.resolveVotes();
      this.callHookAll('onVoteResolved', { outcome });
      this.timer.start(TIMING.MEETING_RESULT_MS, () => this.afterMeeting());
      // 추방자 직업 공개 여부는 settings.revealRoleOnEject에 따라 lobby가 결정 (5단계)
      return { ejectedId: outcome.ejectedId, tie: outcome.tie };
    },

    [PHASE.GAME_OVER](prev, data) {
      this.result = { winner: data.winner ?? null, reason: data.reason ?? null };
      return { ...this.result };
    },

    [PHASE.LOBBY]() {
      this.timer.cancel();
      return {};
    },
  };

  /* ───────── 회의 ───────── */

  /**
   * 회의 소집. 긴급 버튼은 공용 쿨타임 검사, 시체 신고는 쿨타임 무시.
   * @returns {{ ok: boolean, reason?: string }}
   */
  callMeeting(cause, callerId, extra = {}) {
    const now = this.now();
    if (cause === MEETING_CAUSE.EMERGENCY) {
      if (!canCallEmergency(this, now)) return { ok: false, reason: 'emergencyCooldown', remainingMs: emergencyRemainingMs(this, now) };
    } else if (cause === MEETING_CAUSE.REPORT) {
      if (!canReportBody(this)) return { ok: false, reason: 'wrongPhase' };
      // TODO(3단계): 시체 존재/거리 검사
    } else {
      return { ok: false, reason: 'badCause' };
    }
    const caller = this.getPlayer(callerId);
    if (!caller || !caller.alive) return { ok: false, reason: 'notAlive' };
    this.transition(PHASE.MEETING_DISCUSS, { cause, callerId, bodyId: extra.bodyId });
    return { ok: true };
  }

  /** TODO(5단계): 실제 투표 집계 */
  resolveVotes() {
    return { ejectedId: null, tie: false, counts: {} };
  }

  afterMeeting() {
    const win = this.evaluateWin();
    if (win.winner) this.transition(PHASE.GAME_OVER, win);
    else this.transition(PHASE.PLAYING);
  }

  /** 시민(진짜 미션) 단계 진행도 */
  missionProgress() {
    return { ...this.missionStats };
  }

  evaluateWin() {
    return checkWin({
      aliveByCamp: countAliveByCamp(this.playerList(), getRole),
      missionProgress: this.missionProgress(),
      settings: this.settings,
    });
  }

  endGame(winner, reason) {
    return this.transition(PHASE.GAME_OVER, { winner, reason });
  }

  /* ───────── 이동 · 틱 · 스냅샷 ───────── */

  /** input 메시지. PLAYING이 아니면 무시. 유령도 움직인다(벽 무시) */
  handleInput(playerId, msg) {
    if (this.phase !== PHASE.PLAYING) return false;
    const p = this.players.get(playerId);
    if (!p || !p.connected) return false;
    return applyInput(p, msg);
  }

  /* ───────── 능력 · 킬 ───────── */

  /** useAbility 메시지 → 검증·실행 (systems/abilities.js) */
  useAbility(playerId, msg) {
    return useAbility(this, playerId, msg);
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

  /** 킬 파이프라인 (능력 정의의 use에서 호출) */
  kill(killer, victim, ability) {
    return performKill(this, killer, victim, ability);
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
      } catch (e) {
        // 한 틱의 오류로 서버 전체(다른 방 포함)가 죽지 않게 한다
        this.log.error?.('[game] 틱 오류', e);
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
    const now = this.now();
    const dt = Math.min(WORLD.MAX_DT, Math.max(0, (now - this.lastTickAt) / 1000));
    this.lastTickAt = now;
    stepMovement(this, dt, now);
    tickMissionSessions(this, now);
    this.tickNo += 1;
    this.lastTickNow = now;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      this.emit('snapshot', { playerId: p.id, msg: this.buildSnapshot(p) });
    }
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
    const role = this.getRoleOf(viewer);
    const radius = role ? visionRadiusTiles(role, this.settings) : 0;
    const others = [];
    for (const p of this.players.values()) {
      if (p.id === viewer.id || !p.connected) continue;
      if (!ghostView && (!p.alive || !canSee(this.grid, viewer, p, radius))) continue;
      const o = { id: p.id, x: r1(p.x), y: r1(p.y), facing: p.facing, moving: p.moving };
      if (!p.alive) o.ghost = true; // 유령 수신자에게만 도달한다
      if (p.missionSession) o.busy = true; // "작업 중" — 진짜/가짜 구분 없음
      others.push(o);
    }
    const bodies = [];
    for (const b of this.bodies) {
      if (!ghostView && !canSee(this.grid, viewer, b, radius)) continue;
      const out = { id: b.id, color: b.color, x: r1(b.x), y: r1(b.y) };
      // 방금 생긴 시체: 클라가 튀김 연출을 한다 (그 순간 시체가 보이는 사람에게만 — 시체와 같은 시야 규칙)
      if (now - (b.createdAt ?? -Infinity) < KILL_FX_MS) out.fresh = true;
      bodies.push(out);
    }
    const snap = {
      t: S2C.SNAPSHOT,
      tick: this.tickNo,
      st: Math.round(this.lastTickNow ?? now), // 서버 시각(ms) — 클라 보간 시간축
      ack: viewer.lastSeq,
      phase: this.phase,
      self: { x: r1(viewer.x), y: r1(viewer.y), roomId: viewer.roomId, alive: viewer.alive, cooldowns: cooldownRemaining(viewer, now) },
      others,
      bodies,
    };
    const progress = progressForSnapshot(this); // missionBarMode에 따라 (숨김이면 없음)
    if (progress) snap.progress = progress;
    return snap;
  }

  /* ───────── 플레이어 이탈 / 정리 ───────── */

  /** 연결이 끊긴 플레이어는 게임에서 제거(퇴장 처리)하고 승패를 다시 본다 (재접속 복구는 6단계) */
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    removePlayerMissions(this, p); // 미완료 진짜 단계만 total에서 뺀다
    this.players.delete(id);
    // TODO(6단계): 재접속 유예
    checkGameEnd(this);
  }

  dispose() {
    this.stopTicker();
    this.timer.cancel();
    this.disposed = true;
    this.removeAllListeners('phase');
    this.removeAllListeners('rolesAssigned');
    this.removeAllListeners('private');
    this.removeAllListeners('ended');
    this.removeAllListeners('snapshot');
    this.removeAllListeners('death');
  }
}
