// MAFIA 11 서버 진입점 — 정적 파일 서빙 + WebSocket.
// 환경변수는 .env.example 참고 (PORT, NODE_ENV, ALLOWED_ORIGINS, STATS_TOKEN, MAX_ROOMS, MAX_CONN_PER_IP, MAFIA_TIME_SCALE).
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import { WebSocketServer } from 'ws';
import { GAME_NAME, LIMITS, TIMING } from '../shared/constants.js';
import { LOCATIONS, MISSIONS } from '../shared/theme.js';
import { listRoles } from './roles/index.js'; // import 시점에 직업 정의 검증 (오류면 부팅 실패)
import { Lobby } from './lobby.js';
import { loadMaps, getSerializedMap, listMapIds } from './map/index.js';
import { attachNet, makeVerifyClient } from './net.js';
import { log, metrics } from './log.js';
import { AccountStore, fileBackend, mountAccountRoutes, pgBackend } from './accounts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(env.PORT) || 3000;
const DEV = env.NODE_ENV !== 'production';
const intEnv = (k, d) => (Number.isInteger(Number(env[k])) && Number(env[k]) > 0 ? Number(env[k]) : d);
const MAX_ROOMS = intEnv('MAX_ROOMS', LIMITS.MAX_ROOMS);
// 학교는 공유기(공인 IP) 하나 뒤에 반 전체가 있다. IP당 상한을 낮게 잡으면 정상 학생들이 막히므로 넉넉하게(기본 80).
const MAX_CONN_PER_IP = intEnv('MAX_CONN_PER_IP', LIMITS.MAX_CONN_PER_IP);
const ALLOWED_ORIGINS = String(env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const STATS_TOKEN = env.STATS_TOKEN || '';
const TRUST_PROXY = env.TRUST_PROXY !== '0';
// 계정(선택): 아이디·비밀번호 로그인은 늘 켜짐, GOOGLE_CLIENT_ID가 있으면 구글 로그인도.
// 기록은 DATABASE_URL(Postgres)이 있으면 거기, 없으면 DATA_DIR/accounts.json (무료 호스팅은 재배포 때 지워짐)
const DATABASE_URL = String(env.DATABASE_URL ?? '').trim();
const ADMIN_TOKEN = String(env.ADMIN_TOKEN ?? '').trim(); // 비밀번호 초기화용 (16자 이상일 때만 켜짐)
const GOOGLE_CLIENT_ID = String(env.GOOGLE_CLIENT_ID ?? '').trim();
const DEV_LOGIN = DEV && env.MAFIA_DEV_LOGIN === '1'; // 개발 전용: 구글 없이 이름만으로 로그인
const DATA_DIR = env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(root, 'data'); // 호스팅(프록시) 뒤라면 X-Forwarded-For로 실제 IP를 본다

// 버전 = package.json 버전 + 빌드 식별자(호스팅의 커밋 해시가 있으면 그것, 없으면 부팅 시각)
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const BUILD = (env.RENDER_GIT_COMMIT || env.SOURCE_VERSION || env.GIT_COMMIT || '').slice(0, 7) || Date.now().toString(36);
const VERSION = `${pkg.version}+${BUILD}`;

// 마지막 방어선: 예상 못 한 예외는 기록하고 종료한다(호스팅/프로세스 매니저가 재시작). 방 단위 오류는 lobby/game이 먼저 잡는다
process.on('uncaughtException', (e) => { log.error('uncaughtException', e); process.exit(1); });
process.on('unhandledRejection', (e) => { log.error('unhandledRejection', e instanceof Error ? e : { reason: String(e) }); process.exit(1); });

// 맵 빌드·검증 — 실패하면 이유를 출력하고 부팅 중단
try {
  loadMaps();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY);
app.use(compression());

// 구글 로그인 버튼(GIS) 스크립트·iframe — 설정됐을 때만 허용
const GSI = GOOGLE_CLIENT_ID ? ' https://accounts.google.com/gsi/' : '';
// 보안 헤더 + CSP (Pretendard 폰트 CDN 허용, 스크립트는 같은 출처만)
app.use((req, res, next) => {
  const host = req.headers.host ?? '';
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': GSI ? 'strict-origin-when-cross-origin' : 'same-origin', // 구글 로그인 버튼은 출처(origin) 정보가 필요하다
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': [
      "default-src 'self'",
      `script-src 'self'${GSI}`,
      `style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net${GSI}`,
      "font-src 'self' https://cdn.jsdelivr.net data:",
      "img-src 'self' data:",
      `connect-src 'self' ws://${host} wss://${host}${GSI}`,
      ...(GSI ? [`frame-src${GSI}`] : []),
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  });
  next();
});

// 정적 파일 캐시: index.html·JS·CSS는 매번 확인(no-cache + ETag — 배포하면 바로 반영), ?v= 붙은 파일은 장기, 아이콘은 하루
const staticOpts = {
  setHeaders(res, filePath) {
    if (res.req?.query?.v) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    else if (/\.(png|svg|ico)$/.test(filePath)) res.set('Cache-Control', 'public, max-age=86400');
    else res.set('Cache-Control', 'no-cache');
  },
};
app.use('/shared', express.static(path.join(root, 'shared'), staticOpts));
app.use(express.static(path.join(root, 'client'), staticOpts));

app.get('/healthz', (_req, res) => { res.set('Cache-Control', 'no-store'); res.json({ ok: true, version: VERSION }); });
app.get('/diag', (_req, res) => res.sendFile(path.join(root, 'client', 'diag.html')));
app.get('/api/map/:id', (req, res) => {
  const map = getSerializedMap(req.params.id);
  if (!map) return res.status(404).json({ error: 'map not found' });
  res.set('Cache-Control', 'public, max-age=300');
  res.json(map);
});
// "게임 방법"의 직업 소개 — 레지스트리에서 자동 (직업을 추가하면 문서를 고칠 필요가 없다). 공개 정보만
app.get('/api/roles', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json({ roles: listRoles().map((r) => ({ id: r.id, name: r.name, team: r.team, description: r.description, iconId: r.iconId ?? null })) });
});

// 개발 전용 시간 배속(테스트·soak용): MAFIA_TIME_SCALE=10 이면 회의·쿨타임이 10배 빠르다. 운영에선 무시
const TIME_SCALE = DEV ? Math.min(100, Math.max(1, Number(env.MAFIA_TIME_SCALE) || 1)) : 1;
const lobby = new Lobby({ dev: DEV, timeScale: TIME_SCALE, log, maxRooms: MAX_ROOMS, version: VERSION });
async function accountBackend() {
  if (!DATABASE_URL) return fileBackend(path.join(DATA_DIR, 'accounts.json'), log);
  const { default: pg } = await import('pg');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
  // 무료 Postgres(Neon 등)는 SSL 필수 → 기본은 인증서 검증하는 SSL. 주소에 sslmode=가 있으면 그 설정을 따른다
  const ssl = /[?&]sslmode=/.test(DATABASE_URL) ? undefined : local ? false : { rejectUnauthorized: true };
  const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 3, ssl, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000 });
  pool.on('error', (e) => log.error('accounts.pool', e));
  return pgBackend(pool);
}
const accounts = new AccountStore({ backend: await accountBackend(), log });
if (!(await accounts.ready)) log.warn('accounts.disabled', { reason: 'storage load failed — 계정 기능만 꺼지고 게임은 그대로' });
lobby.accounts = accounts;
mountAccountRoutes(app, { store: accounts, lobby, googleClientId: GOOGLE_CLIENT_ID, devLogin: DEV_LOGIN, adminToken: ADMIN_TOKEN, log });
app.get('/api/rooms', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ rooms: lobby.listOpenRooms() });
});

// 운영 지표 — STATS_TOKEN이 설정돼 있고 토큰이 맞을 때만 응답 (없으면 404)
app.get('/stats', (req, res) => {
  const tok = req.get('x-stats-token') ?? req.query.token;
  if (!STATS_TOKEN || tok !== STATS_TOKEN) return res.status(404).end();
  const mem = process.memoryUsage();
  res.set('Cache-Control', 'no-store');
  res.json({
    version: VERSION,
    uptimeSec: Math.round(process.uptime()),
    ...lobby.stats(),
    tick: { count: metrics.ticks, avgMs: metrics.ticks ? +(metrics.tickMsTotal / metrics.ticks).toFixed(3) : 0, maxMs: +metrics.tickMsMax.toFixed(3), overBudget: metrics.ticksOverBudget },
    net: { msgsIn: metrics.msgsIn, msgsOut: metrics.msgsOut, bytesOut: metrics.bytesOut },
    memMB: { rss: +(mem.rss / 1048576).toFixed(1), heapUsed: +(mem.heapUsed / 1048576).toFixed(1) },
  });
  if (req.query.reset === '1') metrics.reset();
});

const server = http.createServer(app);
const ipCounts = new Map();
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: LIMITS.MSG_MAX_BYTES, // 4KB 넘는 메시지는 연결 종료
  perMessageDeflate: false, // 작은 메시지가 많아 압축 이득보다 CPU 비용이 크다
  verifyClient: makeVerifyClient({ allowedOrigins: ALLOWED_ORIGINS, maxPerIp: MAX_CONN_PER_IP, trustProxy: TRUST_PROXY, counts: ipCounts, log }),
});
attachNet(wss, lobby, log, { counts: ipCounts, trustProxy: TRUST_PROXY });
const housekeep = setInterval(() => { try { lobby.housekeep(); } catch (e) { log.error('housekeep', e); } }, TIMING.HOUSEKEEP_MS);
housekeep.unref();

/** 같은 와이파이의 친구가 접속할 주소 (LAN 모드) */
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${PORT}`);
  }
  return out;
}

server.listen(PORT, () => {
  log.info('server.start', { version: VERSION, port: PORT, mode: DEV ? 'dev' : 'production', timeScale: TIME_SCALE, maxRooms: MAX_ROOMS, maxConnPerIp: MAX_CONN_PER_IP });
  // 사람이 읽는 안내 (JSON 로그와 별개)
  console.log(`[${GAME_NAME}] http://localhost:${PORT}  (${DEV ? '개발' : '운영'} 모드${TIME_SCALE !== 1 ? `, 시간 ×${TIME_SCALE}` : ''}) v${VERSION}`);
  const lan = lanUrls();
  if (lan.length) console.log(`[${GAME_NAME}] 같은 와이파이의 친구는 이 주소로: ${lan.join('  ')}`);
  console.log(`[${GAME_NAME}] 직업 ${listRoles().map((r) => r.name).join(', ')} | 우주선 장소 ${LOCATIONS.length}곳, 미션 ${MISSIONS.length}개 | 맵 ${listMapIds().join(', ')}`);
});

// 종료 신호(호스팅 재배포 등): 새 연결을 막고 정리
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    log.info('server.stop', { signal: sig });
    clearInterval(housekeep);
    wss.close();
    setTimeout(() => process.exit(0), 3000).unref();
    // 남은 기록을 다 쓴 뒤 끝낸다 (DB면 비동기)
    Promise.resolve(accounts.close()).catch((e) => log.error('accounts.close', e))
      .finally(() => server.close(() => process.exit(0)));
  });
}
