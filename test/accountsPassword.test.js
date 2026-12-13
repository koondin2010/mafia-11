// 아이디·비밀번호 로그인 + 저장 백엔드(파일 / Postgres 모양) + HTTP 경로
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { AccountStore, fileBackend, mountAccountRoutes, passwordProblem, pgBackend, publicMe, usernameProblem } from '../server/accounts.js';
import { quietLog } from './_helpers.js';

test('아이디 규칙: 한글·영문·숫자·_ 2~12자 / 비밀번호 6~64자, 아이디와 같으면 안 됨', () => {
  assert.equal(usernameProblem('하루_01'), null);
  assert.equal(usernameProblem('a'), 'length');
  assert.equal(usernameProblem('a'.repeat(13)), 'length');
  assert.equal(usernameProblem('ab cd'), 'chars');
  assert.equal(usernameProblem('<script>'), 'chars');
  assert.equal(passwordProblem('12345'), 'short');
  assert.equal(passwordProblem('x'.repeat(65)), 'long');
  assert.equal(passwordProblem('Haru01', 'haru01'), 'same');
  assert.equal(passwordProblem('good pass'), null);
});

test('가입 → 로그인 · 대소문자 다른 같은 아이디 거부 · 틀린 비밀번호 · 비밀번호는 publicMe에 없음', async () => {
  const s = new AccountStore({ log: quietLog });
  const r = await s.register('Haru', 'secret-1');
  assert.ok(r.token && r.account.name === 'Haru');
  assert.equal((await s.register('haru', 'other-22')).error, 'taken');
  assert.equal((await s.register('a', 'secret-1')).error, 'username');
  assert.equal((await s.register('bobo', '123')).error, 'password');
  const ok = await s.passwordLogin('HARU', 'secret-1');
  assert.equal(ok.account.id, r.account.id);
  assert.equal((await s.passwordLogin('haru', 'wrong-1')).error, 'invalid');
  assert.equal((await s.passwordLogin('nobody', 'secret-1')).error, 'invalid', '없는 아이디도 같은 답');
  const me = publicMe(r.account);
  assert.equal(me.hasPassword, true);
  assert.ok(!JSON.stringify(me).includes(r.account.pw.h), '해시가 새지 않음');
  assert.equal(me.pw, undefined);
});

test('같은 아이디 5번 틀리면 10분 잠금 (맞는 비밀번호도 거부) → 지나면 풀림', async () => {
  let now = 1_000_000;
  const s = new AccountStore({ log: quietLog, now: () => now });
  await s.register('mina', 'pass-word');
  for (let i = 0; i < 5; i++) assert.equal((await s.passwordLogin('mina', 'nope-nope')).error, 'invalid');
  const locked = await s.passwordLogin('mina', 'pass-word');
  assert.equal(locked.error, 'locked');
  assert.ok(locked.retryMs > 0 && locked.retryMs <= 10 * 60000);
  now += 10 * 60000 + 1;
  assert.ok((await s.passwordLogin('mina', 'pass-word')).token, '잠금이 풀림');
  // 성공하면 실패 횟수가 초기화된다
  for (let i = 0; i < 4; i++) await s.passwordLogin('mina', 'nope-nope');
  assert.ok((await s.passwordLogin('mina', 'pass-word')).token);
  assert.equal(s.fails.has('pw:mina'), false);
});

test('비밀번호 바꾸기: 지금 비밀번호 확인 · 다른 기기 로그아웃 · 이 기기는 유지 / 관리자 초기화', async () => {
  const s = new AccountStore({ log: quietLog });
  const a = await s.register('jun', 'first-pw');
  const b = await s.passwordLogin('jun', 'first-pw');
  assert.equal((await s.changePassword(a.token, 'wrong-pw', 'second-pw')).error, 'invalid');
  assert.equal((await s.changePassword(a.token, 'first-pw', '12')).error, 'password');
  assert.ok((await s.changePassword(a.token, 'first-pw', 'second-pw')).ok);
  assert.ok(s.byToken(a.token), '바꾼 기기는 그대로');
  assert.equal(s.byToken(b.token), null, '다른 기기는 끊김');
  assert.equal((await s.passwordLogin('jun', 'first-pw')).error, 'invalid');
  const temp = await s.resetPassword('JUN');
  assert.ok(temp && temp.length >= 8);
  assert.equal(s.byToken(a.token), null, '초기화 = 모든 기기 로그아웃');
  assert.ok((await s.passwordLogin('jun', temp)).token);
  assert.equal(await s.resetPassword('ghost'), null);
});

test('파일 백엔드: 비밀번호 계정도 다시 읽으면 로그인된다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm11pw-'));
  const file = path.join(dir, 'accounts.json');
  const s = new AccountStore({ file, log: quietLog });
  await s.register('Sora', 'sky-blue-1');
  s.flush();
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(!raw.includes('sky-blue-1'), '평문 비밀번호 없음');
  const s2 = new AccountStore({ backend: fileBackend(file, quietLog), log: quietLog });
  assert.ok((await s2.passwordLogin('sora', 'sky-blue-1')).token);
  assert.equal((await s2.register('SORA', 'whatever-1')).error, 'taken');
});

/** pg.Pool 모양의 가짜 — 표 하나를 Map으로 */
function fakePool({ failWrites = 0, failLoad = false } = {}) {
  const rows = new Map();
  const calls = [];
  return {
    rows, calls,
    async query(sql, params) {
      calls.push(sql.split(' ').slice(0, 2).join(' '));
      if (sql.startsWith('CREATE')) { if (failLoad) throw new Error('down'); return { rows: [] }; }
      if (sql.startsWith('SELECT')) return { rows: [...rows.values()].map((d) => ({ data: JSON.parse(d) })) };
      if (sql.startsWith('INSERT')) {
        if (failWrites > 0) { failWrites--; throw new Error('write fail'); }
        params[0].forEach((id, i) => rows.set(id, params[1][i]));
        return { rows: [] };
      }
      throw new Error(`unexpected ${sql}`);
    },
    async end() { calls.push('end'); },
    recover() { failLoad = false; },
  };
}

test('Postgres 백엔드: 읽기 → 바뀐 계정만 쓰기 → 새 저장소가 이어받음 · 쓰기 실패는 다시 시도', async () => {
  const pool = fakePool({ failWrites: 1 });
  const s = new AccountStore({ backend: pgBackend(pool), log: quietLog });
  assert.equal(await s.ready, true);
  const a = await s.register('nari', 'moon-light');
  const b = await s.register('dami', 'star-light');
  await s.flush(); // 첫 쓰기 실패 → 다시 표시
  assert.equal(pool.rows.size, 0);
  assert.equal(s.changed.size, 2);
  await s.flush();
  assert.equal(pool.rows.size, 2);
  s.recordGame(a.account.id, { winKey: 'citizen', solo: false });
  const before = pool.calls.length;
  await s.flush();
  assert.equal(pool.calls.length, before + 1, '한 문장으로');
  assert.equal(JSON.parse(pool.rows.get(a.account.id)).plays, 1);
  assert.equal(JSON.parse(pool.rows.get(b.account.id)).plays, 0);
  await s.close();
  assert.equal(pool.calls.at(-1), 'end');
  const s2 = new AccountStore({ backend: pgBackend(pool), log: quietLog });
  await s2.ready;
  assert.ok((await s2.passwordLogin('NARI', 'moon-light')).token);
  assert.equal(s2.get(a.account.id).totalWins, 1);
  assert.ok(s2.byToken(a.token), '토큰도 이어짐');
});

test('Postgres를 못 읽으면 계정 기능만 꺼짐 (게임은 그대로, 빈 저장소로 덮어쓰지 않음)', async () => {
  const pool = fakePool({ failLoad: true });
  const s = new AccountStore({ backend: pgBackend(pool), log: quietLog, loadRetryMs: 30 });
  assert.equal(await s.ready, false);
  assert.equal(s.available, false);
  const app = express();
  mountAccountRoutes(app, { store: s, log: quietLog });
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal((await (await fetch(`${base}/api/config`)).json()).passwordLogin, false);
    const r = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"username":"abc","password":"123456"}' });
    assert.equal(r.status, 503);
    await s.flush();
    assert.ok(!pool.calls.includes('INSERT INTO'));
    // DB가 돌아오면 다시 읽고 켜진다
    pool.recover();
    for (let i = 0; i < 50 && !s.available; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(s.available, true);
    assert.equal((await (await fetch(`${base}/api/config`)).json()).passwordLogin, true);
  } finally { srv.close(); await s.close(); }
});

test('HTTP: 가입 → /api/me → 로그인 실패/잠금 429 · 비밀번호 변경 · 관리자 초기화(토큰 필요)', async () => {
  const s = new AccountStore({ log: quietLog });
  const app = express();
  app.set('trust proxy', false);
  const ADMIN = 'admin-token-0123456789';
  mountAccountRoutes(app, { store: s, adminToken: ADMIN, log: quietLog });
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const post = (p, body, headers = {}) => fetch(`${base}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    let r = await post('/api/auth/register', { username: '하늘', password: 'blue-sky-9' });
    assert.equal(r.status, 200);
    const { token, me } = await r.json();
    assert.equal(me.name, '하늘');
    assert.equal(me.hasPassword, true);
    assert.equal((await post('/api/auth/register', { username: '하늘', password: 'blue-sky-9' })).status, 409);
    assert.equal((await post('/api/auth/register', { username: 'x', password: 'blue-sky-9' })).status, 400);
    assert.equal((await post('/api/auth/register', { username: 'abc' })).status, 400);
    assert.equal((await fetch(`${base}/api/me`, { headers: { authorization: `Bearer ${token}` } })).status, 200);
    assert.equal((await post('/api/auth/password', { username: '하늘', password: 'nope-nope' })).status, 401);
    r = await post('/api/auth/password', { username: '하늘', password: 'blue-sky-9' });
    assert.equal(r.status, 200);
    assert.equal((await post('/api/me/password', { old: 'blue-sky-9', new: 'green-9x' })).status, 401, '토큰 없음');
    assert.equal((await post('/api/me/password', { old: 'bad', new: 'green-9x' }, { authorization: `Bearer ${token}` })).status, 403);
    assert.equal((await post('/api/me/password', { old: 'blue-sky-9', new: 'green-9x' }, { authorization: `Bearer ${token}` })).status, 200);
    assert.equal((await post('/api/admin/reset-password', { username: '하늘' })).status, 403);
    assert.equal((await post('/api/admin/reset-password', { username: '하늘' }, { 'x-admin-token': 'wrong' })).status, 403);
    r = await post('/api/admin/reset-password', { username: '하늘' }, { 'x-admin-token': ADMIN });
    const { tempPassword } = await r.json();
    assert.equal((await post('/api/auth/password', { username: '하늘', password: tempPassword })).status, 200);
    for (let i = 0; i < 5; i++) await post('/api/auth/password', { username: '하늘', password: 'wrong-pw' });
    r = await post('/api/auth/password', { username: '하늘', password: tempPassword });
    assert.equal(r.status, 429);
    assert.ok((await r.json()).retrySec > 0);
  } finally { srv.close(); }
});

test('관리자 경로: ADMIN_TOKEN이 없거나 짧으면 아예 없음', async () => {
  const app = express();
  mountAccountRoutes(app, { store: new AccountStore({ log: quietLog }), adminToken: 'short', log: quietLog });
  const srv = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/admin/reset-password`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': 'short' }, body: '{"username":"a"}' });
    assert.equal(r.status, 404);
  } finally { srv.close(); }
});
