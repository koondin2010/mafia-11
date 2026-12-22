// 개발용 봇: 방에 들어가 준비하고, 게임이 시작되면 돌아다닌다.
//   node tools/botClient.js --room ABCD --count 6 [--url ws://localhost:3000/ws] [--aggressive] [--missions]
//   node tools/botClient.js --create --count 7 --aggressive   ← 봇 1이 방을 만들고 모두 준비되면 시작 (브라우저 없이 끝까지)
//   node tools/botClient.js --create --count 7 --missions     ← 시민 봇이 미션을 전부 풀어 시민 미션 승리까지
// --aggressive: 마피아 봇은 보이는 시민을 쫓아가 킬(Q)을 시도, 시민 봇은 그냥 배회.
// --roles:      방장 봇이 총잡이·역병의사·사이코패스를 1명씩 넣는다(마피아 자리 2개 이상이면 둘 다 특수 마피아).
//               역병의사 봇은 보이는 시체 근처에서 감염을 쓴다.
// --meetings:   보이는 시체를 신고하고, 회의에서는 무작위로 투표(가끔 건너뛰기)·가끔 채팅.
// --missions:   시민 봇은 타일 BFS로 내 현재 단계 스테이션까지 걸어가 미션을 시작 → 받은 퍼즐을 풀어 제출(서버 최소 시간 지킴).
//               마피아 봇은 가짜 미션 몇 개를 같은 방식으로 "하는 척"한다(서버는 목록만 체크).
// --flaky:     봇이 무작위로 연결을 끊었다가(0.3~4초) 같은 세션 토큰으로 resume → 받은 fullState로 상태를 복구한다.
// --stay:      게임이 끝나도 나가지 않고 대기실에서 다시 준비한다(브라우저로 여러 판 확인할 때).
// --random-roles: 방장 봇이 특수 직업 인원을 무작위로 정한다(직업 계약 + 실제 게임 진행 검사용).
// 사보타주(--aggressive + --missions): 마피아팀 봇이 가끔 전력·산소 위기나 문 닫기를 쓰고, 산 시민 봇은 위기가 뜨면 수리 지점으로 가서 고친다.
//               스파이 봇은 가짜 미션을 전부 끝내 골드건이 풀릴 때까지 킬을 쓰지 않는다(스냅샷 self.unlocked 배열).
// 봇은 서버가 보내 주는 정보(스냅샷 시야, 자기 직업 메타, 자기 미션 목록·퍼즐)만 쓴다 — 실제 클라와 같은 조건.
import WebSocket from 'ws';
import { solveNewPuzzle } from './minigameSolve.js';
import { C2S, S2C, PHASE, WORLD, DEFAULT_MAP_ID, BOMB, abilityRangeTiles, sabotageFixId } from '../shared/constants.js';
import { makeGrid } from '../shared/physics.js';
import { needleAt } from '../shared/needle.js';

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const create = flag('create');
const aggressive = flag('aggressive');
const missionsMode = flag('missions');
const meetingsMode = flag('meetings');
const flaky = flag('flaky');
const randomRoles = flag('random-roles');
const stay = flag('stay');
const mapOpt = opt('map', null); // 방장 봇이 고를 맵 (ship | greenhouse | desert | canyon | temple)
const accountToken = opt('account'); // 선택: 방장 봇이 이 계정 토큰으로 입장 → 판이 끝나면 전적 기록(배포 서버 기록 점검용)
const FAKE_LIMIT = 2; // 마피아 봇이 하는 척할 가짜 미션 수
let room = (opt('room', '') ?? '').toUpperCase();
const count = Math.min(14, Number(opt('count', 5)));
const url = opt('url', `ws://localhost:${process.env.PORT ?? 3000}/ws`);
if (!create && !/^[A-Z]{4}$/.test(room)) {
  console.error('사용법: node tools/botClient.js (--room ABCD | --create) --count 6 [--aggressive] [--url ws://host/ws]');
  process.exit(1);
}

const TS = WORLD.TILE;
const results = { over: false };

/* ───── 맵 + 타일 BFS (미션 모드) ───── */
let mapData = null;
let currentMapId = DEFAULT_MAP_ID; // 방 설정(settings.map)을 받으면 바뀐다
async function loadMapData() {
  if (mapData) return mapData;
  const http = url.replace(/^ws/, 'http').replace(/\/ws$/, '');
  const res = await fetch(`${http}/api/map/${currentMapId}`);
  const m = await res.json();
  mapData = {
    ...m, grid: makeGrid(m), stationById: new Map(m.stations.map((s) => [s.stationId, s])),
    fixByKind: new Map(m.objects.filter((o) => o.type === 'fix').map((o) => [o.kind, o])),
  };
  // 걸어서 이어진 덩어리 번호(협곡 메사처럼 케이블로만 가는 곳을 알아보려고)
  const comp = new Int32Array(m.width * m.height).fill(-1);
  for (let i = 0, n = 0; i < comp.length; i++) {
    if (comp[i] >= 0 || mapData.grid.solid[i] || mapData.grid.propSoft?.[i]) continue;
    const q = [i]; comp[i] = n;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = c % m.width, cy = (c / m.width) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, k = ny * m.width + nx;
        if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height || comp[k] >= 0 || mapData.grid.solid[k] || mapData.grid.propSoft?.[k]) continue;
        comp[k] = n; q.push(k);
      }
    }
    n += 1;
  }
  mapData.compAt = (x, y) => comp[Math.floor(y) * m.width + Math.floor(x)];
  return mapData;
}

/** 타일 4방향 BFS → 타일 중심 경로(px). ghost면 맵 안 어디든 통과 */
function findPath(map, fx, fy, tx, ty, ghost) {
  const W = map.width, H = map.height;
  const s = Math.floor(fy / TS) * W + Math.floor(fx / TS);
  const t = Math.floor(ty) * W + Math.floor(tx);
  const prev = new Int32Array(W * H).fill(-1);
  prev[s] = s;
  const q = [s];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === t) break;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (prev[n] !== -1 || (!ghost && (map.grid.solid[n] || map.grid.shape?.[n] || map.grid.propSoft?.[n]) && n !== t)) continue; // 대각선·곡선 벽 칸은 돌아간다
      prev[n] = c; q.push(n);
    }
  }
  if (prev[t] === -1) return null;
  const path = [];
  for (let c = t; c !== s; c = prev[c]) path.push({ x: (c % W + 0.5) * TS, y: (((c / W) | 0) + 0.5) * TS });
  return path.reverse();
}

/** 공개 퍼즐로 답 만들기 (실제 사람이 화면을 보고 푸는 것과 같은 정보) */
function solvePuzzle(type, pz) {
  if (type === 'hold') return { answer: { held: true }, waitMs: pz.durationMs + 150 };
  if (type === 'wires') {
    const boards = (pz.boards ?? [pz.right]).map((right) => Array.from({ length: pz.count }, (_, i) => [i, right.indexOf(i)]));
    return { answer: boards.length > 1 ? { boards } : { pairs: boards[0] }, waitMs: (1700 + pz.count * 120) * boards.length };
  }
  if (type === 'switches') return { answer: { on: pz.target.slice() }, waitMs: 900 + pz.count * 220 };
  if (type === 'levers') return { answer: { values: pz.targets.slice() }, waitMs: 600 + pz.count * 650 };
  if (type === 'oxygen') return { answer: { removed: pz.clogged.slice(), pressure: (pz.band[0] + pz.band[1]) / 2 }, waitMs: 1600 + pz.clogged.length * 400 };
  if (type === 'calibrate') {
    // 구간마다 바늘이 구간 한가운데를 지나는 첫 시각(앞 탭 + 400ms 이후)을 찾는다
    const taps = [];
    let t = 500;
    for (const z of pz.zones) {
      while (Math.abs(needleAt(t, pz.periodMs, pz.phase) - z.c) > 0.4) t += 1;
      taps.push(t); t += 400;
    }
    return { answer: { taps }, waitMs: taps[taps.length - 1] + 150 };
  }
  return solveNewPuzzle(type, pz); // 외계 온실·사막 기지 미니게임 (tools/minigameSolve.js)
}

function randomRoleSettings() {
  const r = (n) => Math.floor(Math.random() * (n + 1));
  return {
    roleDetail: r(1) === 1, mafiaCount: 1 + r(1), roleGunner: r(1), rolePlague: r(1), roleSpy: r(1), roleDisciplinarian: r(1), roleBomber: r(1),
    roleGoose: r(1), roleMechanic: r(1), roleVigilante: r(1), roleUndertaker: r(1), rolePolitician: r(1), roleMedium: r(1), rolePsycho: r(1), rolePsychoSocio: r(1) === 1,
    roleWhistle: r(1), roleAop: r(1), loversPairs: r(1),
  };
}

function startBot(i, { host = false, onRoom } = {}) {
  let ws = null, token = null, flakyTimer = null;
  const send = (t, p = {}) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t, ...p }));
  const name = `봇${i + 1}`;
  let phase = PHASE.LOBBY, seq = 0, dir = { dx: 0, dy: 0 }, nextTurn = 0, last = null, stuck = 0;
  let role = null, teammates = new Set(), settings = null, self = null, others = [], alive = true;
  let detourUntil = 0, lastTry = 0, started = false, readyAt = 0, lastPass = 0;
  // 미션 모드 상태
  const sent = []; // 보냈지만 아직 ack 안 된 입력
  const stepPx = () => WORLD.BASE_SPEED_TILES * TS * (settings?.moveSpeed ?? 1) * (self?.speedMul ?? 1) / WORLD.INPUT_HZ;
  const sendInput = (dx, dy) => { seq += 1; const q = { seq, dx: +dx.toFixed(3), dy: +dy.toFixed(3) }; sent.push(q); send(C2S.INPUT, q); };
  let missions = [], lastAnswer = null, path = null, pathFor = null, inSession = false, startAt = 0, fakeDone = 0, repathAt = 0;
  const isMafiaBot = () => role?.team === 'mafia';
  let bellyGoal = null, lastEmergency = 0; // 배 속이 찬 봇 → 긴급 버튼
  let crisis = null, sabotageAt = 0; // 진행 중인 위기 { kind } (스냅샷 공용 정보)
  const needsAllFakes = () => role?.abilities?.some((a) => a.locked); // 해금형(스파이): 가짜 미션을 다 해야 킬이 생긴다
  // 사막 에어록: 목표가 해치 반대편이면 에어록 작업 지점을 먼저 간다(나가기 = 산소통 끼우기, 들어오기 = 해치 열기).
  // 바깥에서 산소통이 30초 아래로 떨어지거나 바깥에 할 일이 없으면 들어온다.
  const viaAirlock = (goal) => {
    const locks = mapData?.airlocks ?? [];
    if (!locks.length || !alive || !self) return goal;
    const outAt = (st) => mapData.outdoor?.[Math.floor(st.y) * mapData.width + Math.floor(st.x)] === '1';
    // 해치가 여럿이면(상부·하부) 나갈 땐 목표에 가까운 해치, 들어올 땐 지금 나에게 가까운 해치
    const near = (pt, key) => locks.reduce((b, a) => (Math.hypot(a[key].x - pt.x, a[key].y - pt.y) < Math.hypot(b[key].x - pt.x, b[key].y - pt.y) ? a : b));
    const go = (a, side, st) => ({ m: { missionId: `airlock:${a.id}:${side}`, stationId: `airlock:${a.id}:${side}` }, st });
    const me = { x: self.x / TS, y: self.y / TS };
    if (self.outdoor) { const a = near(me, 'outside'); return !goal || !outAt(goal.st) || (self.air ?? 0) < 30_000 ? go(a, 'in', a.outside) : goal; }
    if (!goal || !outAt(goal.st)) return goal;
    const a = near(goal.st, 'outside');
    return go(a, 'out', a.inside);
  };
  // 협곡 케이블카: 목표가 걸어서 못 가는 덩어리(메사 ↔ 절벽)면 같은 덩어리의 승강 지점부터 간다
  const viaCable = (goal) => {
    const cables = mapData?.cables ?? [];
    if (!goal || !cables.length || !alive || !self || self.transit) return goal;
    const me = { x: self.x / TS, y: self.y / TS };
    const mine = mapData.compAt(me.x, me.y), theirs = mapData.compAt(goal.st.x, goal.st.y);
    if (mine === theirs || mine < 0 || theirs < 0) return goal;
    let best = null, bd = Infinity;
    for (const c of cables) for (const [s0, s1, side] of [[c.a, c.b, 'a'], [c.b, c.a, 'b']]) {
      if (mapData.compAt(s0.x, s0.y) !== mine) continue;
      const d = Math.hypot(s0.x - me.x, s0.y - me.y) + Math.hypot(s1.x - goal.st.x, s1.y - goal.st.y);
      if (d < bd) { bd = d; best = { m: { missionId: `cable:${c.id}:${side}`, stationId: `cable:${c.id}:${side}` }, st: s0 }; }
    }
    return best ?? goal;
  };
  const nextMission = () => viaCable(viaAirlock(nextMissionRaw()));
  const nextMissionRaw = () => {
    if (!missionsMode || !mapData || !self) return null;
    // 위기 중엔 산 시민팀 봇이 수리 지점으로 (마피아는 모른 척 하던 일을 계속)
    if (crisis && alive && !isMafiaBot()) {
      const f = mapData.fixByKind.get(crisis.kind);
      if (f) return { m: { missionId: sabotageFixId(crisis.kind), stationId: f.id }, st: f };
    }
    if (isMafiaBot() && fakeDone >= FAKE_LIMIT && !needsAllFakes()) return null;
    let best = null, bd = Infinity;
    for (const m of missions) {
      if (m.done || !m.stationId) continue;
      const st = mapData.stationById.get(m.stationId);
      const d = Math.hypot(st.x * TS - self.x, st.y * TS - self.y);
      if (d < bd) { bd = d; best = { m, st }; }
    }
    return best;
  };
  // 회의 모드 상태
  let meetingPlayers = [], lastReport = 0, voteTimer = null;
  const BOT_LINES = ['누구 봤어?', '나는 미션 하고 있었어', '잘 모르겠어', '건너뛰자', '수상한 사람 있어?'];
  const planVote = (voteMs) => {
    clearTimeout(voteTimer);
    const wait = 300 + Math.random() * Math.max(300, Math.min(voteMs * 0.6, 3500));
    voteTimer = setTimeout(() => {
      if (!alive || phase !== PHASE.MEETING_VOTE) return;
      const pool = meetingPlayers.filter((p) => p.alive && !(isMafiaBot() && teammates.has(p.id)));
      const target = Math.random() < 0.3 || !pool.length ? 'skip' : pool[Math.floor(Math.random() * pool.length)].id;
      send(C2S.VOTE, { target });
    }, wait);
  };
  // 첫 번째 nearbyPlayer 능력(킬). 잠긴 능력은 해금(self.unlocked) 뒤에만
  const killAbility = () => role?.abilities?.find((a) => a.target === 'nearbyPlayer' && (!a.locked || self?.unlocked?.includes(a.id)));
  const pick = () => {
    const a = Math.random() * Math.PI * 2;
    dir = Math.random() < 0.15 ? { dx: 0, dy: 0 } : { dx: Math.cos(a), dy: Math.sin(a) };
    nextTurn = Date.now() + 1000 + Math.random() * 2500;
  };

  const scheduleFlake = () => {
    if (!flaky) return;
    clearTimeout(flakyTimer);
    flakyTimer = setTimeout(() => {
      if (results.over || !token) return scheduleFlake();
      ws.terminate(); // 갑자기 끊김(정상 종료 아님)
      setTimeout(connect, 300 + Math.random() * 3700);
    }, 4000 + Math.random() * 14000);
  };
  const applyResume = (m) => {
    results.reconnects = (results.reconnects ?? 0) + 1;
    phase = m.phase.phase;
    settings = m.settings ?? settings;
    if (m.role) { role = m.role.role; teammates = new Set(m.role.teammates.map((t) => t.id)); }
    if (m.missions) missions = m.missions;
    if (typeof m.alive === 'boolean') alive = m.alive;
    if (m.snapshot) { self = m.snapshot.self; others = m.snapshot.others; }
    seq = 0; sent.length = 0; path = null; inSession = false; stuck = 0;
    if (m.meeting) {
      meetingPlayers = m.meeting.start.players;
      if (phase === PHASE.MEETING_VOTE && !m.meeting.myVote) planVote(m.phase.endsAt ? m.phase.endsAt - m.serverNow : 3000);
    }
    if (m.gameOver) handle({ ...m.gameOver, t: S2C.GAME_OVER });
  };
  const connect = () => {
    ws = new WebSocket(url);
    ws.on('message', (raw) => handle(JSON.parse(raw)));
    ws.on('close', () => { if (!results.over && !flaky) console.log(`${name} 연결 종료`); });
    ws.on('error', () => {});
  };
  const handle = (m) => {
    switch (m.t) {
      case S2C.WELCOME:
        if (token) send(C2S.RESUME, { token });
        else if (host) send(C2S.CREATE_ROOM, { name, ...(accountToken ? { account: accountToken } : {}) });
        else send(C2S.JOIN_ROOM, { name, code: room });
        break;
      case S2C.SESSION: token = m.token; scheduleFlake(); break;
      case S2C.RESUMED: applyResume(m); scheduleFlake(); break;
      case S2C.RESUME_FAILED:
        console.log(`${name}: 재접속 실패 ${m.reason}`);
        if (!results.over) { results.over = true; console.log('FLAKY_RESUME_FAILED'); setTimeout(() => process.exit(2), 100); }
        break;
      case S2C.ROOM_STATE: {
        settings = m.settings;
        if (settings?.map && settings.map !== 'random' && settings.map !== currentMapId) { currentMapId = settings.map; mapData = null; }
        if (host && m.code && !room) {
          room = m.code; onRoom?.(room);
          if (mapOpt) send(C2S.SET_SETTINGS, { settings: { map: mapOpt } });
          if (randomRoles) {
            const rs = randomRoleSettings();
            console.log(`직업 구성: ${JSON.stringify(rs)}`);
            send(C2S.SET_SETTINGS, { settings: rs });
          } else if (flag('roles')) send(C2S.SET_SETTINGS, { settings: { roleDetail: true, mafiaCount: 2, roleGunner: 0, rolePlague: 1, roleBomber: 1, rolePsycho: 1 } });
        }
        const me = m.players.find((p) => p.id === m.you);
        // 준비: 방 상태가 몰려 와도 1초에 한 번만 (레이트리밋)
        if (m.phase === PHASE.LOBBY && !host && !me?.ready && Date.now() - readyAt > 1000) { readyAt = Date.now(); send(C2S.SET_READY, { ready: true }); }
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
      case S2C.PHASE_CHANGE:
        phase = m.phase;
        if (missionsMode) loadMapData().catch((e) => console.log('맵 실패', e.message));
        if (phase === PHASE.PLAYING && m.prev === PHASE.MEETING_RESULT) { path = null; inSession = false; } // 허브로 돌아옴
        if (meetingsMode && phase === PHASE.MEETING_VOTE) planVote(m.endsAt ? m.endsAt - m.serverNow : 3000);
        break;
      case S2C.MEETING_START:
        meetingPlayers = m.players;
        inSession = false;
        if (meetingsMode && alive && Math.random() < 0.7) setTimeout(() => phase === PHASE.MEETING_DISCUSS && send(C2S.SKIP_DISCUSS, { on: true }), 500 + Math.random() * 2500); // 토론 건너뛰기
        if (meetingsMode && alive && Math.random() < 0.4) setTimeout(() => send(C2S.CHAT, { text: BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)] }), 300 + Math.random() * 1500);
        break;
      case S2C.MEETING_RESULT:
        if (meetingsMode && i === 0) console.log(`회의 결과: ${m.ejectedId ? `추방 ${meetingPlayers.find((p) => p.id === m.ejectedId)?.name}` : `추방 없음(${m.reason})`}`);
        break;
      case S2C.YOU_DIED: alive = false; inSession = false; path = null; console.log(`${name} 사망`); break;
      case S2C.MISSION_ASSIGNED:
      case S2C.MISSION_LIST_UPDATE:
        missions = m.list; path = null;
        break;
      case S2C.MISSION_PUZZLE: {
        inSession = true;
        const sol = solvePuzzle(m.type, m.puzzle);
        if (!sol) { send(C2S.MISSION_CANCEL); inSession = false; break; }
        lastAnswer = sol.answer;
        setTimeout(() => send(C2S.MISSION_SUBMIT, { answer: sol.answer }), sol.waitMs);
        break;
      }
      case S2C.MISSION_RESULT:
        if (process.env.BOT_DEBUG && !m.ok) console.log(`${name}: 미션 거부 ${m.stage ?? ''} ${m.reason} ${m.missionId ?? ''}`);
        if (m.stage === 'start') { inSession = false; path = null; break; }
        if (m.ok) {
          inSession = false;
          if (isMafiaBot() && m.missionDone) fakeDone += 1;
          if (m.missionDone && missionsMode) console.log(`${name}: 미션 완료 ${m.missionId}`);
        } else if (m.closed) inSession = false;
        else if (m.reason === 'tooFast') setTimeout(() => inSession && send(C2S.MISSION_SUBMIT, { answer: lastAnswer }), 300);
        break;
      case S2C.ABILITY_DENIED: break;
      case S2C.GAME_OVER:
        if (stay) { alive = true; path = null; inSession = false; fakeDone = 0; crisis = null; break; }
        if (!results.over) {
          results.over = true;
          console.log(`게임 종료: ${m.winner} 승 (${m.reasonText})`);
          if (flaky) console.log(`재접속 ${results.reconnects ?? 0}회`);
          for (const p of m.players) console.log(`  ${p.name} · ${p.role?.name} · ${p.alive ? '생존' : '사망'}`);
          setTimeout(() => process.exit(0), 300);
        }
        break;
      case S2C.ERROR: console.log(`${name}: ${m.msg}`); break;
      case S2C.SABOTAGE_DENIED: if (m.kind !== 'doors' && m.kind !== 'boulder') console.log(`${name}: 사보타주 거부 ${m.reason}`); break;
      case S2C.SNAPSHOT:
        // 벽에 막혀 제자리면 방향을 바꾼다
        if (last && Math.hypot(m.self.x - last.x, m.self.y - last.y) < 0.5 && (dir.dx || dir.dy)) stuck += 1; else stuck = 0;
        last = m.self; self = m.self; others = m.others; (startBot.ack ??= {})[i] = m.ack;
        if ((m.sabotage?.kind ?? null) !== (crisis?.kind ?? null)) {
          path = null; inSession = false;
          if (i === 0 && missionsMode) console.log(m.sabotage ? `위기: ${m.sabotage.kind}` : '위기 해결');
        }
        crisis = m.sabotage ?? null;
        // 사보타주: 쓸 수 있는 봇(스냅샷에 sabotageReadyMs가 오는 사람)이 가끔 위기나 문 닫기
        if (aggressive && missionsMode && alive && phase === PHASE.PLAYING && m.sabotageReadyMs !== undefined && Date.now() - sabotageAt > 4000) {
          sabotageAt = Date.now();
          if (!crisis && m.sabotageReadyMs === 0 && Math.random() < 0.4) {
            const kinds = mapData?.crises ?? ['power', 'oxygen'];
            const kind = kinds[Math.floor(Math.random() * kinds.length)];
            console.log(`${name}: 사보타주 ${kind}`);
            send(C2S.SABOTAGE, { kind });
          }
          else {
            const ready = Object.entries(m.doorReadyMs ?? {}).filter(([, ms]) => ms === 0).map(([id]) => id);
            if (ready.length && Math.random() < 0.15) send(C2S.SABOTAGE, { kind: 'doors', doorId: ready[Math.floor(Math.random() * ready.length)] });
            // 사원: 돌 굴리기(돌 길마다) — 쉬고 있으면 가끔
            const tracks = mapData?.boulders ?? [];
            if (tracks.length && m.boulderReadyMs === 0 && Math.random() < 0.3) {
              const t = tracks[Math.floor(Math.random() * tracks.length)];
              console.log(`${name}: 돌 굴리기 ${t.id}`);
              send(C2S.SABOTAGE, { kind: 'boulder', trackId: t.id });
            }
          }
        }
        // 시체 감염 능력(target 'nearbyBody')이 있으면 가까운 감염 안 된 시체에 쓴다
        if (alive && phase === PHASE.PLAYING) {
          const ib = role?.abilities?.find((a) => a.target === 'nearbyBody');
          const b = ib && (m.bodies ?? []).find((x) => !x.infected && Math.hypot(x.x - m.self.x, x.y - m.self.y) < abilityRangeTiles(ib, settings) * TS);
          if (b && !(m.self.cooldowns?.[ib.id] > 0) && Date.now() - lastTry > 400) { lastTry = Date.now(); send(C2S.USE_ABILITY, { id: ib.id, targetId: b.id }); }
        }
        // 보이는 시체 신고 (서버가 시야 안만 보낸 정당한 정보)
        if (meetingsMode && alive && phase === PHASE.PLAYING && Date.now() - lastReport > 1000) {
          if ((m.bodies ?? []).some((b) => Math.hypot(b.x - m.self.x, b.y - m.self.y) < TS * 2.2)) { lastReport = Date.now(); send(C2S.REPORT); }
        }
        // 배 속이 찬 봇(아옵)은 긴급 회의를 열어 소화시킨다 — 배 속도 산 사람으로 세므로, 혼자 남았을 때 판이 멈추지 않게
        bellyGoal = meetingsMode && alive && phase === PHASE.PLAYING && (m.self.belly ?? 0) > 0 && !(m.emergencyRemainingMs > 0) && mapData
          ? mapData.objects.find((o) => o.type === 'emergency') : null;
        if (bellyGoal && Math.hypot(bellyGoal.x * TS - m.self.x, bellyGoal.y * TS - m.self.y) < TS * 3.2 && Date.now() - lastEmergency > 1000) {
          lastEmergency = Date.now(); send(C2S.EMERGENCY);
        }
        if (stuck > 4 && !(missionsMode && path)) { pick(); stuck = 0; detourUntil = Date.now() + 1200; }
        break;
      default:
    }
  };
  connect();

  setInterval(() => {
    if (phase !== PHASE.PLAYING) return;
    // 폭탄을 받았으면(넘길 수 있게 되자마자) 가장 가까운 사람에게 넘긴다 — 진영 무관
    if (alive && self?.bomb && !(self.bomb.passMs > 0) && Date.now() - lastPass > 500) {
      let near = null, nd = BOMB.PASS_RANGE_TILES * TS;
      for (const o of others) { const d = Math.hypot(o.x - self.x, o.y - self.y); if (!o.ghost && d <= nd) { nd = d; near = o; } }
      if (near) { lastPass = Date.now(); send(C2S.BOMB_PASS, { targetId: near.id }); }
    }
    const ka = aggressive && alive ? killAbility() : null;
    let chasing = false;
    if (ka && self && Date.now() > detourUntil) {
      // 보이는 비동료 중 가장 가까운 대상을 쫓는다 (서버가 시야 안만 보내므로 정당한 정보)
      let best = null, bd = Infinity;
      for (const o of others) {
        if (o.ghost || teammates.has(o.id)) continue;
        const d = Math.hypot(o.x - self.x, o.y - self.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        chasing = true;
        dir = { dx: (best.x - self.x) / bd, dy: (best.y - self.y) / bd };
        nextTurn = Date.now() + 600;
        const range = abilityRangeTiles(ka, settings) * TS;
        if (bd <= range && Date.now() - lastTry > 400) {
          lastTry = Date.now();
          send(C2S.USE_ABILITY, { id: ka.id, targetId: best.id });
        }
      }
    }
    if (inSession || self?.transit) return; // 미션 중·통과 중엔 이동 정지(서버도 멈춘다)
    // 서버가 아직 처리 못 한 입력이 쌓이면(0.2초 이상) 더 보내지 않는다 — 늦은 위치를 보고 방향을 틀다 목표 둘레를 맴도는 것을 막음
    if (seq - (startBot.ack?.[i] ?? seq) > 6) return;
    // 입력을 보내는데 2.5초 넘게 거의 제자리면(서버에 모르는 세션이 남았을 때 등) 세션을 닫고 경로를 다시 찾는다
    if (self) {
      if (!startBot.anchor?.[i] || Math.hypot(self.x - startBot.anchor[i].x, self.y - startBot.anchor[i].y) > TS * 0.6) (startBot.anchor ??= {})[i] = { x: self.x, y: self.y, at: Date.now(), seq };
      else if (Date.now() - startBot.anchor[i].at > 2500 && seq - startBot.anchor[i].seq > 50) { Object.assign(startBot.anchor[i], { at: Date.now(), seq }); send(C2S.MISSION_CANCEL); path = null; if (process.env.BOT_DEBUG) console.log(`${name}: 제자리 → 세션 닫기`); }
    }
    // 아직 서버가 처리 안 한 입력만큼 앞선 내 위치(클라 예측과 같은 생각) — 늦은 위치로 방향을 잡으면 지점을 지나쳐 맴돈다
    const ack = startBot.ack?.[i] ?? seq;
    while (sent.length && sent[0].seq <= ack) sent.shift();
    const me = self ? sent.reduce((a, q) => ({ x: a.x + q.dx * stepPx(), y: a.y + q.dy * stepPx() }), { x: self.x, y: self.y }) : null;
    if (bellyGoal && self && !chasing && viaCable({ st: bellyGoal }).m) {
      const g = viaCable({ st: bellyGoal });
      const gx = g.st.x * TS, gy = g.st.y * TS;
      if (Math.hypot(gx - self.x, gy - self.y) <= TS * 1.1) { if (Date.now() - startAt > 1000) { startAt = Date.now(); send(C2S.MISSION_START, { missionId: g.m.missionId }); } return; }
      if (!path || pathFor !== g.m.stationId) { path = findPath(mapData, self.x, self.y, g.st.x, g.st.y, false); pathFor = g.m.stationId; }
      while (path?.length && Math.hypot(path[0].x - me.x, path[0].y - me.y) < 6) path.shift();
      if (path?.length) { const wp = path[0], len = Math.hypot(wp.x - me.x, wp.y - me.y) || 1; sendInput((wp.x - me.x) / len, (wp.y - me.y) / len); }
      return;
    }
    if (bellyGoal && self && !chasing) {
      if (!path || pathFor !== 'emergency' || (stuck > 3 && Date.now() > repathAt)) {
        path = findPath(mapData, self.x, self.y, bellyGoal.x, bellyGoal.y + 2.6, false);
        pathFor = 'emergency'; repathAt = Date.now() + 800; stuck = 0;
      }
      while (path?.length && Math.hypot(path[0].x - me.x, path[0].y - me.y) < 6) path.shift();
      if (path?.length) {
        const wp = path[0], len = Math.hypot(wp.x - me.x, wp.y - me.y) || 1;
        sendInput((wp.x - me.x) / len, (wp.y - me.y) / len);
      }
      return;
    }
    const goal = !chasing && Date.now() > detourUntil ? nextMission() : null;
    if (process.env.BOT_DEBUG && self && Date.now() - (startBot.dbg?.[i] ?? 0) > (+process.env.BOT_DEBUG_MS || 10000)) {
      (startBot.dbg ??= {})[i] = Date.now();
      console.log(`[dbg] ${name} goal=${goal?.m.stationId ?? '-'} at=${(self.x / TS).toFixed(1)},${(self.y / TS).toFixed(1)} air=${self.air ?? '-'} path=${path?.length ?? "null"} stuck=${stuck} alive=${alive} seq=${seq} ack=${startBot.ack?.[i]} mul=${self.speedMul ?? 1} wp=${path?.[0] ? (path[0].x / TS).toFixed(1) + "," + (path[0].y / TS).toFixed(1) : "-"}`);
    }
    if (goal && self) {
      const gx = goal.st.x * TS, gy = goal.st.y * TS;
      const d = Math.hypot(gx - self.x, gy - self.y);
      if (d <= TS * 1.1) {
        // 도착: 미션 시작 (응답 기다리는 동안 재전송은 1초 간격)
        if (Date.now() - startAt > 1000) { startAt = Date.now(); send(C2S.MISSION_START, { missionId: goal.m.missionId }); }
        return;
      }
      if (stuck > 10) { pick(); stuck = 0; path = null; detourUntil = Date.now() + 500; } // 다른 사람에게 막힘 → 잠깐 비켜 간다
      else if (!path || pathFor !== goal.m.stationId || (stuck > 3 && Date.now() > repathAt)) {
        path = findPath(mapData, self.x, self.y, goal.st.x, goal.st.y, !alive);
        pathFor = goal.m.stationId; repathAt = Date.now() + 800; stuck = 0;
      }
      while (path?.length && Math.hypot(path[0].x - me.x, path[0].y - me.y) < 6) path.shift();
      const wp = path?.length ? path[0] : { x: gx, y: gy };
      const len = Math.hypot(wp.x - me.x, wp.y - me.y) || 1;
      dir = { dx: (wp.x - me.x) / len, dy: (wp.y - me.y) / len };
      nextTurn = Date.now() + 500;
    } else if (Date.now() > nextTurn) pick();
    if (!dir.dx && !dir.dy) return; // 실제 클라처럼 멈춰 있으면 보내지 않음
    sendInput(dir.dx, dir.dy);
  }, 1000 / WORLD.INPUT_HZ); // 입력 1개 = 1/INPUT_HZ초 이동 (클라와 동일)
}

if (create) {
  startBot(0, {
    host: true,
    onRoom: (code) => {
      console.log(`방 ${code} 생성 — 봇 ${count}명 (${url})${aggressive ? ' · aggressive' : ''}${missionsMode ? ' · missions' : ''}${meetingsMode ? ' · meetings' : ''}`);
      for (let i = 1; i < count; i++) setTimeout(() => startBot(i), i * 120);
    },
  });
} else {
  for (let i = 0; i < count; i++) setTimeout(() => startBot(i), i * 120);
  console.log(`봇 ${count}명 → 방 ${room} (${url})${aggressive ? ' · aggressive' : ''}`);
}
