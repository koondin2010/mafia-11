#!/usr/bin/env node
// 배포 전 대기: 라이브 서버에 게임 중인 방(카운트다운·게임·회의·결과)이 없어질 때까지 기다린다.
// 배포하면 서버가 다시 켜져 메모리의 방이 모두 사라진다 — 게임 도중이면 다 같이 튕긴다.
// 게임 중인 방이 하나도 없는 상태가 --quiet초(기본 90초) 이어지면 끝(종료 코드 0).
// --max분(기본 180분)이 지나도 안 비면 종료 코드 2 — 그때는 배포하지 말고 다시 기다린다.
//   node tools/waitIdle.js [--url https://mafia-11-4nw1.onrender.com] [--quiet 90] [--max 180] [--every 15]
// 체험 방(혼자)은 목록에 없어 기다리지 않는다.

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const base = arg('url', 'https://mafia-11-4nw1.onrender.com').replace(/\/$/, '');
const quietMs = Number(arg('quiet', 90)) * 1000;
const maxMs = Number(arg('max', 180)) * 60_000;
const everyMs = Number(arg('every', 15)) * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString().slice(11, 19);

async function playingRooms() {
  const res = await fetch(`${base}/api/rooms`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { rooms = [] } = await res.json();
  return rooms.filter((r) => r.playing);
}

const start = Date.now();
let idleSince = null;
let lastLine = '';
for (;;) {
  let line;
  try {
    const busy = await playingRooms();
    if (busy.length) {
      idleSince = null;
      line = `게임 중 ${busy.length}방 (${busy.map((r) => `${r.code} ${r.players}명`).join(', ')}) — 기다림`;
    } else {
      idleSince ??= Date.now();
      const left = Math.max(0, quietMs - (Date.now() - idleSince));
      if (left === 0) { console.log(`[${stamp()}] 게임 중인 방 없음 ${quietMs / 1000}초 유지 — 배포해도 됨`); process.exit(0); }
      line = `게임 중인 방 없음 — ${Math.ceil(left / 1000)}초 더 지켜봄`;
    }
  } catch (e) {
    // 서버가 잠들었거나 잠깐 안 받으면 '빈 것'으로 치지 않는다
    idleSince = null;
    line = `방 목록을 못 받음(${e.message}) — 다시 시도`;
  }
  if (line !== lastLine) { console.log(`[${stamp()}] ${line}`); lastLine = line; }
  if (Date.now() - start > maxMs) { console.log(`[${stamp()}] ${maxMs / 60_000}분 동안 비지 않음 — 배포하지 않음`); process.exit(2); }
  await sleep(everyMs);
}
