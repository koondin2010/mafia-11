// 계정(선택): 구글 로그인 → 우리 서버의 계정 토큰 → 통계·경험치·도전과제·칭호.
// 로그인은 게임 규칙과 무관하다. 로그인하지 않아도 지금처럼 그대로 논다.
//
// - 구글 ID 토큰(GIS가 브라우저에서 받아 준 JWT)은 구글 공개키(JWKS, RS256)로 서명·발급자·대상(GOOGLE_CLIENT_ID)·만료를 직접 검증한다.
//   새 의존성 없이 node:crypto만 쓴다. 이메일은 저장하지 않는다(구글 계정 id `sub`와 표시 이름만).
// - 검증이 끝나면 우리 서버가 무작위 계정 토큰을 발급한다. 저장소에는 그 토큰의 sha256만 둔다.
// - 저장은 DATA_DIR/accounts.json 한 파일(임시 파일에 쓰고 rename — 중간에 꺼져도 깨지지 않음, 1초 모아 쓰기).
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

/* ───────── 저장소 ───────── */

export class AccountStore {
  /** @param {{ file?: string|null, log?: object, now?: () => number }} opts  file이 null이면 메모리에만 */
  constructor({ file = null, log = console, now = Date.now } = {}) {
    this.file = file;
    this.log = log;
    this.now = now;
    /** @type {Map<string, object>} */
    this.accounts = new Map();
    this.byTokenHash = new Map();
    this.byLogin = new Map(); // 'google:<sub>' → id
    this.saveTimer = null;
    this.load();
  }

  load() {
    if (!this.file) return;
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const a of data.accounts ?? []) this.index(a);
      this.log.info?.('accounts.load', { count: this.accounts.size });
    } catch (e) {
      if (e.code !== 'ENOENT') this.log.error?.('accounts.load', e);
    }
  }

  index(a) {
    a.wins ??= {};
    a.unlocked ??= [];
    a.tokens ??= [];
    this.accounts.set(a.id, a);
    this.byLogin.set(a.login, a.id);
    for (const t of a.tokens) this.byTokenHash.set(t.h, a.id);
  }

  /** 1초 모아서 한 번 쓴다 */
  save() {
    this.dirty = true;
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.flush(); }, 1000);
    this.saveTimer.unref?.();
  }

  flush() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.file || !this.dirty) return; // 바뀐 게 없으면 쓰지 않는다
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, accounts: [...this.accounts.values()] }));
      fs.renameSync(tmp, this.file);
    } catch (e) {
      this.log.error?.('accounts.save', e);
    }
  }

  /** 로그인(구글 sub 등) → 계정 찾기/만들기 + 새 계정 토큰 발급 */
  login(login, name) {
    let id = this.byLogin.get(login);
    let a = id ? this.accounts.get(id) : null;
    if (!a) {
      id = crypto.randomBytes(9).toString('base64url');
      a = { id, login, name, createdAt: this.now(), xp: 0, plays: 0, totalWins: 0, wins: {}, unlocked: [], title: null, tokens: [] };
      this.index(a);
    }
    if (name) a.name = name;
    const token = crypto.randomBytes(32).toString('base64url');
    const h = sha256(token);
    a.tokens.push({ h, at: this.now() });
    while (a.tokens.length > MAX_TOKENS_PER_ACCOUNT) this.byTokenHash.delete(a.tokens.shift().h);
    this.byTokenHash.set(h, a.id);
    this.save();
    return { token, account: a };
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
    this.save();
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
    this.save();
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
    this.save();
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
  };
}

/* ───────── HTTP ───────── */

/** 아주 단순한 IP당 분당 횟수 제한 */
function rateLimiter(perMin) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const k = req.ip ?? 'x';
    const h = hits.get(k);
    if (!h || now - h.start > 60000) hits.set(k, { start: now, n: 1 });
    else if (++h.n > perMin) return res.status(429).json({ error: 'rate' });
    if (hits.size > 5000) hits.clear();
    return next();
  };
}

const bearer = (req) => /^Bearer (\S+)$/.exec(req.get('authorization') ?? '')?.[1] ?? null;

/**
 * /api/config · /api/auth/* · /api/me*
 * @param {import('express').Express} app
 * @param {{ store: AccountStore, lobby?: object, googleClientId?: string, devLogin?: boolean, verify?: Function, log?: object }} opts
 */
export function mountAccountRoutes(app, { store, lobby = null, googleClientId = '', devLogin = false, verify = null, log = console }) {
  const verifyGoogle = verify ?? (googleClientId ? createGoogleVerifier({ clientId: googleClientId }) : null);
  const json = express.json({ limit: '4kb' });
  const limit = rateLimiter(30);

  app.get('/api/config', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ googleClientId: googleClientId || null, devLogin: !!devLogin });
  });

  app.post('/api/auth/google', limit, json, async (req, res) => {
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
    app.post('/api/auth/dev', limit, json, (req, res) => {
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
