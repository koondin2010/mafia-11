// 장시간 안정성 검사 — 서버를 하나 띄우고 봇 7명 게임(--aggressive --missions --meetings, 짝수 판은 + --roles 특수 직업)을 연달아 돌린다.
// 모든 게임이 GAME_OVER에 도달해야 통과. 개발 전용 시간 배속(MAFIA_TIME_SCALE)으로 회의·쿨타임을 줄인다.
//   npm run soak                      ← 20게임, 4개씩 동시에
//   node tools/soak.js --games 5 --parallel 2 --scale 4
//   npm run soak -- --flaky          ← 봇이 무작위로 끊겼다가 resume (재접속 복구가 게임 진행을 깨지 않는지)
//   npm run soak -- --random-roles   ← 판마다 특수 직업 인원을 무작위로
// 끝나면 /stats로 서버 메모리·남은 방 수를 출력한다.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? Number(argv[i + 1]) : d; };
const EXTRA = ['flaky', 'random-roles'].filter((k) => argv.includes(`--${k}`) || process.env[`npm_config_${k.replace('-', '_')}`]).map((k) => `--${k}`);
const STATS_TOKEN = 'soak-' + Math.random().toString(36).slice(2);
const GAMES = opt('games', 20);
const PARALLEL = opt('parallel', 4);
const SCALE = opt('scale', 5);
const TIMEOUT_MS = opt('timeout', 240) * 1000;
const PORT = opt('port', 3900 + Math.floor(Math.random() * 90));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const server = spawn(process.execPath, [path.join(root, 'server/index.js')], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', MAFIA_TIME_SCALE: String(SCALE), STATS_TOKEN },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });

function waitForServer() {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('서버가 뜨지 않음')), 10000);
    server.stdout.on('data', (d) => { if (String(d).includes('localhost')) { clearTimeout(t); resolve(); } });
    server.on('exit', (c) => reject(new Error(`서버 종료 ${c}\n${serverErr}`)));
  });
}

function runGame(n) {
  return new Promise((resolve) => {
    const started = Date.now();
    const bot = spawn(process.execPath, [path.join(root, 'tools/botClient.js'), '--create', '--count', '7', '--aggressive', '--missions', '--meetings', ...(n % 2 === 0 && !EXTRA.includes('--random-roles') ? ['--roles'] : []), ...EXTRA, '--url', `ws://localhost:${PORT}/ws`], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    bot.stdout.on('data', (d) => { out += d; });
    bot.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => bot.kill('SIGKILL'), TIMEOUT_MS);
    bot.on('exit', () => {
      clearTimeout(timer);
      const over = out.match(/게임 종료: (\S+) 승 \(([^)]*)\)/);
      const meetings = (out.match(/회의 결과/g) ?? []).length;
      const sec = ((Date.now() - started) / 1000).toFixed(0);
      const re = out.match(/재접속 (\d+)회/);
      const ok = !!over && !out.includes('FLAKY_RESUME_FAILED');
      console.log(`${ok ? 'OK  ' : 'FAIL'} 게임 ${String(n).padStart(2)} · ${sec}초 · 회의 ${meetings}번${re ? ` · 재접속 ${re[1]}회` : ''} · ${over ? `${over[1]} 승 (${over[2]})` : '끝나지 않음'}`);
      if (!ok) console.log(out.split('\n').slice(-15).join('\n'));
      resolve({ ok, meetings });
    });
  });
}

try {
  await waitForServer();
  console.log(`soak: ${GAMES}게임 · 동시 ${PARALLEL} · 시간 ×${SCALE} · 포트 ${PORT}${EXTRA.length ? ` · ${EXTRA.join(' ')}` : ''}`);
  let next = 1;
  const results = [];
  const worker = async () => {
    while (next <= GAMES) {
      const n = next++;
      results.push(await runGame(n));
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const fails = results.filter((r) => !r.ok).length;
  const meetings = results.reduce((a, r) => a + r.meetings, 0);
  let stats = null;
  try { stats = await (await fetch(`http://localhost:${PORT}/stats`, { headers: { 'x-stats-token': STATS_TOKEN } })).json(); } catch { /* 무시 */ }
  if (stats) console.log(`서버: 메모리 RSS ${stats.memMB?.rss}MB · 남은 방 ${stats.rooms}(봇이 나간 방은 유예 시간 뒤 정리) · 틱 평균 ${stats.tick?.avgMs}ms · 최대 ${stats.tick?.maxMs}ms`);
  console.log(`\n결과: ${GAMES - fails}/${GAMES} 게임 종료 도달 · 회의 총 ${meetings}번${serverErr ? `\n서버 오류 출력:\n${serverErr.slice(0, 2000)}` : ''}`);
  server.kill();
  process.exit(fails || serverErr.includes('Error') ? 1 : 0);
} catch (e) {
  console.error(e.message);
  server.kill();
  process.exit(1);
}
