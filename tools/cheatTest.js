// 부정행위·악성 입력 검사 — 실제 서버를 띄우고 "조작된 클라이언트"처럼 메시지를 보낸다.
//   npm run cheat-test            ← 결과를 콘솔과 docs/SECURITY_CHECK.md 표로 남긴다
//   node tools/cheatTest.js --no-write
// 서버는 개발 모드 + 시간 배속(MAFIA_TIME_SCALE=10)으로 띄운다. 회의를 여는 데만 개발용 debug 메시지를 쓴다
// (운영 모드에서 debug가 거부되는 것은 test/http.test.js가 따로 확인한다).
// 각 항목은 ① 기대한 거부/무시가 일어났는지 ② 게임 상태가 바뀌지 않았는지 ③ 서버가 계속 응답하는지를 본다.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { C2S, S2C, PHASE, WORLD, ERR } from '../shared/constants.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = ((p) => (p === 4190 ? 4191 : p))(4100 + Math.floor(Math.random() * 400)); // 4190은 fetch 금지 포트
const BASE = `http://127.0.0.1:${PORT}`;
const WS_URL = `ws://127.0.0.1:${PORT}/ws`;
const SCALE = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [path.join(root, 'server/index.js')], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', MAFIA_TIME_SCALE: String(SCALE), MAX_CONN_PER_IP: '60', DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'm11cheat-')), DATABASE_URL: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', (d) => { serverOut += d; });
server.stderr.on('data', (d) => { serverOut += d; });

/** 테스트용 연결 — 받은 메시지를 쌓아 두고 조건이 맞을 때까지 기다린다 */
class Conn {
  constructor(name) {
    this.name = name;
    this.msgs = [];
    this.closed = null;
    this.ws = new WebSocket(WS_URL);
    this.ws.on('message', (d) => { try { this.msgs.push(JSON.parse(String(d))); } catch { /* 무시 */ } });
    this.ws.on('close', (code) => { this.closed = code; });
    this.ws.on('error', () => {});
  }

  ready() { return this.waitFor((m) => m.t === S2C.WELCOME); }
  send(t, p = {}) { this.raw(JSON.stringify({ t, ...p })); }
  raw(data) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(data); }
  mark() { return this.msgs.length; }
  since(i) { return this.msgs.slice(i); }
  last(t) { return [...this.msgs].reverse().find((m) => m.t === t); }

  async waitFor(pred, ms = 4000, from = 0) {
    const t0 = Date.now();
    for (;;) {
      const m = this.msgs.slice(from).find(pred);
      if (m) return m;
      if (Date.now() - t0 > ms) return null;
      await sleep(15);
    }
  }

  async waitClose(ms = 3000) {
    const t0 = Date.now();
    while (this.closed === null && Date.now() - t0 < ms) await sleep(15);
    return this.closed;
  }
}

const results = [];
/** 한 항목 실행: fn이 {ok, detail}을 돌려준다. 끝나면 서버 생존도 확인 */
async function check(group, attack, expected, fn) {
  let r;
  try { r = await fn(); } catch (e) { r = { ok: false, detail: `예외: ${e.message}` }; }
  const alive = await fetch(`${BASE}/healthz`).then((x) => x.ok).catch(() => false);
  const ok = r.ok && alive;
  results.push({ group, attack, expected, ok, detail: alive ? r.detail : `${r.detail} · 서버 응답 없음` });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${group}] ${attack}${ok ? '' : ` — ${r.detail}`}`);
}

const isErr = (code) => (m) => m.t === S2C.ERROR && (!code || m.code === code);

async function main() {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${BASE}/healthz`).then((x) => x.ok).catch(() => false)) break;
    await sleep(100);
  }

  /* ───── 1. 메시지 모양 ───── */
  const a = new Conn('a');
  await a.ready();

  await check('형식', '깨진 JSON `{"t":`', 'BAD_MESSAGE 오류 · 연결 유지', async () => {
    const i = a.mark(); a.raw('{"t":');
    const m = await a.waitFor(isErr(ERR.BAD_MESSAGE), 2000, i);
    return { ok: !!m && a.closed === null, detail: m ? '거부됨' : '응답 없음' };
  });
  await check('형식', 'JSON이 아닌 값(`null`, `[]`, `123`, `"x"`)', '각각 BAD_MESSAGE', async () => {
    const i = a.mark();
    for (const v of ['null', '[]', '123', '"x"']) a.raw(v);
    await sleep(300);
    const n = a.since(i).filter(isErr(ERR.BAD_MESSAGE)).length;
    return { ok: n === 4 && a.closed === null, detail: `${n}/4 거부` };
  });
  await check('형식', '타입 위반 `chat{text:123}` · `setReady{ready:"yes"}` · `input{seq:1.5}`', 'BAD_MESSAGE', async () => {
    const i = a.mark();
    a.send('chat', { text: 123 }); a.send('setReady', { ready: 'yes' }); a.send('input', { seq: 1.5, dx: 0, dy: 0 });
    await sleep(300);
    const n = a.since(i).filter(isErr(ERR.BAD_MESSAGE)).length;
    return { ok: n === 3, detail: `${n}/3 거부` };
  });
  await check('형식', '필수 필드 누락 `joinRoom{name}` · `vote{}`', 'BAD_MESSAGE', async () => {
    const i = a.mark();
    a.send('joinRoom', { name: '해커' }); a.send('vote', {});
    await sleep(300);
    const n = a.since(i).filter(isErr(ERR.BAD_MESSAGE)).length;
    return { ok: n === 2, detail: `${n}/2 거부` };
  });
  await check('형식', '없는 타입 · 프로토타입 키(`__proto__`, `constructor`, `toString`)', 'BAD_MESSAGE (핸들러 조회 안 됨)', async () => {
    const i = a.mark();
    for (const t of ['nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty']) a.send(t);
    a.raw('{"t":"setSettings","settings":{"__proto__":{"isHost":true}}}');
    await sleep(300);
    const n = a.since(i).filter(isErr()).length;
    return { ok: n === 6 && a.closed === null, detail: `${n}/6 거부` };
  });
  await check('형식', '256자 넘는 문자열 필드(닉네임 300자)', 'BAD_MESSAGE', async () => {
    const i = a.mark(); a.send('createRoom', { name: 'x'.repeat(300) });
    const m = await a.waitFor(isErr(ERR.BAD_MESSAGE), 2000, i);
    return { ok: !!m, detail: m ? '거부됨' : '응답 없음' };
  });
  await check('형식', '바이너리 프레임', 'BAD_MESSAGE', async () => {
    const i = a.mark(); a.ws.send(Buffer.from([1, 2, 3]));
    const m = await a.waitFor(isErr(ERR.BAD_MESSAGE), 2000, i);
    return { ok: !!m, detail: m ? '거부됨' : '응답 없음' };
  });
  await check('형식', '4KB 넘는 메시지(5,000바이트)', '연결 종료(1009) · 서버 정상', async () => {
    const c = new Conn('big'); await c.ready();
    c.raw(JSON.stringify({ t: 'chat', text: 'x'.repeat(5000) }));
    const code = await c.waitClose();
    return { ok: code === 1009, detail: `종료 코드 ${code}` };
  });
  await check('형식', '메시지 폭주(일반 메시지 400개 한꺼번에)', '레이트리밋 경고 후 연결 종료(1008)', async () => {
    const c = new Conn('flood'); await c.ready();
    for (let k = 0; k < 400; k++) c.send('setReady', { ready: true });
    const code = await c.waitClose();
    return { ok: code === 1008 && c.msgs.some(isErr(ERR.RATE_LIMITED)), detail: `종료 코드 ${code}` };
  });

  /* ───── 2. 대기실: 권한 · 토큰 · 입장 ───── */
  const host = new Conn('host'); await host.ready();
  host.send(C2S.CREATE_ROOM, { name: '방장' });
  const rs = await host.waitFor((m) => m.t === S2C.ROOM_STATE);
  const code = rs.code;
  const players = [host];
  for (let k = 1; k < 5; k++) {
    const c = new Conn(`p${k}`); await c.ready();
    c.send(C2S.JOIN_ROOM, { name: `참가${k}` });
    players.push(c);
  }
  for (const c of players.slice(1)) {
    c.send(C2S.JOIN_ROOM, { name: c.name, code });
    await c.waitFor((m) => m.t === S2C.ROOM_STATE);
  }
  const p1 = players[1];
  const idOf = (c) => c.last(S2C.ROOM_STATE)?.you;
  const playerCount = () => host.last(S2C.ROOM_STATE).players.length;

  await check('권한', '방장이 아닌 사람의 방장 전용 동작(kick · transferHost · setLock · setSettings · startGame)', '전부 NOT_HOST · 상태 그대로', async () => {
    const i = p1.mark();
    p1.send(C2S.KICK, { playerId: idOf(host) });
    p1.send(C2S.TRANSFER_HOST, { playerId: idOf(p1) });
    p1.send(C2S.SET_LOCK, { locked: true });
    p1.send(C2S.SET_SETTINGS, { settings: { killCooldown: 10 } });
    p1.send(C2S.START_GAME);
    await sleep(400);
    const n = p1.since(i).filter(isErr(ERR.NOT_HOST)).length;
    const st = host.last(S2C.ROOM_STATE);
    const stillHost = st.players.find((x) => x.isHost)?.id === idOf(host);
    return { ok: n === 5 && st.players.length === 5 && !st.locked && stillHost, detail: `${n}/5 거부 · 인원 ${st.players.length} · 방장 그대로 ${stillHost}` };
  });
  await check('권한', '없는 사람·자기 자신 강퇴(방장)', 'ACTION_DENIED', async () => {
    const i = host.mark();
    host.send(C2S.KICK, { playerId: 'no-such-id' }); host.send(C2S.KICK, { playerId: idOf(host) });
    await sleep(300);
    const n = host.since(i).filter(isErr(ERR.ACTION_DENIED)).length;
    return { ok: n === 2 && playerCount() === 5, detail: `${n}/2 거부` };
  });
  await check('재접속', '가짜 세션 토큰으로 resume', 'resumeFailed(expired) · 방 정보 없음', async () => {
    const c = new Conn('fake'); await c.ready();
    c.send(C2S.RESUME, { token: 'f'.repeat(32) });
    const m = await c.waitFor((x) => x.t === S2C.RESUME_FAILED || x.t === S2C.RESUMED, 2000);
    c.ws.close();
    return { ok: m?.t === S2C.RESUME_FAILED, detail: m ? `${m.t} ${m.reason ?? ''}` : '응답 없음' };
  });
  await check('재접속', '64자 넘는 토큰', 'BAD_MESSAGE', async () => {
    const c = new Conn('longtok'); await c.ready();
    c.send(C2S.RESUME, { token: 'a'.repeat(200) });
    const m = await c.waitFor(isErr(ERR.BAD_MESSAGE), 2000);
    c.ws.close();
    return { ok: !!m, detail: m ? '거부됨' : '응답 없음' };
  });
  await check('재접속', '스스로 나간 뒤 옛 토큰으로 resume(만료 토큰)', 'resumeFailed(expired)', async () => {
    const c = new Conn('leaver'); await c.ready();
    c.send(C2S.JOIN_ROOM, { name: '나갈사람', code });
    const s = await c.waitFor((x) => x.t === S2C.SESSION);
    c.send(C2S.LEAVE_ROOM);
    await c.waitFor((x) => x.t === S2C.LEFT_ROOM);
    c.ws.close();
    const d = new Conn('thief'); await d.ready();
    d.send(C2S.RESUME, { token: s.token });
    const m = await d.waitFor((x) => x.t === S2C.RESUME_FAILED || x.t === S2C.RESUMED, 2000);
    d.ws.close();
    return { ok: m?.t === S2C.RESUME_FAILED && m.reason === 'expired' && playerCount() === 5, detail: m ? `${m.t} ${m.reason ?? ''}` : '응답 없음' };
  });
  await check('채팅', '스크립트 태그 `<script>…</script><img onerror>` 전송', '글자 그대로 전달(서버는 해석 안 함, 클라는 textContent)', async () => {
    const payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const i = p1.mark();
    host.send(C2S.CHAT, { text: payload });
    const m = await p1.waitFor((x) => x.t === S2C.CHAT_MSG, 2000, i);
    const text = m?.messages?.[0]?.text;
    return { ok: text === payload, detail: text === payload ? '문자열로 전달' : `받은 값 ${text}` };
  });
  await check('채팅', '제어·방향 바꿈 문자(`\\u0000`, `\\u202E`)', '제거된 뒤 전달', async () => {
    await sleep(1100);
    const i = p1.mark();
    host.send(C2S.CHAT, { text: 'a\u0000b‮c​d' });
    const m = await p1.waitFor((x) => x.t === S2C.CHAT_MSG, 2000, i);
    const text = m?.messages?.[0]?.text;
    return { ok: text === 'abcd', detail: `받은 값 ${JSON.stringify(text)}` };
  });
  await check('채팅', '채팅 도배(1초에 8개)', '1개만 전달, 나머지 CHAT_TOO_FAST', async () => {
    await sleep(1100);
    const i = p1.mark(); const j = host.mark();
    for (let k = 0; k < 8; k++) host.send(C2S.CHAT, { text: `도배${k}` });
    await sleep(500);
    const got = p1.since(i).filter((x) => x.t === S2C.CHAT_MSG).length;
    const denied = host.since(j).filter(isErr(ERR.CHAT_TOO_FAST)).length;
    return { ok: got === 1 && denied === 7, detail: `전달 ${got} · 거부 ${denied}` };
  });
  await check('페이즈', '대기실에서 게임 동작(vote · report · useAbility · missionStart · vent · input)', '무시 또는 거부 · 게임 메시지 없음 · 대기실 그대로', async () => {
    const i = p1.mark();
    p1.send(C2S.VOTE, { target: 'skip' }); p1.send(C2S.REPORT); p1.send(C2S.USE_ABILITY, { id: 'kill', targetId: idOf(host) });
    p1.send(C2S.MISSION_START, { missionId: 'x' }); p1.send(C2S.VENT, { action: 'enter', ventId: 'v1' }); p1.send(C2S.INPUT, { seq: 1, dx: 1, dy: 0 });
    await sleep(400);
    const gameMsgs = p1.since(i).filter((x) => [S2C.SNAPSHOT, S2C.MEETING_START, S2C.MISSION_PUZZLE, S2C.ROLE_REVEAL, S2C.PHASE_CHANGE].includes(x.t)).length;
    const errs = p1.since(i).filter(isErr()).length;
    return { ok: gameMsgs === 0 && host.last(S2C.ROOM_STATE).phase === PHASE.LOBBY, detail: `게임 메시지 0 · 오류 응답 ${errs}개(나머지는 조용히 무시)` };
  });

  /* ───── 3. 게임 중 ───── */
  host.send(C2S.SET_SETTINGS, { settings: { roleDetail: true, mafiaCount: 1, discussTime: 0, voteTime: 15, emergencyCooldown: 10, emergencyInitialCooldown: 0, roleGunner: 0, rolePlague: 0, rolePsycho: 0, roleGoose: 0, roleMechanic: 0, roleVigilante: 0 } });
  await sleep(200);
  for (const c of players.slice(1)) c.send(C2S.SET_READY, { ready: true });
  await sleep(300);
  host.send(C2S.START_GAME);
  for (const c of players) await c.waitFor((m) => m.t === S2C.PHASE_CHANGE && m.phase === PHASE.PLAYING, 5000);
  const roleOf = (c) => c.last(S2C.ROLE_REVEAL)?.role;
  const mafia = players.find((c) => roleOf(c)?.team === 'mafia');
  const citizens = players.filter((c) => c !== mafia).sort((x, y) => (x === host) - (y === host)); // 방장은 뒤로
  const snap = async (c) => { const i = c.mark(); return (await c.waitFor((m) => m.t === S2C.SNAPSHOT, 2000, i))?.self; };

  await check('입장', '게임 중인 방에 새로 입장', 'GAME_IN_PROGRESS("게임이 진행 중이에요…")', async () => {
    const c = new Conn('late'); await c.ready();
    c.send(C2S.JOIN_ROOM, { name: '늦은사람', code });
    const m = await c.waitFor(isErr(), 2000);
    c.ws.close();
    return { ok: m?.code === ERR.GAME_IN_PROGRESS, detail: m?.msg ?? '응답 없음' };
  });
  await check('이동', '큰 dx/dy(`dx:100`) · 음수/거대 seq', 'BAD_MESSAGE · 위치 그대로', async () => {
    const c = citizens[0];
    const before = await snap(c);
    const i = c.mark();
    c.send(C2S.INPUT, { seq: 1, dx: 100, dy: 0 }); c.send(C2S.INPUT, { seq: -5, dx: 1, dy: 0 }); c.send(C2S.INPUT, { seq: 2 ** 40, dx: 1, dy: 0 });
    await sleep(300);
    const after = await snap(c);
    const n = c.since(i).filter(isErr(ERR.BAD_MESSAGE)).length;
    const moved = Math.hypot(after.x - before.x, after.y - before.y);
    return { ok: n === 3 && moved < 1, detail: `${n}/3 거부 · 이동 ${moved.toFixed(1)}px` };
  });
  await check('이동', '입력 폭주(300개를 한꺼번에, 1.4배 대각선 벡터)', '속도 그대로 · 최대 1.5초 분량만 이동(대기열 상한)', async () => {
    const c = citizens[1];
    const before = await snap(c);
    for (let k = 1; k <= 300; k++) c.send(C2S.INPUT, { seq: 1000 + k, dx: 1.4, dy: 1.4 });
    await sleep(1800);
    const after = await snap(c);
    const moved = Math.hypot(after.x - before.x, after.y - before.y);
    const maxPx = WORLD.BASE_SPEED_TILES * WORLD.TILE * 1.5 * 1.05; // 대기열 45개 = 1.5초
    return { ok: moved <= maxPx && c.closed === null, detail: `이동 ${moved.toFixed(0)}px ≤ ${maxPx.toFixed(0)}px · 연결 유지` };
  });
  await check('능력', '조작된 targetId(없는 id · 자기 자신 · 먼 사람)로 킬', 'abilityDenied · 아무도 안 죽음', async () => {
    const i = mafia.mark();
    mafia.send(C2S.USE_ABILITY, { id: 'kill', targetId: 'ghost-id' });
    mafia.send(C2S.USE_ABILITY, { id: 'kill', targetId: idOf(mafia) });
    mafia.send(C2S.USE_ABILITY, { id: 'kill', targetId: idOf(citizens[0]) });
    await sleep(400);
    const n = mafia.since(i).filter((m) => m.t === S2C.ABILITY_DENIED).length;
    const died = citizens.some((c) => c.msgs.some((m) => m.t === S2C.YOU_DIED));
    return { ok: n === 3 && !died, detail: `${n}/3 거부` };
  });
  await check('능력', '시민이 마피아 능력(kill) · 없는 능력 id 사용', 'abilityDenied', async () => {
    const c = citizens[0];
    const i = c.mark();
    c.send(C2S.USE_ABILITY, { id: 'kill', targetId: idOf(mafia) }); c.send(C2S.USE_ABILITY, { id: 'nuke', targetId: idOf(mafia) });
    await sleep(300);
    const n = c.since(i).filter((m) => m.t === S2C.ABILITY_DENIED).length;
    return { ok: n === 2 && !mafia.msgs.some((m) => m.t === S2C.YOU_DIED), detail: `${n}/2 거부` };
  });
  await check('미션', '배정 안 된 미션·먼 스테이션 시작, 세션 없이 제출', 'missionResult ok:false', async () => {
    const c = citizens[0];
    const i = c.mark();
    c.send(C2S.MISSION_START, { missionId: 'not_mine' }); c.send(C2S.MISSION_SUBMIT, { answer: { held: true } });
    await sleep(400);
    const r = c.since(i).filter((m) => m.t === S2C.MISSION_RESULT);
    return { ok: r.length >= 1 && r.every((m) => !m.ok), detail: `거부 ${r.length}개` };
  });
  await check('사보타주', '시민이 전력·산소·문 사보타주 요청 · 위기 없이 수리 시작', 'sabotageDenied(role) · missionResult ok:false', async () => {
    const c = citizens[0];
    const i = c.mark();
    c.send(C2S.SABOTAGE, { kind: 'power' });
    await sleep(600); // 동작 간격(ACTION_GAP) 지나서
    c.send(C2S.SABOTAGE, { kind: 'doors', doorId: 'door:cargo:0' });
    c.send(C2S.MISSION_START, { missionId: 'sabotage:oxygen' });
    await sleep(400);
    const d = c.since(i).filter((m) => m.t === S2C.SABOTAGE_DENIED);
    const r = c.since(i).filter((m) => m.t === S2C.MISSION_RESULT);
    const snap = c.last(S2C.SNAPSHOT);
    return { ok: d.length >= 1 && d.every((m) => m.reason === 'role' || m.reason === 'rate') && r.length === 1 && !r[0].ok && !snap?.sabotage && !snap?.doorsClosed, detail: `거부 ${d.map((m) => m.reason).join(',')} · 수리 ${r[0]?.reason}` };
  });
  await check('회의', '시체 없이 신고 · 버튼에서 먼 곳의 긴급 회의', 'reportDenied · emergencyDenied(range)', async () => {
    const c = citizens[0];
    const i = c.mark();
    c.send(C2S.REPORT); c.send(C2S.EMERGENCY);
    const r = await c.waitFor((m) => m.t === S2C.REPORT_DENIED, 1500, i);
    const e = await c.waitFor((m) => m.t === S2C.EMERGENCY_DENIED, 1500, i);
    return { ok: !!r && !!e && c.last(S2C.PHASE_CHANGE).phase === PHASE.PLAYING, detail: `${r?.reason} · ${e?.reason}` };
  });

  // 회의 1: 시민 한 명을 다 같이 추방 → 유령 만들기
  const victim = citizens.filter((c) => c !== host).at(-1);
  const victimId = idOf(victim);
  host.send(C2S.DEBUG, { action: 'callEmergency' });
  for (const c of players) await c.waitFor((m) => m.t === S2C.PHASE_CHANGE && m.phase === PHASE.MEETING_VOTE, 4000);

  await check('투표', '두 번 투표(다른 대상으로 바꾸기)', '두 번째는 denied · 첫 표 유지', async () => {
    const c = citizens[0];
    c.send(C2S.VOTE, { target: victimId });
    await c.waitFor((m) => m.t === S2C.VOTE_STATUS && m.votedIds?.includes(idOf(c)), 2000);
    const i = c.mark();
    c.send(C2S.VOTE, { target: 'skip' });
    const d = await c.waitFor((m) => m.t === S2C.VOTE_STATUS && m.denied, 2000, i);
    return { ok: !!d, detail: d ? `거부(${d.denied})` : '거부 안 됨' };
  });
  await check('투표', '없는 사람에게 투표', 'denied', async () => {
    const c = citizens[1];
    const i = c.mark();
    c.send(C2S.VOTE, { target: 'nobody' });
    const d = await c.waitFor((m) => m.t === S2C.VOTE_STATUS && m.denied, 2000, i);
    return { ok: !!d, detail: d ? `거부(${d.denied})` : '거부 안 됨' };
  });
  for (const c of players) if (c !== citizens[0]) c.send(C2S.VOTE, { target: victimId });
  await victim.waitFor((m) => m.t === S2C.MEETING_RESULT, 4000);
  for (const c of players) await c.waitFor((m) => m.t === S2C.PHASE_CHANGE && m.phase === PHASE.PLAYING && m.prev === PHASE.MEETING_RESULT, 6000);

  await check('유령', '죽은 사람의 킬·신고·긴급 버튼', '전부 거부', async () => {
    const i = victim.mark();
    victim.send(C2S.USE_ABILITY, { id: 'kill', targetId: idOf(mafia) }); victim.send(C2S.REPORT); victim.send(C2S.EMERGENCY);
    await sleep(400);
    const got = victim.since(i).filter((m) => [S2C.ABILITY_DENIED, S2C.REPORT_DENIED, S2C.EMERGENCY_DENIED].includes(m.t)).length;
    return { ok: got === 3 && players.every((c) => c.last(S2C.PHASE_CHANGE).phase === PHASE.PLAYING), detail: `${got}/3 거부` };
  });

  await sleep(1200); // 긴급 버튼 공용 쿨타임(10초 / 배속 10)
  host.send(C2S.DEBUG, { action: 'callEmergency' });
  for (const c of players) await c.waitFor((m) => m.t === S2C.PHASE_CHANGE && m.phase === PHASE.MEETING_VOTE, 4000, c.msgs.length - 5);
  await check('유령', '죽은 사람의 회의 투표', 'denied · 투표자 목록에 없음', async () => {
    const i = victim.mark(); const j = host.mark();
    victim.send(C2S.VOTE, { target: 'skip' });
    const d = await victim.waitFor((m) => m.t === S2C.VOTE_STATUS && m.denied, 2000, i);
    await sleep(200);
    const leaked = host.since(j).some((m) => m.t === S2C.VOTE_STATUS && m.votedIds?.includes(victimId));
    return { ok: !!d && !leaked, detail: d ? `거부(${d.denied})` : '거부 안 됨' };
  });
  await check('유령', '죽은 사람의 회의 채팅', '유령에게만 전달(산 사람은 못 받음)', async () => {
    const i = host.mark(); const j = victim.mark();
    victim.send(C2S.CHAT, { text: '나 마피아 봤어' });
    const self = await victim.waitFor((m) => m.t === S2C.CHAT_MSG, 1500, j);
    await sleep(300);
    const leaked = host.since(i).some((m) => m.t === S2C.CHAT_MSG && m.messages?.some((x) => x.text === '나 마피아 봤어'));
    return { ok: !!self && !leaked, detail: leaked ? '산 사람에게 새어 나감' : '유령 채널만' };
  });
  await check('권한', '방장이 아닌 사람의 게임 중 대기실 복귀(backToLobby)', 'NOT_HOST · 게임 계속', async () => {
    const c = players.find((x) => x !== host && x !== victim);
    const i = c.mark();
    c.send(C2S.BACK_TO_LOBBY);
    const m = await c.waitFor(isErr(), 1500, i);
    return { ok: m?.code === ERR.NOT_HOST && !host.msgs.some((x) => x.t === S2C.PHASE_CHANGE && x.phase === PHASE.LOBBY), detail: m?.code ?? '응답 없음' };
  });

  // 같은 IP의 입장을 1분 동안 막으므로 맨 마지막에
  await check('입장', '방 코드 무작위 대입(틀린 코드 25번)', '20번 이후 일정 시간 차단', async () => {
    const c = new Conn('guess'); await c.ready();
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let blocked = false;
    for (let k = 0; k < 25; k++) {
      const guess = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
      if (guess === code) continue;
      const i = c.mark();
      c.send(C2S.JOIN_ROOM, { name: '추측', code: guess });
      const m = await c.waitFor(isErr(), 1000, i);
      if (m?.code === ERR.RATE_LIMITED || /잠시/.test(m?.msg ?? '')) blocked = true;
      await sleep(60); // 일반 레이트리밋(초당 20)과 구분하려고 천천히
    }
    c.ws.close();
    return { ok: blocked, detail: blocked ? '차단됨' : '차단 안 됨' };
  });

  /* ───── 계정(아이디·비밀번호) ───── */
  const post = (p, body, headers = {}) => fetch(`${BASE}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  await post('/api/auth/register', { username: '피해자', password: 'real-pass-1' });
  await check('계정', '한 아이디에 비밀번호 마구 넣기(7번)', '5번 틀리면 잠금(429) · 맞는 비밀번호도 잠시 거부', async () => {
    const codes = [];
    for (let k = 0; k < 6; k++) codes.push((await post('/api/auth/password', { username: '피해자', password: `guess-${k}` })).status);
    const right = (await post('/api/auth/password', { username: '피해자', password: 'real-pass-1' })).status;
    return { ok: codes.slice(0, 5).every((c) => c === 401) && codes[5] === 429 && right === 429, detail: `${codes.join(',')} → 맞는 비번 ${right}` };
  });
  await check('계정', '가입 폭주(같은 IP 12번)', '시간당 10번 넘으면 429', async () => {
    const codes = [];
    for (let k = 0; k < 12; k++) codes.push((await post('/api/auth/register', { username: `봇${k}`, password: 'spam-pass-1' })).status);
    return { ok: codes.filter((c) => c === 429).length >= 2, detail: codes.join(',') };
  });
  await check('계정', '이상한 본문(배열·숫자·긴 아이디·5KB) · 관리자 경로', '400/413 · 관리자 경로 없음(404)', async () => {
    const r1 = (await post('/api/auth/password', { username: ['a'], password: 1 })).status;
    const r2 = (await post('/api/auth/password', { username: 'x'.repeat(200), password: 'aaaaaa' })).status;
    const r3 = (await fetch(`${BASE}/api/auth/password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'a', password: 'x'.repeat(5000) }) })).status;
    const r4 = (await post('/api/admin/reset-password', { username: '피해자' }, { 'x-admin-token': '' })).status;
    return { ok: r1 === 400 && r2 === 400 && r3 === 413 && r4 === 404, detail: `${r1},${r2},${r3},${r4}` };
  });

  for (const c of [...players, a]) c.ws.close();
  await sleep(300);
  const crashed = /uncaught|unhandled|TypeError|ReferenceError/i.test(serverOut);
  results.push({ group: '서버', attack: '위 전체를 보내는 동안 서버 로그', expected: '처리되지 않은 예외 없음', ok: !crashed, detail: crashed ? '예외 로그 있음' : '깨끗함' });
  console.log(`${crashed ? 'FAIL' : 'PASS'}  [서버] 처리되지 않은 예외 없음`);
}

function writeReport() {
  const pass = results.filter((r) => r.ok).length;
  const rows = results.map((r) => `| ${r.group} | ${r.attack.replace(/\|/g, '\\|')} | ${r.expected} | ${r.ok ? '통과' : '**실패**'} | ${r.detail.replace(/\|/g, '\\|')} |`);
  const md = `# 보안 점검 (cheat-test)

\`npm run cheat-test\`가 실제 서버를 띄우고 조작된 클라이언트처럼 메시지를 보내 만든 표다. 다시 돌리면 이 파일이 새로 쓰인다.
각 항목은 기대한 거부/무시가 일어났는지, 게임 상태가 바뀌지 않았는지, 그 뒤에도 서버가 \`/healthz\`에 응답하는지를 함께 본다.

- 마지막 실행: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · 결과 **${pass}/${results.length} 통과**
- 서버: 개발 모드 + 시간 배속 ×${SCALE} (회의를 여는 데만 개발용 debug 메시지 사용 — 운영 모드에서 debug가 거부되는 것은 \`test/http.test.js\`)
- 별도로 단위 테스트가 보는 것: Origin 검사·4KB·운영 모드 debug 거부(\`test/http.test.js\`), 같은 토큰 두 번째 연결 인계·강퇴·잠금·방 코드 문자·MAX_ROOMS(\`test/reconnect.test.js\`), 직업 정보 누수(\`test/roleContract.test.js\`)

| 분류 | 공격 | 기대 | 결과 | 비고 |
|---|---|---|---|---|
${rows.join('\n')}

## 막는 곳 요약
- **모양**: \`server/net.js parseMessage\` — 스키마에 있는 타입·필드만, 문자열 256자, 토큰 64자, input은 정수 seq·|dx|,|dy| ≤ 1.5, ws \`maxPayload\` 4KB.
- **빈도**: 일반 메시지 초당 20개(초과 누적 10번이면 종료), 이동 입력은 토큰 버킷(초당 40, 순간 60, 초과분은 조용히 버림), 채팅 1초 1개, 방 코드 틀림 IP당 분당 20번.
- **값·권한·페이즈**: \`server/lobby.js\`·\`server/systems/*\` — 방장 전용 동작, 페이즈별 허용, 생존 여부, 대상 존재·사거리·벽, 쿨타임, 투표 1회.
- **이동 속도**: 입력 1개 = 1/30초 분량, 벡터는 길이 1로 정규화, 서버 대기열 45개(1.5초) — 많이 보내도 빨라지지 않는다.
- **계정**: 비밀번호는 scrypt 해시로만 저장, 같은 아이디 5번 틀리면 10분 잠금(없는 아이디도 같은 시간·같은 답), 가입 IP당 시간당 10번, 로그인 IP당 분당 30번, 본문 4KB, 관리자 초기화는 \`ADMIN_TOKEN\`(16자 이상)이 있을 때만.
- **정보**: 직업은 \`getVisibleRoleInfo\` 경유, 스냅샷은 받는 사람 시야 기준, 유령 채팅은 유령에게만.
- **채팅 표시**: 서버는 제어·서식 문자(\`\\p{C}\`)만 지우고 글자는 그대로 보낸다. 클라는 사용자 텍스트를 항상 \`textContent\`로 넣어 HTML로 해석되지 않는다. CSP \`script-src 'self'\`가 한 겹 더 막는다.
`;
  writeFileSync(path.join(root, 'docs/SECURITY_CHECK.md'), md);
}

try {
  await main();
} catch (e) {
  console.error('cheat-test 중단:', e);
  results.push({ group: '도구', attack: '실행', expected: '끝까지', ok: false, detail: e.message });
}
server.kill();
const fails = results.filter((r) => !r.ok).length;
console.log(`\n결과: ${results.length - fails}/${results.length} 통과`);
if (!process.argv.includes('--no-write')) writeReport();
process.exit(fails ? 1 : 0);
