// 개발용 봇: 방에 들어가 준비하고, 게임이 시작되면 돌아다닌다.
//   node tools/botClient.js --room ABCD --count 6 [--url ws://localhost:3000/ws] [--aggressive]
//   node tools/botClient.js --create --count 7 --aggressive   ← 봇 1이 방을 만들고 모두 준비되면 시작 (브라우저 없이 끝까지)
// --aggressive: 마피아 봇은 보이는 시민을 쫓아가 킬(Q)을 시도, 시민 봇은 그냥 배회.
// 봇은 서버가 보내 주는 정보(스냅샷 시야, 자기 직업 메타)만 쓴다 — 실제 클라와 같은 조건.
import WebSocket from 'ws';
import { C2S, S2C, PHASE, WORLD, resolveRangeTiles } from '../shared/constants.js';

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const create = flag('create');
const aggressive = flag('aggressive');
let room = (opt('room', '') ?? '').toUpperCase();
const count = Math.min(14, Number(opt('count', 5)));
const url = opt('url', `ws://localhost:${process.env.PORT ?? 3000}/ws`);
if (!create && !/^[A-Z]{4}$/.test(room)) {
  console.error('사용법: node tools/botClient.js (--room ABCD | --create) --count 6 [--aggressive] [--url ws://host/ws]');
  process.exit(1);
}

const TS = WORLD.TILE;
const results = { over: false };

function startBot(i, { host = false, onRoom } = {}) {
  const ws = new WebSocket(url);
  const send = (t, p = {}) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t, ...p }));
  const name = `봇${i + 1}`;
  let phase = PHASE.LOBBY, seq = 0, dir = { dx: 0, dy: 0 }, nextTurn = 0, last = null, stuck = 0;
  let role = null, teammates = new Set(), settings = null, self = null, others = [], alive = true;
  let detourUntil = 0, lastTry = 0, started = false;
  const killAbility = () => role?.abilities?.find((a) => a.target === 'nearbyPlayer');
  const pick = () => {
    const a = Math.random() * Math.PI * 2;
    dir = Math.random() < 0.15 ? { dx: 0, dy: 0 } : { dx: Math.cos(a), dy: Math.sin(a) };
    nextTurn = Date.now() + 1000 + Math.random() * 2500;
  };

  ws.on('open', () => (host ? send(C2S.CREATE_ROOM, { name }) : send(C2S.JOIN_ROOM, { name, code: room })));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    switch (m.t) {
      case S2C.ROOM_STATE: {
        settings = m.settings;
        if (host && m.code && !room) { room = m.code; onRoom?.(room); }
        const me = m.players.find((p) => p.id === m.you);
        if (m.phase === PHASE.LOBBY && !host && !me?.ready) send(C2S.SET_READY, { ready: true });
        if (host && m.phase === PHASE.LOBBY && !started && m.players.length >= count && m.players.every((p) => p.isHost || p.ready)) {
          started = true;
          send(C2S.START_GAME);
        }
        break;
      }
      case S2C.ROLE_REVEAL:
        role = m.role;
        teammates = new Set(m.teammates.map((t) => t.id));
        if (aggressive) console.log(`${name}: ${role.name}`);
        break;
      case S2C.PHASE_CHANGE: phase = m.phase; break;
      case S2C.YOU_DIED: alive = false; console.log(`${name} 사망`); break;
      case S2C.ABILITY_DENIED: break;
      case S2C.GAME_OVER:
        if (!results.over) {
          results.over = true;
          console.log(`게임 종료: ${m.winner} 승 (${m.reasonText})`);
          for (const p of m.players) console.log(`  ${p.name} · ${p.role?.name} · ${p.alive ? '생존' : '사망'}`);
          setTimeout(() => process.exit(0), 300);
        }
        break;
      case S2C.ERROR: console.log(`${name}: ${m.msg}`); break;
      case S2C.SNAPSHOT:
        // 벽에 막혀 제자리면 방향을 바꾼다
        if (last && Math.hypot(m.self.x - last.x, m.self.y - last.y) < 0.5 && (dir.dx || dir.dy)) stuck += 1; else stuck = 0;
        last = m.self; self = m.self; others = m.others;
        if (stuck > 4) { pick(); stuck = 0; detourUntil = Date.now() + 1200; }
        break;
      default:
    }
  });
  ws.on('close', () => { if (!results.over) console.log(`${name} 연결 종료`); });

  setInterval(() => {
    if (phase !== PHASE.PLAYING) return;
    const ka = aggressive && alive ? killAbility() : null;
    if (ka && self && Date.now() > detourUntil) {
      // 보이는 비동료 중 가장 가까운 대상을 쫓는다 (서버가 시야 안만 보내므로 정당한 정보)
      let best = null, bd = Infinity;
      for (const o of others) {
        if (o.ghost || teammates.has(o.id)) continue;
        const d = Math.hypot(o.x - self.x, o.y - self.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        dir = { dx: (best.x - self.x) / bd, dy: (best.y - self.y) / bd };
        nextTurn = Date.now() + 600;
        const range = resolveRangeTiles(ka.range, settings) * TS;
        if (bd <= range && Date.now() - lastTry > 400) {
          lastTry = Date.now();
          send(C2S.USE_ABILITY, { id: ka.id, targetId: best.id });
        }
      }
    }
    if (Date.now() > nextTurn) pick();
    if (!dir.dx && !dir.dy) return; // 실제 클라처럼 멈춰 있으면 보내지 않음
    seq += 1;
    send(C2S.INPUT, { seq, dx: +dir.dx.toFixed(3), dy: +dir.dy.toFixed(3) });
  }, 1000 / WORLD.INPUT_HZ); // 입력 1개 = 1/INPUT_HZ초 이동 (클라와 동일)
}

if (create) {
  startBot(0, {
    host: true,
    onRoom: (code) => {
      console.log(`방 ${code} 생성 — 봇 ${count}명 (${url})${aggressive ? ' · aggressive' : ''}`);
      for (let i = 1; i < count; i++) setTimeout(() => startBot(i), i * 120);
    },
  });
} else {
  for (let i = 0; i < count; i++) setTimeout(() => startBot(i), i * 120);
  console.log(`봇 ${count}명 → 방 ${room} (${url})${aggressive ? ' · aggressive' : ''}`);
}
