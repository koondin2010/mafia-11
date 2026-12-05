// 연결 진단: ① HTTP ② WebSocket ③ 왕복 지연 ④ 서버 버전 → 결과별 한국어 안내.
const $ = (id) => document.getElementById(id);

function mark(id, state, text) {
  const li = $(id);
  li.className = `is-${state}`;
  li.querySelector('.val').textContent = text;
}

function advise(lines) {
  $('advice').replaceChildren(...lines.map((t) => { const p = document.createElement('p'); p.textContent = t; return p; }));
}

async function checkHttp() {
  const t0 = performance.now();
  try {
    const r = await fetch('/healthz', { cache: 'no-store' });
    const j = await r.json();
    mark('c-http', 'ok', `정상 · ${Math.round(performance.now() - t0)}ms`);
    mark('c-ver', 'ok', j.version ?? '-');
    return true;
  } catch {
    mark('c-http', 'bad', '접속 안 됨');
    mark('c-ver', 'bad', '-');
    return false;
  }
}

function checkWs() {
  return new Promise((resolve) => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws;
    const done = (ok, text, rtts = []) => { try { ws?.close(); } catch { /* 무시 */ } resolve({ ok, text, rtts }); };
    const timer = setTimeout(() => done(false, '응답 없음(10초)'), 10000);
    try { ws = new WebSocket(`${proto}//${location.host}/ws`); } catch { clearTimeout(timer); done(false, '연결 불가'); return; }
    const rtts = [];
    let sentAt = 0;
    const ping = () => { sentAt = performance.now(); ws.send(JSON.stringify({ t: 'ping', c: sentAt })); };
    ws.onopen = () => ping();
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t !== 'pong') return;
      rtts.push(performance.now() - sentAt);
      if (rtts.length < 5) setTimeout(ping, 200);
      else { clearTimeout(timer); done(true, '정상', rtts); }
    };
    ws.onerror = () => { clearTimeout(timer); done(false, '막힘'); };
  });
}

async function run() {
  for (const id of ['c-http', 'c-ws', 'c-rtt', 'c-ver']) mark(id, 'wait', '확인 중…');
  advise(['확인하는 중이에요…']);
  const httpOk = await checkHttp();
  if (!httpOk) {
    mark('c-ws', 'bad', '-'); mark('c-rtt', 'bad', '-');
    advise(['서버에 접속할 수 없어요.', '주소가 맞는지, 인터넷이 연결돼 있는지 확인해 주세요.', '무료 호스팅이라면 서버가 잠들어 있을 수 있어요 — 1분쯤 뒤에 다시 진단해 보세요.']);
    return;
  }
  const ws = await checkWs();
  mark('c-ws', ws.ok ? 'ok' : 'bad', ws.text);
  if (!ws.ok) {
    mark('c-rtt', 'bad', '-');
    advise(['WebSocket이 막혀 있어요 — 학교·회사 방화벽이 실시간 연결을 차단하는 경우가 많아요.', '폰 핫스팟(데이터)으로 연결해서 다시 시도해 보세요.', '그래도 안 되면 선생님/관리자에게 이 사이트의 WebSocket(wss) 허용을 요청해 주세요.']);
    return;
  }
  const avg = Math.round(ws.rtts.reduce((a, b) => a + b, 0) / ws.rtts.length);
  const max = Math.round(Math.max(...ws.rtts));
  const state = avg < 120 ? 'ok' : avg < 250 ? 'warn' : 'bad';
  mark('c-rtt', state, `평균 ${avg}ms · 최대 ${max}ms`);
  if (state === 'ok') advise(['모두 정상이에요. 게임을 할 수 있어요.']);
  else if (state === 'warn') advise(['연결은 되지만 조금 느려요. 움직임이 가끔 튈 수 있어요.', '와이파이 신호가 좋은 곳으로 옮기거나, 다른 탭의 동영상을 꺼 보세요.']);
  else advise(['연결이 많이 느려요. 게임이 끊겨 보일 수 있어요.', '와이파이를 바꾸거나 폰 핫스팟으로 시도해 보세요.']);
}

$('again').addEventListener('click', run);
run();
