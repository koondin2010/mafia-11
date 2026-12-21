// 네트워크 계층 — WebSocket 연결 관리, JSON 파싱, 메시지 "모양" 검증, 레이트리밋.
// 값의 범위·권한·페이즈 검증은 lobby.js가 한다.
import { randomUUID } from 'node:crypto';
import { C2S, S2C, ERR, ERR_MSG, LIMITS, TIMING, SABOTAGE } from '../shared/constants.js';
import { metrics } from './log.js';

/**
 * 메시지 스키마: 필드 → 타입. '?'로 끝나면 선택 필드.
 * 여기 없는 필드는 무시되고, 여기 없는 타입은 거부된다.
 */
export const MESSAGE_SCHEMA = Object.freeze({
  [C2S.CREATE_ROOM]: { name: 'string', 'token?': 'string', 'account?': 'string' },
  [C2S.JOIN_ROOM]: { name: 'string', code: 'string', 'token?': 'string', 'account?': 'string' },
  [C2S.LEAVE_ROOM]: {},
  [C2S.SET_SETTINGS]: { settings: 'object' },
  [C2S.SET_READY]: { ready: 'boolean' },
  [C2S.SET_COLOR]: { color: 'string' },
  [C2S.CHAT]: { text: 'string' },
  [C2S.START_GAME]: {},
  [C2S.BACK_TO_LOBBY]: {},
  [C2S.DEBUG]: { action: 'string' },
  [C2S.INPUT]: { seq: 'number', dx: 'number', dy: 'number' },
  [C2S.USE_ABILITY]: { id: 'string', 'targetId?': 'string', 'guess?': 'string' },
  [C2S.MISSION_START]: { missionId: 'string' },
  [C2S.MISSION_SUBMIT]: { answer: 'object' },
  [C2S.MISSION_CANCEL]: {},
  [C2S.REPORT]: {},
  [C2S.EMERGENCY]: {},
  [C2S.VOTE]: { target: 'string' },
  [C2S.SKIP_DISCUSS]: { on: 'boolean' },
  [C2S.VENT]: { action: 'string', 'ventId?': 'string' },
  [C2S.SABOTAGE]: { kind: 'string', 'doorId?': 'string', 'trackId?': 'string' },
  [C2S.RESUME]: { token: 'string' },
  [C2S.PING]: { c: 'number' },
  [C2S.KICK]: { playerId: 'string' },
  [C2S.TRANSFER_HOST]: { playerId: 'string' },
  [C2S.SET_LOCK]: { locked: 'boolean' },
  [C2S.CREATE_PRACTICE]: { name: 'string', 'token?': 'string', 'account?': 'string', 'map?': 'string' },
  [C2S.PRACTICE_ROLE]: { roleId: 'string' },
  [C2S.PRACTICE_RESET]: {},
  [C2S.BOMB_PASS]: { targetId: 'string' },
  [C2S.SPECTATE]: { code: 'string' },
});

const MAX_STRING = 256;

function typeOk(value, type) {
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'string') return typeof value === 'string' && value.length <= MAX_STRING;
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
}

/**
 * 원시 문자열 → 검증된 메시지 객체 또는 null
 * @returns {{t:string} & object | null}
 */
const SABOTAGE_KINDS = new Set([...Object.keys(SABOTAGE.CRISES), 'doors', 'boulder']);

export function parseMessage(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > LIMITS.MSG_MAX_BYTES) return null;
  let obj;
  try { obj = JSON.parse(raw); } catch { return null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || typeof obj.t !== 'string') return null;
  if (!Object.hasOwn(MESSAGE_SCHEMA, obj.t)) return null;
  const schema = MESSAGE_SCHEMA[obj.t];
  const out = { t: obj.t };
  for (const [rawKey, type] of Object.entries(schema)) {
    const optional = rawKey.endsWith('?');
    const key = optional ? rawKey.slice(0, -1) : rawKey;
    if (obj[key] === undefined) {
      if (optional) continue;
      return null;
    }
    if (!typeOk(obj[key], type)) return null;
    out[key] = obj[key];
  }
  if (out.token !== undefined && out.token.length > LIMITS.TOKEN_MAX) return null;
  if (out.t === C2S.INPUT) {
    if (!Number.isInteger(out.seq) || out.seq < 0 || out.seq > 2 ** 31) return null;
    if (Math.abs(out.dx) > 1.5 || Math.abs(out.dy) > 1.5) return null;
  }
  if (out.t === C2S.VENT && !['enter', 'move', 'exit'].includes(out.action)) return null;
  // 위기 종류(맵마다 — SABOTAGE.CRISES 키 전부) · 문 닫기 · 돌 굴리기. 맵에 맞는지는 sabotage.js가 본다
  if (out.t === C2S.SABOTAGE && !SABOTAGE_KINDS.has(out.kind)) return null;
  return out;
}

/** 고정 창(1초) 레이트리미터 */
export class RateLimiter {
  constructor(perSec = LIMITS.RATE_LIMIT_PER_SEC, now = Date.now) {
    this.perSec = perSec;
    this.now = now;
    this.windowStart = 0;
    this.count = 0;
    this.strikes = 0;
  }

  /** @returns {boolean} 허용 여부 */
  hit() {
    const t = this.now();
    if (t - this.windowStart >= 1000) {
      // 창이 바뀔 때: 직전 창이 깨끗했으면 누적 경고를 하나씩 줄인다(잠깐의 몰림이 영구 기록으로 남지 않게)
      if (this.count <= this.perSec && this.strikes > 0) this.strikes -= 1;
      this.windowStart = t;
      this.count = 0;
    }
    this.count += 1;
    if (this.count > this.perSec) {
      this.strikes += 1;
      return false;
    }
    return true;
  }
}

/**
 * 토큰 버킷 — 이동 입력 전용. 평균 perSec까지, 순간적으로는 burst개까지 허용.
 * 모바일망은 패킷이 몰려서 도착하므로 고정 창 방식은 정상 사용자를 오판한다.
 */
export class TokenBucket {
  constructor(perSec, burst, now = Date.now) {
    this.perSec = perSec;
    this.burst = burst;
    this.now = now;
    this.tokens = burst;
    this.last = now();
  }

  hit() {
    const t = this.now();
    this.tokens = Math.min(this.burst, this.tokens + ((t - this.last) / 1000) * this.perSec);
    this.last = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** 접속한 사람의 IP. 프록시(호스팅) 뒤라면 X-Forwarded-For의 첫 번째 값 */
export function clientIp(req, trustProxy = true) {
  const fwd = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : '';
  return fwd || req.socket?.remoteAddress || 'unknown';
}

/**
 * WebSocket 업그레이드 허용 여부: Origin 검사 + IP당 연결 수 상한.
 *  - Origin이 없으면(봇·도구 등 브라우저가 아닌 클라) 허용한다. 브라우저는 항상 Origin을 보내므로 다른 사이트에서의 접속(CSWSH)은 막힌다.
 *  - allowedOrigins가 비어 있으면 "같은 호스트"만 허용.
 */
export function makeVerifyClient({ allowedOrigins = [], maxPerIp = LIMITS.MAX_CONN_PER_IP, trustProxy = true, counts = new Map(), log = console }) {
  return (info, cb) => {
    const { origin, req } = info;
    if (origin) {
      let ok = false;
      if (allowedOrigins.length) ok = allowedOrigins.includes(origin);
      else {
        try { ok = new URL(origin).host === req.headers.host; } catch { ok = false; }
      }
      if (!ok) { log.warn?.('[net] Origin 거부', { origin }); return cb(false, 403, 'Forbidden origin'); }
    }
    const ip = clientIp(req, trustProxy);
    if ((counts.get(ip) ?? 0) >= maxPerIp) { log.warn?.('[net] IP 연결 상한', { max: maxPerIp }); return cb(false, 429, 'Too many connections'); }
    cb(true);
  };
}

/**
 * ws 서버를 로비에 연결한다.
 * @param {import('ws').WebSocketServer} wss
 * @param {import('./lobby.js').Lobby} lobby
 */
export function attachNet(wss, lobby, log = console, { counts = new Map(), trustProxy = true, now = Date.now } = {}) {
  wss.on('connection', (ws, req) => {
    const ip = req ? clientIp(req, trustProxy) : 'local';
    counts.set(ip, (counts.get(ip) ?? 0) + 1);
    const client = {
      id: randomUUID(),
      ip,
      send(msg) {
        if (ws.readyState !== ws.OPEN) return;
        const data = JSON.stringify(msg);
        metrics.msgsOut += 1;
        metrics.bytesOut += data.length;
        ws.send(data);
      },
      close(code = 1000, reason = '') {
        try { ws.close(code, reason); } catch { ws.terminate(); }
      },
    };
    const limiter = new RateLimiter(); // 일반 메시지
    const inputLimiter = new TokenBucket(LIMITS.INPUT_PER_SEC, LIMITS.INPUT_BURST); // 이동 입력 전용 (초과분은 조용히 버림, 끊지 않음)
    let lastRateErrorAt = 0;
    ws.lastSeen = now();
    ws.on('pong', () => { ws.lastSeen = now(); });

    lobby.connect(client);

    ws.on('message', (data, isBinary) => {
      ws.lastSeen = now();
      metrics.msgsIn += 1;
      if (isBinary) return client.send({ t: S2C.ERROR, code: ERR.BAD_MESSAGE, msg: ERR_MSG.BAD_MESSAGE });
      let msg = null;
      try { msg = parseMessage(data.toString()); } catch { msg = null; }
      if (msg?.t === C2S.INPUT) {
        if (inputLimiter.hit()) lobby.handle(client, msg);
        return;
      }
      if (!limiter.hit()) {
        if (limiter.strikes >= LIMITS.RATE_LIMIT_KICK_STRIKES) {
          log.warn?.(`[net] 레이트리밋 초과로 연결 종료 ${client.id}`);
          return ws.close(1008, 'rate limit');
        }
        const now = Date.now();
        if (now - lastRateErrorAt > 1000) {
          lastRateErrorAt = now;
          client.send({ t: S2C.ERROR, code: ERR.RATE_LIMITED, msg: ERR_MSG.RATE_LIMITED });
        }
        return;
      }
      if (!msg) return client.send({ t: S2C.ERROR, code: ERR.BAD_MESSAGE, msg: ERR_MSG.BAD_MESSAGE });
      try {
        lobby.handle(client, msg);
      } catch (e) {
        log.error?.('[net] 메시지 처리 오류', { type: msg.t }, e); // lobby가 이미 잡지만, 한 번 더 막는다
      }
    });

    ws.on('close', () => {
      const n = (counts.get(ip) ?? 1) - 1;
      if (n <= 0) counts.delete(ip); else counts.set(ip, n);
      try { lobby.disconnect(client); } catch (e) { log.error?.('[net] 연결 종료 처리 오류', e); }
    });
    ws.on('error', (e) => log.warn?.('[net] 소켓 오류', { err: e.message }));
  });

  // 하트비트: 25초마다 ping (프록시 유휴 끊김 방지), 60초 동안 아무 응답(pong·메시지)이 없으면 종료
  const heartbeat = setInterval(() => sweepDead(wss, now()), TIMING.HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));
  return { heartbeat };
}

/** 오래 응답 없는 연결 종료 + 나머지에 ping. 종료한 수를 돌려준다 (테스트용으로 분리) */
export function sweepDead(wss, t, deadAfter = TIMING.DEAD_AFTER_MS) {
  let closed = 0;
  for (const ws of wss.clients) {
    if (t - (ws.lastSeen ?? t) > deadAfter) { ws.terminate(); closed += 1; continue; }
    try { ws.ping(); } catch { /* 이미 닫힘 */ }
  }
  return closed;
}
