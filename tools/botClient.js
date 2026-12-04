// 개발용 봇: 방에 들어가 준비하고, 게임이 시작되면 랜덤으로 돌아다닌다.
//   node tools/botClient.js --room ABCD --count 6 [--url ws://localhost:3000/ws]
// 시야/보간을 눈으로 확인하는 용도. 봇은 방장이 될 수 없으니 브라우저로 방을 먼저 만든다.
import WebSocket from 'ws';
import { C2S, S2C, PHASE, WORLD } from '../shared/constants.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1]]);
  return acc;
}, []));
const room = (args.room ?? '').toUpperCase();
const count = Math.min(14, Number(args.count ?? 5));
const url = args.url ?? `ws://localhost:${process.env.PORT ?? 3000}/ws`;
if (!/^[A-Z]{4}$/.test(room)) {
  console.error('사용법: node tools/botClient.js --room ABCD --count 6 [--url ws://host/ws]');
  process.exit(1);
}

function startBot(i) {
  const ws = new WebSocket(url);
  const send = (t, p = {}) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t, ...p }));
  let phase = PHASE.LOBBY, seq = 0, dir = { dx: 0, dy: 0 }, nextTurn = 0, last = null, stuck = 0;
  const pick = () => {
    const a = Math.random() * Math.PI * 2;
    dir = Math.random() < 0.15 ? { dx: 0, dy: 0 } : { dx: Math.cos(a), dy: Math.sin(a) };
    nextTurn = Date.now() + 1000 + Math.random() * 2500;
  };
  ws.on('open', () => send(C2S.JOIN_ROOM, { name: `봇${i + 1}`, code: room }));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === S2C.ROOM_STATE && m.phase === PHASE.LOBBY && !m.players.find((p) => p.id === m.you)?.ready) send(C2S.SET_READY, { ready: true });
    if (m.t === S2C.PHASE_CHANGE) phase = m.phase;
    if (m.t === S2C.ERROR) console.log(`봇${i + 1}: ${m.msg}`);
    if (m.t === S2C.SNAPSHOT) {
      // 벽에 막혀 제자리면 방향을 바꾼다
      if (last && Math.hypot(m.self.x - last.x, m.self.y - last.y) < 0.5 && (dir.dx || dir.dy)) stuck += 1; else stuck = 0;
      last = m.self;
      if (stuck > 4) { pick(); stuck = 0; }
    }
  });
  ws.on('close', () => console.log(`봇${i + 1} 연결 종료`));
  setInterval(() => {
    if (phase !== PHASE.PLAYING) return;
    if (Date.now() > nextTurn) pick();
    if (!dir.dx && !dir.dy) return; // 실제 클라처럼 멈춰 있으면 보내지 않음
    seq += 1;
    send(C2S.INPUT, { seq, dx: +dir.dx.toFixed(3), dy: +dir.dy.toFixed(3) });
  }, 1000 / WORLD.INPUT_HZ); // 입력 1개 = 1/INPUT_HZ초 이동 (클라와 동일)
}

for (let i = 0; i < count; i++) setTimeout(() => startBot(i), i * 120);
console.log(`봇 ${count}명 → 방 ${room} (${url})`);
