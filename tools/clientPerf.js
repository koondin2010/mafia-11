/* global document, requestAnimationFrame -- page.evaluate 안의 코드는 브라우저에서 돈다 */
// 클라이언트 프레임 측정 — 헤드리스 Chromium(Playwright)으로 게임 화면을 열고 봇 7명과 한 판을 시작한 뒤,
// CPU 느리게(CDP Emulation.setCPUThrottlingRate) × 저사양 모드 조합마다 15초 동안 오른쪽으로 걸으며 requestAnimationFrame 간격을 잰다.
//   node tools/clientPerf.js                    ← low4,normal4,low1,normal1
//   node tools/clientPerf.js low4               ← 저사양 + CPU 4배 느리게만
// Playwright가 설치된 환경에서만 돈다(프로젝트 의존성 아님). 헤드리스는 GPU 없이 소프트웨어로 그려서 실제 노트북보다 불리한 조건이다.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PORT = 4950 + Math.floor(Math.random() * 40), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' }, stdio: 'ignore' });
await sleep(1500);
const browser = await chromium.launch();
const out = [];
const cases = (process.argv[2] ?? 'low4,normal4,low1,normal1').split(',');
for (const cs of cases) {
  const lowSpec = cs.startsWith('low'); const rate = Number(cs.replace(/\D+/, ''));
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => { try { sessionStorage.setItem('mafia11.intro', '1'); localStorage.setItem('mafia11.helpSeen', '1'); } catch { /* 무시 */ } }); // 오프닝·첫 도움말 건너뛰기
  await page.addInitScript((ls) => { localStorage.setItem('mafia11.helpSeen', '1'); localStorage.setItem('mafia11.prefs', JSON.stringify({ lowSpec: ls, muted: true })); }, lowSpec);
  await page.goto(`http://localhost:${PORT}/`);
  await page.fill('#name-input', '측정');
  await page.click('#btn-create');
  await page.waitForFunction(() => document.getElementById('room-code')?.textContent?.length === 4);
  const code = await page.textContent('#room-code');
  const bots = spawn(process.execPath, ['tools/botClient.js', '--room', code, '--count', '7', '--missions', '--url', `ws://localhost:${PORT}/ws`], { stdio: 'ignore' });
  await sleep(2500);
  await page.click('#btn-start');
  await sleep(8500);
  const cdp = await page.context().newCDPSession(page);
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.keyboard.down('d');
  const fps = await page.evaluate(() => new Promise((res) => {
    const times = []; const start = performance.now();
    const f = (t) => { times.push(t); if (t - start < 15000) requestAnimationFrame(f); else {
      const gaps = times.slice(1).map((x, i) => x - times[i]).sort((a, b) => a - b);
      res({ avg: +(1000 * (times.length - 1) / (times.at(-1) - times[0])).toFixed(1), p95ms: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1) });
    } };
    requestAnimationFrame(f);
  }));
  await page.keyboard.up('d');
  out.push({ cs, ...fps });
  bots.kill();
  await page.close();
}
console.log(JSON.stringify(out));
await browser.close(); srv.kill();
