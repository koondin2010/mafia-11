// 네트워크 계층 — WebSocket 연결 관리, JSON 파싱, 메시지 "모양" 검증, 레이트리밋.
// 값의 범위·권한·페이즈 검증은 lobby.js가 한다.
import { randomUUID } from 'node:crypto';
import { C2S, S2C, ERR, ERR_MSG, LIMITS, TIMING } from '../shared/constants.js';

/**
 * 메시지 스키마: 필드 → 타입. '?'로 끝나면 선택 필드.
 * 여기 없는 필드는 무시되고, 여기 없는 타입은 거부된다.
 */
export const MESSAGE_SCHEMA = Object.freeze({
  [C2S.CREATE_ROOM]: { name: 'string', 'token?': 'string' },
  [C2S.JOIN_ROOM]: { name: 'string', code: 'string', 'token?': 'string' },
  [C2S.LEAVE_ROOM]: {},
  [C2S.SET_SETTINGS]: { settings: 'object' },
  [C2S.SET_READY]: { ready: 'boolean' },
  [C2S.SET_COLOR]: { color: 'string' },
  [C2S.CHAT]: { text: 'string' },
  [C2S.START_GAME]: {},
  [C2S.BACK_TO_LOBBY]: {},
  [C2S.DEBUG]: { action: 'string' },
  [C2S.INPUT]: { seq: 'number', dx: 'number', dy: 'number' },
  [C2S.USE_ABILITY]: { id: 'string', 'targetId?': 'string' },
  [C2S.MISSION_START]: { missionId: 'string' },
  [C2S.MISSION_SUBMIT]: { answer: 'object' },
  [C2S.MISSION_CANCEL]: {},
  [C2S.REPORT]: {},
  [C2S.EMERGENCY]: {},
  [C2S.VOTE]: { target: 'string' },
  [C2S.SKIP_DISCUSS]: { on: 'boolean' },
  [C2S.VENT]: { action: 'string', 'ventId?': 'string' },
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

/**
 * ws 서버를 로비에 연결한다.
 * @param {import('ws').WebSocketServer} wss
 * @param {import('./lobby.js').Lobby} lobby
 */
export function attachNet(wss, lobby, log = console) {
  wss.on('connection', (ws) => {
    const client = {
      id: randomUUID(),
      send(msg) {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    const limiter = new RateLimiter(); // 일반 메시지
    const inputLimiter = new TokenBucket(LIMITS.INPUT_PER_SEC, LIMITS.INPUT_BURST); // 이동 입력 전용 (초과분은 조용히 버림, 끊지 않음)
    let lastRateErrorAt = 0;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    lobby.connect(client);

    ws.on('message', (data, isBinary) => {
      if (isBinary) return client.send({ t: S2C.ERROR, code: ERR.BAD_MESSAGE, msg: ERR_MSG.BAD_MESSAGE });
      const msg = parseMessage(data.toString());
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
      lobby.handle(client, msg);
    });

    ws.on('close', () => lobby.disconnect(client));
    ws.on('error', (e) => log.warn?.('[net] 소켓 오류', e.message));
  });

  // 응답 없는 연결 정리
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, TIMING.HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));
}
