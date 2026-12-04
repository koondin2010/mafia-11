// Game — 한 판의 게임 상태와 페이즈 상태머신.
// 네트워크를 모른다. 바깥(lobby.js)에는 이벤트로만 알린다:
//   'phase'         { phase, prev, endsAt, data }
//   'rolesAssigned' { }                (직업 배정 직후. 개별 전송은 lobby가 getVisibleRoleInfo로 필터)
//   'ended'         { }                (LOBBY로 복귀 → 방이 Game을 정리)
import { EventEmitter } from 'node:events';
import { PHASE, PHASE_TRANSITIONS, TIMING, MEETING_CAUSE } from '../shared/constants.js';
import { PhaseTimer } from './phaseTimer.js';
import { assignRoles, getRole, callRoleHook } from './roles/index.js';
import { initEmergency, onMeetingEnded, canCallEmergency, canReportBody, emergencyRemainingMs } from './emergency.js';
import { checkWin, countAliveByCamp } from './systems/winCheck.js';

const SEC = 1000;

export class Game extends EventEmitter {
  /**
   * @param {object} opts
   * @param {Array<{id:string,name:string,color:string}>} opts.players
   * @param {object} opts.settings      방 설정 스냅샷 (게임 중에는 바뀌지 않음)
   * @param {object} [opts.clock]       { now, setTimeout, clearTimeout } — 테스트용 주입
   * @param {Function} [opts.rand]      직업 배정용 rand(n)
   * @param {object} [opts.log]         { info, warn }
   */
  constructor({ players, settings, clock = {}, rand, log = console }) {
    super();
    this.settings = Object.freeze({ ...settings });
    this.clock = { now: clock.now ?? Date.now };
    this.timer = new PhaseTimer(clock);
    this.rand = rand;
    this.log = log;

    /** @type {Map<string, {id,name,color,roleId,alive,connected,state:object}>} */
    this.players = new Map(
      players.map((p) => [p.id, { id: p.id, name: p.name, color: p.color, roleId: null, alive: true, connected: true, state: {} }]),
    );
    this.phase = PHASE.LOBBY;
    this.emergency = null; // { readyAt }
    this.meeting = null; // { cause, callerId, bodyId, startedAt, votes }
    this.round = 0;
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
      if (prev === PHASE.ROLE_REVEAL) initEmergency(this, now);
      else if (prev === PHASE.MEETING_RESULT) onMeetingEnded(this, now); // 원인(신고/긴급) 무관
      this.meeting = null;
      this.round += 1;
      this.callHookAll('onRoundStart', { round: this.round });
      // TODO(2단계): 이동/위치 동기화 틱 시작
      // TODO(3단계): 킬 쿨타임 초기화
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

  /** TODO(4단계): 시민 미션 진행도 */
  missionProgress() {
    return { done: 0, total: 0 };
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

  /* ───────── 플레이어 이탈 / 정리 ───────── */

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    p.alive = false;
    // TODO(6단계): 이탈 처리 정책 + 승패 재판정
  }

  dispose() {
    this.timer.cancel();
    this.disposed = true;
    this.removeAllListeners('phase');
    this.removeAllListeners('rolesAssigned');
    this.removeAllListeners('private');
    this.removeAllListeners('ended');
  }
}
