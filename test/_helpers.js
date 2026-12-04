// 테스트 공용 도우미 (파일명이 *.test.js가 아니라서 테스트로 실행되지 않음)

/** 가짜 시계: now/setTimeout/clearTimeout + advance(ms) */
export function fakeClock(start = 1_000_000) {
  let t = start;
  let seq = 0;
  const tasks = new Map();
  return {
    now: () => t,
    setTimeout(fn, ms) {
      const id = ++seq;
      tasks.set(id, { at: t + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        let next = null;
        for (const [id, task] of tasks) {
          if (task.at <= end && (!next || task.at < next[1].at)) next = [id, task];
        }
        if (!next) break;
        tasks.delete(next[0]);
        t = next[1].at;
        next[1].fn();
      }
      t = end;
    },
    pending: () => tasks.size,
  };
}

let cid = 0;
export function fakeClient(name = 'c') {
  const msgs = [];
  return {
    id: `${name}-${++cid}`,
    msgs,
    send(m) { msgs.push(JSON.parse(JSON.stringify(m))); },
    last(t) { return [...msgs].reverse().find((m) => m.t === t); },
    all(t) { return msgs.filter((m) => m.t === t); },
    clear() { msgs.length = 0; },
  };
}

export function quietLog() {
  const warns = [];
  return { warns, info() {}, warn(m) { warns.push(m); }, error() {} };
}

/** 결정적 rand(n): 시드 기반 LCG */
export function seededRand(seed = 42) {
  let s = seed >>> 0;
  return (n) => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s % n;
  };
}

/**
 * 방장 + (n-1)명이 들어간 방을 만들고 모두 준비시킨다.
 * @returns {{ lobby, clients, room, host }}
 */
export function setupRoom(Lobby, n, { dev = true, clock = fakeClock(), rand, log = quietLog() } = {}) {
  const lobby = new Lobby({ dev, clock, rand, log });
  const clients = [];
  for (let i = 0; i < n; i++) {
    const c = fakeClient(`p${i}`);
    lobby.connect(c);
    clients.push(c);
  }
  const [host, ...rest] = clients;
  const room = lobby.handle(host, { t: 'createRoom', name: '방장' }) ?? lobby.roomOf(host);
  rest.forEach((c, i) => lobby.handle(c, { t: 'joinRoom', name: `대원${i + 1}`, code: room.code }));
  rest.forEach((c) => lobby.handle(c, { t: 'setReady', ready: true }));
  return { lobby, clients, room: lobby.roomOf(host), host, clock };
}
