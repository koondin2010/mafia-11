// 부하 측정 — 서버 하나에 방 10개 × 봇 10명(미션·회의를 하는 봇)을 붙이고 일정 시간 동안 CPU·메모리·틱·대역폭을 잰다.
//   npm run loadtest                       ← 10방 × 10봇, 60초
//   node tools/loadTest.js --rooms 5 --bots 8 --seconds 30
// 결과는 콘솔에 출력하고 docs/PERF.md의 "부하 측정" 표 아래 기록 블록을 갈아 끼운다(--no-write면 안 씀).
// 운영 모드(시간 배속 없음)로 띄운다. IP당 연결 상한은 봇 수만큼 올린다(모두 127.0.0.1에서 오므로).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? Number(argv[i + 1]) : d; };
const ROOMS = opt('rooms', 10);
const BOTS = opt('bots', 10);
const SECONDS = opt('seconds', 60);
const PORT = opt('port', 4600 + Math.floor(Math.random() * 300));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATS_TOKEN = `load-${Math.random().toString(36).slice(2)}`;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [path.join(root, 'server/index.js')], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production', STATS_TOKEN, MAX_CONN_PER_IP: String(ROOMS * BOTS + 20), MAX_ROOMS: String(ROOMS + 5) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });

/** 서버 프로세스 CPU 시간(초) — 리눅스 /proc, 그 외엔 null */
function cpuSeconds(pid) {
  try {
    const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
    return (Number(f[11]) + Number(f[12])) / 100; // utime + stime (clock ticks, 보통 100Hz)
  } catch { return null; }
}
function rssMB(pid) {
  try { return Math.round(Number(readFileSync(`/proc/${pid}/statm`, 'utf8').split(' ')[1]) * 4096 / 1048576); } catch { return null; }
}
const stats = (reset = false) => fetch(`${BASE}/stats${reset ? '?reset=1' : ''}`, { headers: { 'x-stats-token': STATS_TOKEN } }).then((r) => r.json());

for (let i = 0; i < 60; i++) {
  if (await fetch(`${BASE}/healthz`).then((r) => r.ok).catch(() => false)) break;
  await sleep(100);
}

console.log(`loadtest: 방 ${ROOMS} × 봇 ${BOTS} · ${SECONDS}초 · 포트 ${PORT}`);
const bots = [];
for (let r = 0; r < ROOMS; r++) {
  const b = spawn(process.execPath, [path.join(root, 'tools/botClient.js'), '--create', '--count', String(BOTS), '--missions', '--meetings', '--url', `ws://127.0.0.1:${PORT}/ws`], { stdio: ['ignore', 'pipe', 'pipe'] });
  b.out = '';
  b.stdout.on('data', (d) => { b.out += d; });
  bots.push(b);
  await sleep(300);
}

// 모든 방이 PLAYING에 들어갈 때까지(직업 공개 7초 포함) 기다린 뒤 측정 시작
await sleep(9000);
await stats(true);
const cpu0 = cpuSeconds(server.pid);
const t0 = Date.now();
const samples = [];
while (Date.now() - t0 < SECONDS * 1000) {
  await sleep(5000);
  const s = await stats();
  samples.push({ rss: rssMB(server.pid), players: s.players, rooms: s.rooms });
  process.stdout.write('.');
}
const s = await stats();
const elapsed = (Date.now() - t0) / 1000;
const cpu1 = cpuSeconds(server.pid);
const result = {
  rooms: s.rooms,
  players: s.players,
  cpuPct: cpu0 === null ? null : +(((cpu1 - cpu0) / elapsed) * 100).toFixed(1),
  rssMax: Math.max(...samples.map((x) => x.rss ?? 0)),
  heapMB: s.memMB.heapUsed,
  tickAvg: s.tick.avgMs,
  tickMax: s.tick.maxMs,
  overBudget: s.tick.overBudget,
  ticks: s.tick.count,
  kbps: +((s.net?.bytesOut ?? 0) / 1024 / elapsed).toFixed(0),
  msgsOutPerSec: +((s.net?.msgsOut ?? 0) / elapsed).toFixed(0),
  msgsInPerSec: +((s.net?.msgsIn ?? 0) / elapsed).toFixed(0),
  gamesOver: bots.filter((b) => /게임 종료/.test(b.out)).length,
};
console.log('\n', result);

for (const b of bots) b.kill();
server.kill();

const cpuModel = os.cpus()[0]?.model?.trim() ?? '알 수 없음';
const block = `<!-- loadtest:start -->
| 항목 | 값 |
|---|---|
| 조건 | 방 ${ROOMS}개 × 봇 ${BOTS}명 (미션·회의 봇), 운영 모드, ${Math.round(elapsed)}초 측정 |
| 측정 기기 | ${cpuModel} · 코어 ${os.cpus().length}개 · Node ${process.version} |
| 측정 시점 방/인원 | ${result.rooms}방 / ${result.players}명 (측정 중 게임이 끝난 방 ${result.gamesOver}개) |
| 서버 CPU (코어 1개 기준) | ${result.cpuPct ?? '측정 불가'}% |
| 메모리 RSS 최대 / 힙 | ${result.rssMax}MB / ${result.heapMB}MB |
| 틱 평균 / 최대 (예산 50ms, 경고 25ms) | ${result.tickAvg}ms / ${result.tickMax}ms · 25ms 초과 ${result.overBudget}번 / ${result.ticks}틱 |
| 보내는 대역폭 | ${result.kbps} KB/s (메시지 ${result.msgsOutPerSec}/s) |
| 받는 메시지 | ${result.msgsInPerSec}/s |
<!-- loadtest:end -->`;
const perf = path.join(root, 'docs/PERF.md');
if (!argv.includes('--no-write') && existsSync(perf)) {
  const md = readFileSync(perf, 'utf8');
  writeFileSync(perf, md.replace(/<!-- loadtest:start -->[\s\S]*<!-- loadtest:end -->/, block));
  console.log('docs/PERF.md 갱신');
}
if (serverErr) console.log('서버 오류 출력:\n' + serverErr.slice(0, 1500));
process.exit(result.overBudget > result.ticks * 0.01 ? 1 : 0);
