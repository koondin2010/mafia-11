// 클라이언트 네트워크 — WebSocket 연결, 메시지 송수신, 자동 재연결, 왕복 지연(핑) 측정.
// location.host 기준으로 접속하므로 http→ws, https→wss 자동.
//
// 상태(onStatus): 'connecting'(첫 연결 시도) · 'open' · 'waking'(한 번도 연결 못 함 — 잠든 무료 서버일 수 있음)
//                 · 'lost'(연결됐다가 끊김 — 자동 재연결 중) · 'stopped'(다른 탭이 인수 등으로 재연결 중지)
// 재연결은 지수 백오프(0.5s→1s→2s→…최대 5s), 탭이 다시 보이면 즉시 시도한다.
import { C2S, S2C, reconnectDelayMs } from '/shared/constants.js';

const PING_EVERY_MS = 5000;
const SILENT_DEAD_MS = 15000; // 이만큼 아무 메시지도 못 받으면(와이파이 전환 등) 끊긴 것으로 보고 다시 연결

export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.statusHandlers = [];
    this.everConnected = false;
    this.attempt = 0;
    this.retryTimer = 0;
    this.pingTimer = 0;
    this.stopped = false;
    this.rtt = null; // 최근 왕복 지연(ms)
    this.lastMsgAt = 0;
    this.firstTryAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !this.stopped && !this.isOpen()) this.connectNow();
    });
    window.addEventListener('online', () => { if (!this.stopped && !this.isOpen()) this.connectNow(); });
    this.on(S2C.PONG, (m) => { if (typeof m.c === 'number') this.rtt = Math.max(0, Math.round(performance.now() - m.c)); });
  }

  url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** 첫 연결 / 수동 재시도 */
  connect() {
    this.stopped = false;
    if (!this.firstTryAt) this.firstTryAt = Date.now();
    this.open();
  }

  connectNow() {
    clearTimeout(this.retryTimer);
    this.attempt = 0;
    this.open();
  }

  /** [다시 연결] 버튼: 열려 있다고 믿는(멈춘) 연결이나 끝나지 않는 연결 시도도 버리고 새로 연다 */
  reconnect() {
    this.stopped = false;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* 무시 */ }
    this.attempt = 0;
    this.open();
  }

  /** 자동 재연결 중지 (다른 탭에서 같은 세션으로 접속해 밀려났을 때) */
  stop() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* 무시 */ }
    this.setStatus('stopped');
  }

  open() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    if (!this.everConnected && this.attempt === 0) this.setStatus('connecting');
    let ws;
    try {
      ws = new WebSocket(this.url());
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.everConnected = true;
      this.attempt = 0;
      this.lastMsgAt = performance.now();
      this.setStatus('open');
      this.ping();
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.heartbeat(), PING_EVERY_MS);
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.lastMsgAt = performance.now();
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      for (const fn of this.handlers.get(msg.t) ?? []) {
        try { fn(msg); } catch (e) { console.error(e); } // 화면 처리 오류가 연결을 끊지 않게
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.pingTimer);
      if (this.stopped) return;
      this.scheduleRetry();
    };
  }

  scheduleRetry() {
    this.setStatus(this.everConnected ? 'lost' : 'waking');
    clearTimeout(this.retryTimer);
    const delay = reconnectDelayMs(this.attempt++);
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  ping() {
    this.send(C2S.PING, { c: performance.now() });
  }

  heartbeat() {
    if (!this.isOpen()) return;
    if (performance.now() - this.lastMsgAt > SILENT_DEAD_MS) {
      // 브라우저가 끊김을 늦게 알아채는 경우(와이파이 껐다 켬): 직접 닫고 다시 연결
      const ws = this.ws;
      this.ws = null;
      try { ws.close(); } catch { /* 무시 */ }
      this.scheduleRetry();
      return;
    }
    this.ping();
  }

  /** @returns {boolean} 보냈는지 여부 */
  send(t, payload = {}) {
    if (!this.isOpen()) return false;
    this.ws.send(JSON.stringify({ t, ...payload }));
    return true;
  }

  on(t, fn) {
    if (!this.handlers.has(t)) this.handlers.set(t, []);
    this.handlers.get(t).push(fn);
  }

  onStatus(fn) {
    this.statusHandlers.push(fn);
  }

  setStatus(s) {
    this.status = s;
    for (const fn of this.statusHandlers) fn(s);
  }
}
