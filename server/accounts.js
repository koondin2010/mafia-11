// 계정(선택): 아이디·비밀번호 또는 구글 로그인 → 우리 서버의 계정 토큰 → 통계·경험치·도전과제·칭호.
// 로그인은 게임 규칙과 무관하다. 로그인하지 않아도 지금처럼 그대로 논다.
//
// - 구글 ID 토큰(GIS가 브라우저에서 받아 준 JWT)은 구글 공개키(JWKS, RS256)로 서명·발급자·대상(GOOGLE_CLIENT_ID)·만료를 직접 검증한다.
//   새 의존성 없이 node:crypto만 쓴다. 이메일은 저장하지 않는다(구글 계정 id `sub`와 표시 이름만).
// - 검증이 끝나면 우리 서버가 무작위 계정 토큰을 발급한다. 저장소에는 그 토큰의 sha256만 둔다.
// - 아이디·비밀번호: 비밀번호는 scrypt(소금 16바이트)로만 저장. 이메일을 받지 않으니 잊으면 찾을 수 없다(관리자 초기화만).
// - 저장: DATABASE_URL이 있으면 Postgres, 없으면 DATA_DIR/accounts.json 한 파일(1초 모아 쓰기).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ACHIEVEMENTS, achievementById, levelInfo, xpForGame } from '../shared/progress.js';

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const MAX_TOKENS_PER_ACCOUNT = 8; // 기기 여러 대
const NAME_MAX = 20;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/[\p{C}<>&"'`]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

/* ───────── 구글 ID 토큰 검증 ───────── */

/**
 * @param {{ clientId: string, fetchKeys?: () => Promise<{keys: object[], maxAgeMs?: number}>, now?: () => number }} opts
 * @returns {(idToken: string) => Promise<{ sub: string, name: string }>}
 */
export function createGoogleVerifier({ clientId, fetchKeys = fetchGoogleKeys, now = Date.now }) {
  let cache = { keys: [], until: 0 };
  async function keyFor(kid) {
    if (now() >= cache.until || !cache.keys.some((k) => k.kid === kid)) {
      const r = await fetchKeys();
      cache = { keys: r.keys ?? [], until: now() + (r.maxAgeMs ?? 3600000) };
    }
    const jwk = cache.keys.find((k) => k.kid === kid);
    if (!jwk) throw new Error('unknown key');
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
  }
  return async function verify(idToken) {
    const parts = String(idToken).split('.');
    if (parts.length !== 3) throw new Error('malformed');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('bad alg');
    const key = await keyFor(header.kid);
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
    if (!ok) throw new Error('bad signature');
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const t = now() / 1000;
    if (!GOOGLE_ISSUERS.has(p.iss)) throw new Error('bad issuer');
    if (p.aud !== clientId) throw new Error('bad audience');
    if (typeof p.exp !== 'number' || p.exp < t - 60) throw new Error('expired');
    if (typeof p.iat === 'number' && p.iat > t + 300) throw new Error('future token');
    if (typeof p.sub !== 'string' || !p.sub) throw new Error('no subject');
    return { sub: p.sub, name: cleanName(p.given_name || p.name) || '플레이어' };
  };
}

async function fetchGoogleKeys() {
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const m = /max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '');
  return { keys: (await res.json()).keys ?? [], maxAgeMs: m ? Number(m[1]) * 1000 : 3600000 };
}

/* ───────── 저장 백엔드 ─────────
 * 계정은 메모리(Map)가 기준이고, 백엔드는 시작할 때 전부 읽어 오고 바뀐 계정만 1초 모아 쓴다.
 *   file: DATA_DIR/accounts.json 한 파일 (임시 파일 → rename)
 *   pg:   DATABASE_URL의 Postgres — 표 mafia11_accounts(id, data jsonb). 무료 호스팅 디스크가 재배포 때 지워져도 남는다. */

export function fileBackend(file, log = console) {
  return {
    kind: 'file',
    loadSync() {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8')).accounts ?? [];
      } catch (e) {
        if (e.code !== 'ENOENT') log.error?.('accounts.load', e);
        return [];
      }
    },
    write(all) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, accounts: all }));
      fs.renameSync(tmp, file);
    },
  };
}

const PG_TABLE = 'mafia11_accounts';
/** @param {{ query: (sql: string, params?: any[]) => Promise<{rows: any[]}>, end?: () => Promise<void> }} pool  pg.Pool 또는 같은 모양 */
export function pgBackend(pool) {
  return {
    kind: 'pg',
    async load() {
      await pool.query(`CREATE TABLE IF NOT EXISTS ${PG_TABLE} (id text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
      const r = await pool.query(`SELECT data FROM ${PG_TABLE}`);
      return r.rows.map((x) => (typeof x.data === 'string' ? JSON.parse(x.data) : x.data));
    },
    /** 바뀐 계정만 한 번에 (하나의 문장 = 원자적) */
    async write(_all, changed) {
      if (!changed.length) return;
      const ids = changed.map((a) => a.id);
      const datas = changed.map((a) => JSON.stringify(a));
      await pool.query(
        `INSERT INTO ${PG_TABLE} (id, data, updated_at) SELECT i, d::jsonb, now() FROM unnest($1::text[], $2::text[]) AS t(i, d)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [ids, datas]);
    },
    close: () => pool.end?.(),
  };
}

/* ───────── 아이디 · 비밀번호 ───────── */

export const USERNAME_MIN = 2;
export const USERNAME_MAX = 12;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;
const USERNAME_RE = new RegExp(`^[\\p{L}\\p{N}_]{${USERNAME_MIN},${USERNAME_MAX}}$`, 'u');
const SCRYPT = { N: 16384, r: 8, p: 1, len: 32 };
const FAIL_LIMIT = 5;            // 같은 아이디 연속 실패
const FAIL_LOCK_MS = 10 * 60000; // → 10분 잠금

const normUser = (u) => String(u ?? '').normalize('NFC').trim();
/** 아이디 규칙(한글·영문·숫자·_ 2~12자) — 통과하면 null, 아니면 이유 */
export function usernameProblem(u) {
  const s = normUser(u);
  if (s.length < USERNAME_MIN || s.length > USERNAME_MAX) return 'length';
  if (!USERNAME_RE.test(s)) return 'chars';
  return null;
}
export function passwordProblem(pw, username = '') {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return 'short';
  if (pw.length > PASSWORD_MAX) return 'long';
  if (username && pw.toLowerCase() === normUser(username).toLowerCase()) return 'same';
  return null;
}

function scryptAsync(pw, salt, { N, r, p, len }) {
  return new Promise((res, rej) => crypto.scrypt(pw.normalize('NFC'), salt, len, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
}
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const k = await scryptAsync(pw, salt, SCRYPT);
  return { alg: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, s: salt.toString('base64'), h: k.toString('base64') };
}
export async function checkPassword(pw, rec) {
  if (!rec || rec.alg !== 'scrypt') return false;
  const want = Buffer.from(rec.h, 'base64');
  const k = await scryptAsync(pw, Buffer.from(rec.s, 'base64'), { N: rec.N, r: rec.r, p: rec.p, len: want.length });
  return crypto.timingSafeEqual(k, want);
}
let DUMMY = null; // 없는 아이디도 같은 시간이 걸리게(아이디 존재 여부를 시간으로 알 수 없게)
const dummyRec = async () => (DUMMY ??= await hashPassword(crypto.randomBytes(12).toString('hex')));

/* ───────── 저장소 ───────── */

export class AccountStore {
  /** @param {{ file?: string|null, backend?: object|null, log?: object, now?: () => number }} opts  둘 다 없으면 메모리에만 */
  constructor({ file = null, backend = null, log = console, now = Date.now, loadRetryMs = 30000 } = {}) {
    this.log = log;
    this.loadRetryMs = loadRetryMs;
    this.now = now;
    this.backend = backend ?? (file ? fileBackend(file, log) : null);
    /** @type {Map<string, object>} */
    this.accounts = new Map();
    this.byTokenHash = new Map();
    this.byLogin = new Map(); // 'google:<sub>' · 'pw:<소문자 아이디>' → id
    this.changed = new Set();
    this.fails = new Map();   // 'pw:<아이디>' → { n, until }
    this.saveTimer = null;
    this.writing = Promise.resolve();
    this.available = true;    // 저장소를 못 읽었으면 false — 로그인을 막아 데이터가 갈라지지 않게
    if (this.backend?.loadSync) {
      this.loadRows(this.backend.loadSync());
      this.ready = Promise.resolve(true);
    } else if (this.backend?.load) {
      // 못 읽으면 계정 기능만 끄고 30초마다 다시 읽어 본다(무료 DB가 잠깐 잠들었거나 네트워크가 흔들릴 때)
      const attempt = () => this.backend.load().then((rows) => { this.loadRows(rows); this.available = true; return true; }, (e) => {
        this.available = false;
        this.log.error?.('accounts.load', e);
        this.retryTimer = setTimeout(attempt, this.loadRetryMs);
        this.retryTimer.unref?.();
        return false;
      });
      this.ready = attempt();
    } else {
      this.ready = Promise.resolve(true);
    }
  }

  loadRows(rows) {
    for (const a of rows ?? []) this.index(a);
    this.log.info?.('accounts.load', { count: this.accounts.size, backend: this.backend?.kind ?? 'memory' });
  }

  index(a) {
    a.wins ??= {};
    a.unlocked ??= [];
    a.tokens ??= [];
    this.accounts.set(a.id, a);
    this.byLogin.set(a.login, a.id);
    for (const t of a.tokens) this.byTokenHash.set(t.h, a.id);
  }

  /** 바뀐 계정 표시 → 1초 모아서 쓴다 */
  save(a) {
    if (a) this.changed.add(a.id);
    if (!this.backend || this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.flush(); }, 1000);
    this.saveTimer.unref?.();
  }

  /** 지금 쓴다. 파일은 즉시(동기), Postgres는 Promise. 실패하면 다음에 다시 쓴다 */
  flush() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.backend || !this.changed.size || !this.available) return this.writing;
    const ids = [...this.changed];
    this.changed.clear();
    const changed = ids.map((id) => this.accounts.get(id)).filter(Boolean);
    const retry = (e) => {
      this.log.error?.('accounts.save', e);
      for (const id of ids) this.changed.add(id);
      if (!this.saveTimer) { this.saveTimer = setTimeout(() => { this.saveTimer = null; this.flush(); }, 5000); this.saveTimer.unref?.(); }
    };
    if (this.backend.kind === 'file') {
      try { this.backend.write([...this.accounts.values()], changed); } catch (e) { retry(e); }
      return this.writing;
    }
    // 같은 계정을 두 번 쓰는 순서가 뒤바뀌지 않게 이전 쓰기 뒤에 잇는다
    this.writing = this.writing.then(() => this.backend.write(null, changed.map((a) => structuredClone(a)))).catch(retry);
    return this.writing;
  }

  async close() {
    clearTimeout(this.retryTimer);
    await this.flush();
    await this.backend?.close?.();
  }

  createAccount(login, name, extra = {}) {
    const id = crypto.randomBytes(9).toString('base64url');
    const a = { id, login, name, createdAt: this.now(), xp: 0, plays: 0, totalWins: 0, wins: {}, unlocked: [], title: null, tokens: [], ...extra };
    this.index(a);
    return a;
  }

  issueToken(a) {
    const token = crypto.randomBytes(32).toString('base64url');
    const h = sha256(token);
    a.tokens.push({ h, at: this.now() });
    while (a.tokens.length > MAX_TOKENS_PER_ACCOUNT) this.byTokenHash.delete(a.tokens.shift().h);
    this.byTokenHash.set(h, a.id);
    this.save(a);
    return token;
  }

  /** 외부 로그인(구글 sub 등) → 계정 찾기/만들기 + 새 계정 토큰 발급 */
  login(login, name) {
    const id = this.byLogin.get(login);
    const a = (id && this.accounts.get(id)) || this.createAccount(login, name);
    if (name) a.name = name;
    return { token: this.issueToken(a), account: a };
  }

  /** 아이디 · 비밀번호 가입 → { token, account } 또는 { error: 'username'|'password'|'taken', reason } */
  async register(username, password) {
    const u = normUser(username);
    const ue = usernameProblem(u);
    if (ue) return { error: 'username', reason: ue };
    const pe = passwordProblem(password, u);
    if (pe) return { error: 'password', reason: pe };
    const login = `pw:${u.toLowerCase()}`;
    if (this.byLogin.has(login)) return { error: 'taken' };
    const pw = await hashPassword(password);
    if (this.byLogin.has(login)) return { error: 'taken' }; // 해시하는 사이 같은 아이디가 먼저 가입
    const a = this.createAccount(login, u, { username: u, pw });
    return { token: this.issueToken(a), account: a };
  }

  /** 아이디 · 비밀번호 로그인 → { token, account } 또는 { error: 'invalid'|'locked', retryMs? } */
  async passwordLogin(username, password) {
    const u = normUser(username);
    const login = `pw:${u.toLowerCase()}`;
    const f = this.fails.get(login);
    if (f && f.until > this.now()) return { error: 'locked', retryMs: f.until - this.now() };
    const id = this.byLogin.get(login);
    const a = id ? this.accounts.get(id) : null;
    const ok = typeof password === 'string' && password.length <= PASSWORD_MAX
      && await checkPassword(password, a?.pw ?? await dummyRec()) && !!a;
    if (!ok) {
      const now = this.now();
      const g = this.fails.get(login);
      const fresh = !g || (g.until && g.until <= now) || now - g.first > FAIL_LOCK_MS;
      const n = fresh ? 1 : g.n + 1;
      this.fails.set(login, { n, first: fresh ? now : g.first, until: n >= FAIL_LIMIT ? now + FAIL_LOCK_MS : 0 });
      if (this.fails.size > 10000) this.fails.clear();
      return { error: 'invalid' };
    }
    this.fails.delete(login);
    return { token: this.issueToken(a), account: a };
  }

  /** 비밀번호 바꾸기 — 지금 비밀번호 확인, 다른 기기 토큰은 모두 끊는다(이 기기만 유지) */
  async changePassword(token, oldPw, newPw) {
    const a = this.byToken(token);
    if (!a?.pw) return { error: 'login' };
    if (!(typeof oldPw === 'string' && oldPw.length <= PASSWORD_MAX && await checkPassword(oldPw, a.pw))) return { error: 'invalid' };
    const pe = passwordProblem(newPw, a.username);
    if (pe) return { error: 'password', reason: pe };
    a.pw = await hashPassword(newPw);
    const keep = sha256(token);
    for (const t of a.tokens) if (t.h !== keep) this.byTokenHash.delete(t.h);
    a.tokens = a.tokens.filter((t) => t.h === keep);
    this.save(a);
    return { ok: true };
  }

  /** 관리자: 비밀번호를 잊은 사람 — 임시 비밀번호 발급, 모든 기기 로그아웃 */
  async resetPassword(username) {
    const id = this.byLogin.get(`pw:${normUser(username).toLowerCase()}`);
    const a = id ? this.accounts.get(id) : null;
    if (!a) return null;
    const temp = crypto.randomBytes(6).toString('base64url');
    a.pw = await hashPassword(temp);
    for (const t of a.tokens) this.byTokenHash.delete(t.h);
    a.tokens = [];
    this.fails.delete(a.login);
    this.save(a);
    return temp;
  }

  /** 계정 토큰 → 계정 (없으면 null) */
  byToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const id = this.byTokenHash.get(sha256(token));
    return id ? this.accounts.get(id) ?? null : null;
  }

  get(id) {
    return id ? this.accounts.get(id) ?? null : null;
  }

  logout(token) {
    const a = this.byToken(token);
    if (!a) return false;
    const h = sha256(token);
    a.tokens = a.tokens.filter((t) => t.h !== h);
    this.byTokenHash.delete(h);
    this.save(a);
    return true;
  }

  /** 장착한 칭호 이름 (없으면 null) */
  titleOf(id) {
    const a = this.get(id);
    return a?.title ? achievementById(a.title)?.name ?? null : null;
  }

  /** 칭호 장착/해제 — 달성한 도전과제만 */
  setTitle(id, achievementId) {
    const a = this.get(id);
    if (!a) return false;
    if (achievementId !== null && !a.unlocked.includes(achievementId)) return false;
    a.title = achievementId;
    this.save(a);
    return true;
  }

  /**
   * 한 판 결과 기록.
   * @param {string} id
   * @param {{ winKey: string|null, solo: boolean }} r  winKey = 이겼을 때 통계 키(팀·중립 직업 id·lovers), 졌으면 null
   */
  recordGame(id, { winKey, solo }) {
    const a = this.get(id);
    if (!a) return null;
    const before = levelInfo(a.xp);
    const gained = xpForGame(winKey ? (solo ? 'solo' : 'team') : null);
    a.plays += 1;
    a.xp += gained;
    if (winKey) {
      a.totalWins += 1;
      a.wins[winKey] = (a.wins[winKey] ?? 0) + 1;
    }
    const unlocked = [];
    for (const ach of ACHIEVEMENTS) {
      if (a.totalWins >= ach.wins && !a.unlocked.includes(ach.id)) { a.unlocked.push(ach.id); unlocked.push(ach.id); }
    }
    this.save(a);
    return { xpGained: gained, levelBefore: before.level, ...publicMe(a), newAchievements: unlocked.map((u) => achievementById(u)) };
  }
}

/** 클라에 보낼 내 정보 (토큰·로그인 id 없음) */
export function publicMe(a) {
  const lv = levelInfo(a.xp);
  return {
    name: a.name,
    xp: a.xp,
    level: lv.level,
    levelXp: lv.into,
    levelNeed: lv.need,
    plays: a.plays,
    totalWins: a.totalWins,
    wins: { ...a.wins },
    unlocked: [...a.unlocked],
    title: a.title,
    hasPassword: !!a.pw, // 비밀번호 바꾸기 버튼을 보일지 (비밀번호 자체는 절대 안 보냄)
  };
}

/* ───────── HTTP ───────── */

/** 아주 단순한 IP당 횟수 제한 (기본 1분 창) */
function rateLimiter(max, windowMs = 60000) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const k = req.ip ?? 'x';
    const h = hits.get(k);
    if (!h || now - h.start > windowMs) hits.set(k, { start: now, n: 1 });
    else if (++h.n > max) return res.status(429).json({ error: 'rate' });
    if (hits.size > 5000) hits.clear();
    return next();
  };
}

const bearer = (req) => /^Bearer (\S+)$/.exec(req.get('authorization') ?? '')?.[1] ?? null;

/**
 * /api/config · /api/auth/* · /api/me*
 * @param {import('express').Express} app
 * @param {{ store: AccountStore, lobby?: object, googleClientId?: string, devLogin?: boolean, passwordLogin?: boolean, adminToken?: string, verify?: Function, log?: object }} opts
 */
export function mountAccountRoutes(app, { store, lobby = null, googleClientId = '', devLogin = false, passwordLogin = true, adminToken = '', verify = null, log = console }) {
  const verifyGoogle = verify ?? (googleClientId ? createGoogleVerifier({ clientId: googleClientId }) : null);
  const json = express.json({ limit: '4kb' });
  const limit = rateLimiter(30);
  const registerLimit = rateLimiter(10, 60 * 60000); // 가입은 IP당 시간당 10번
  // 저장소를 못 읽었으면(DB 장애) 계정 기능만 잠시 멈춘다 — 게임은 그대로, 빈 저장소에 덮어쓰지 않게
  const up = (_req, res, next) => (store.available ? next() : res.status(503).json({ error: 'storage' }));

  app.get('/api/config', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ googleClientId: googleClientId || null, devLogin: !!devLogin, passwordLogin: !!passwordLogin && store.available });
  });

  if (passwordLogin) {
    const creds = (req) => ({ u: req.body?.username, p: req.body?.password });
    app.post('/api/auth/register', registerLimit, up, json, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const { u, p } = creds(req);
      if (typeof u !== 'string' || typeof p !== 'string') return res.status(400).json({ error: 'bad request' });
      const r = await store.register(u, p);
      if (r.error) return res.status(r.error === 'taken' ? 409 : 400).json({ error: r.error, reason: r.reason });
      log.info?.('auth.register');
      return res.json({ token: r.token, me: publicMe(r.account) });
    });
    app.post('/api/auth/password', limit, up, json, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const { u, p } = creds(req);
      if (typeof u !== 'string' || typeof p !== 'string' || u.length > 40) return res.status(400).json({ error: 'bad request' });
      const r = await store.passwordLogin(u, p);
      if (r.error === 'locked') return res.status(429).json({ error: 'locked', retrySec: Math.ceil(r.retryMs / 1000) });
      if (r.error) return res.status(401).json({ error: 'invalid' });
      return res.json({ token: r.token, me: publicMe(r.account) });
    });
    app.post('/api/me/password', limit, up, json, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const r = await store.changePassword(bearer(req), req.body?.old, req.body?.new);
      if (r.error === 'login') return res.status(401).json({ error: 'login' });
      if (r.error === 'invalid') return res.status(403).json({ error: 'invalid' });
      if (r.error) return res.status(400).json({ error: r.error, reason: r.reason });
      return res.json({ ok: true });
    });
  }

  // 관리자: 비밀번호 초기화 (ADMIN_TOKEN이 있을 때만). 헤더 x-admin-token, 응답에 임시 비밀번호
  if (adminToken && adminToken.length >= 16) {
    const want = crypto.createHash('sha256').update(adminToken).digest();
    const isAdmin = (req) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(req.get('x-admin-token') ?? '')).digest(), want);
    app.post('/api/admin/reset-password', rateLimiter(10), up, json, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (!isAdmin(req)) return res.status(403).json({ error: 'forbidden' });
      const temp = typeof req.body?.username === 'string' ? await store.resetPassword(req.body.username) : null;
      if (!temp) return res.status(404).json({ error: 'not found' });
      log.info?.('admin.reset-password');
      return res.json({ tempPassword: temp });
    });
  }

  app.post('/api/auth/google', limit, up, json, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!verifyGoogle) return res.status(404).json({ error: 'disabled' });
    const cred = req.body?.credential;
    if (typeof cred !== 'string' || cred.length > 4000) return res.status(400).json({ error: 'bad request' });
    try {
      const g = await verifyGoogle(cred);
      const { token, account } = store.login(`google:${g.sub}`, g.name);
      return res.json({ token, me: publicMe(account) });
    } catch (e) {
      log.warn?.('auth.google.fail', { reason: String(e.message).slice(0, 40) });
      return res.status(401).json({ error: 'invalid' });
    }
  });

  // 개발 전용 로그인(구글 없이 화면·흐름 확인용): MAFIA_DEV_LOGIN=1 이고 운영 모드가 아닐 때만
  if (devLogin) {
    app.post('/api/auth/dev', limit, up, json, (req, res) => {
      const name = cleanName(req.body?.name) || '개발자';
      const { token, account } = store.login(`dev:${name}`, name);
      res.set('Cache-Control', 'no-store');
      res.json({ token, me: publicMe(account) });
    });
  }

  app.post('/api/auth/logout', limit, (req, res) => {
    store.logout(bearer(req));
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.get('/api/me', limit, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const a = store.byToken(bearer(req));
    if (!a) return res.status(401).json({ error: 'login' });
    return res.json({ me: publicMe(a) });
  });

  app.post('/api/me/title', limit, json, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const a = store.byToken(bearer(req));
    if (!a) return res.status(401).json({ error: 'login' });
    const want = req.body?.title ?? null;
    if (want !== null && (typeof want !== 'string' || !achievementById(want))) return res.status(400).json({ error: 'bad title' });
    if (!store.setTitle(a.id, want)) return res.status(403).json({ error: 'locked' });
    lobby?.refreshAccount?.(a.id); // 대기실에 있으면 바로 반영
    return res.json({ me: publicMe(a) });
  });
}
