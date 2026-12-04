// MAFIA 11 서버 진입점 — 정적 파일 서빙 + WebSocket.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { GAME_NAME } from '../shared/constants.js';
import { LOCATIONS, MISSIONS } from '../shared/theme.js';
import { listRoles } from './roles/index.js'; // import 시점에 직업 정의 검증 (오류면 부팅 실패)
import { Lobby } from './lobby.js';
import { loadMaps, getSerializedMap, listMapIds } from './map/index.js';
import { attachNet } from './net.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const DEV = process.env.NODE_ENV !== 'production';

// 맵 빌드·검증 — 실패하면 이유를 출력하고 부팅 중단
try {
  loadMaps();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use('/shared', express.static(path.join(root, 'shared')));
app.use(express.static(path.join(root, 'client')));
app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.get('/api/map/:id', (req, res) => {
  const map = getSerializedMap(req.params.id);
  if (!map) return res.status(404).json({ error: 'map not found' });
  res.set('Cache-Control', 'public, max-age=300');
  res.json(map);
});

// 개발 전용 시간 배속(테스트·soak용): MAFIA_TIME_SCALE=10 이면 회의·쿨타임이 10배 빠르다. 운영에선 무시
const TIME_SCALE = DEV ? Math.min(100, Math.max(1, Number(process.env.MAFIA_TIME_SCALE) || 1)) : 1;
const lobby = new Lobby({ dev: DEV, timeScale: TIME_SCALE });
app.get('/api/rooms', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ rooms: lobby.listOpenRooms() });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
attachNet(wss, lobby);

server.listen(PORT, () => {
  console.log(`[${GAME_NAME}] http://localhost:${PORT}  (${DEV ? '개발' : '운영'} 모드${TIME_SCALE !== 1 ? `, 시간 ×${TIME_SCALE}` : ''})`);
  console.log(`[${GAME_NAME}] 직업 ${listRoles().map((r) => r.name).join(', ')} | 우주선 장소 ${LOCATIONS.length}곳, 미션 ${MISSIONS.length}개 | 맵 ${listMapIds().join(', ')}`);
});
