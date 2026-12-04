// 클라이언트 네트워크 — WebSocket 연결, 메시지 송수신, 연결 상태 알림.
// location.host 기준으로 접속하므로 http→ws, https→wss 자동.

export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.statusHandlers = [];
    this.everConnected = false;
  }

  url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    this.setStatus('connecting');
    let ws;
    try {
      ws = new WebSocket(this.url());
    } catch {
      this.setStatus('failed');
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.everConnected = true;
      this.setStatus('open');
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      for (const fn of this.handlers.get(msg.t) ?? []) fn(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.setStatus(this.everConnected ? 'lost' : 'failed');
    };
  }

  /** @returns {boolean} 보냈는지 여부 */
  send(t, payload = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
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
    for (const fn of this.statusHandlers) fn(s);
  }
}
