// 실제 서버를 띄워 HTTP 엔드포인트 · 보안 헤더 · Origin 검사 · 메시지 크기 제한을 확인한다
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
let proc;

before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), STATS_TOKEN: 'secret-token', NODE_ENV: 'production', MAX_CONN_PER_IP: '50', MAFIA_DEV_LOGIN: '1', GOOGLE_CLIENT_ID: '', DATA_DIR: path.join(os.tmpdir(), `mafia-http-${PORT}`) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${BASE}/healthz`); if (r.ok) return; } catch { /* 아직 */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});

after(() => proc?.kill());

test('/healthz: 200 + 버전', async () => {
  const r = await fetch(`${BASE}/healthz`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.match(j.version, /^\d+\.\d+\.\d+\+/);
});

test('/stats: STATS_TOKEN이 맞을 때만 응답 (틀리면 404)', async () => {
  assert.equal((await fetch(`${BASE}/stats`)).status, 404);
  assert.equal((await fetch(`${BASE}/stats?token=wrong`)).status, 404);
  const r = await fetch(`${BASE}/stats`, { headers: { 'x-stats-token': 'secret-token' } });
  assert.equal(r.status, 200);
  const j = await r.json();
  for (const k of ['rooms', 'players', 'tick', 'memMB']) assert.ok(k in j, k);
});

test('정적 파일: 보안 헤더 · CSP(폰트 CDN 허용) · index.html no-cache · 압축', async () => {
  const r = await fetch(`${BASE}/`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(r.headers.get('referrer-policy'));
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /cdn\.jsdelivr\.net/);
  assert.match(r.headers.get('cache-control'), /no-cache/);
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  assert.equal(r.headers.get('x-powered-by'), null);
  const v = await fetch(`${BASE}/js/main.js?v=abc`);
  assert.match(v.headers.get('cache-control'), /immutable/);
});

test('/diag 진단 페이지와 /api/roles(레지스트리 자동 목록)', async () => {
  const d = await fetch(`${BASE}/diag`);
  assert.equal(d.status, 200);
  assert.match(await d.text(), /WebSocket/);
  const roles = (await (await fetch(`${BASE}/api/roles`)).json()).roles;
  assert.ok(roles.length >= 2);
  for (const r of roles) { assert.ok(r.name && r.description && r.team); assert.equal('abilities' in r, false); }
});

function open(headers = {}) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers });
    ws.on('open', () => resolve({ ok: true, ws }));
    ws.on('unexpected-response', (_req, res) => resolve({ ok: false, status: res.statusCode }));
    ws.on('error', () => resolve({ ok: false }));
  });
}

test('WebSocket Origin 검사: 다른 사이트 Origin 거부, 같은 호스트·Origin 없음 허용', async () => {
  const bad = await open({ Origin: 'https://evil.example' });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 403);
  const same = await open({ Origin: `http://127.0.0.1:${PORT}` });
  assert.equal(same.ok, true);
  same.ws.close();
  const none = await open();
  assert.equal(none.ok, true);
  none.ws.close();
});

test('WebSocket: 4KB 넘는 메시지는 연결 종료, 서버는 계속 응답', async () => {
  const { ws } = await open();
  const closed = new Promise((r) => ws.on('close', (code) => r(code)));
  ws.send('x'.repeat(5000));
  assert.equal(await closed, 1009);
  assert.equal((await fetch(`${BASE}/healthz`)).status, 200);
});

function waitFor(msgs, pred, ms = 3000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      const m = msgs.find(pred);
      if (m) { clearInterval(iv); resolve(m); } else if (Date.now() - t0 > ms) { clearInterval(iv); reject(new Error('timeout')); }
    }, 20);
  });
}

test('운영 모드: 디버그 메시지 거부 + welcome.dev=false', async () => {
  const msgs = [];
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  await new Promise((r) => ws.on('open', r));
  const w = await waitFor(msgs, (m) => m.t === 'welcome');
  assert.equal(w.dev, false);
  ws.send(JSON.stringify({ t: 'debug', action: 'winMafia' }));
  await waitFor(msgs, (m) => m.t === 'error' && m.code === 'DEBUG_DISABLED');
  ws.close();
});

test('계정: 구글 미설정이면 로그인 꺼짐 · 운영 모드에선 개발용 로그인 없음 · 토큰 없으면 401', async () => {
  const cfg = await (await fetch(`${BASE}/api/config`)).json();
  assert.deepEqual(cfg, { googleClientId: null, devLogin: false, passwordLogin: true });
  assert.equal((await fetch(`${BASE}/api/auth/google`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"credential":"a.b.c"}' })).status, 404);
  assert.equal((await fetch(`${BASE}/api/auth/dev`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"x"}' })).status, 404);
  assert.equal((await fetch(`${BASE}/api/me`, { headers: { authorization: 'Bearer nope' } })).status, 401);
  const r = await fetch(`${BASE}/`);
  assert.ok(!r.headers.get('content-security-policy').includes('accounts.google.com'), '구글 미설정이면 CSP도 그대로');
});
