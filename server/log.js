// 구조화 로그 — 한 줄 JSON. 방·페이즈·오류·접속 수 정도만 남기고, 채팅 내용·닉네임 같은 사용자 입력은 넣지 않는다.
// 사용: log.info('room.create', { room: 'ABCD', rooms: 3 }) / log.error('tick', err, { room })
// 예전 호출 형태(log.warn('[game] 문장'))도 그대로 받는다 — 문장이 msg가 된다.

function fields(extra) {
  if (!extra) return {};
  if (extra instanceof Error) return { err: extra.message, stack: extra.stack };
  if (typeof extra === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(extra)) out[k] = v instanceof Error ? { err: v.message, stack: v.stack } : v;
    return out;
  }
  return { detail: String(extra) };
}

function line(level, msg, a, b) {
  const rec = { t: new Date().toISOString(), lvl: level, msg: String(msg), ...fields(a), ...fields(b) };
  const out = JSON.stringify(rec);
  if (level === 'error') process.stderr.write(out + '\n');
  else process.stdout.write(out + '\n');
}

export const log = {
  info: (msg, a, b) => line('info', msg, a, b),
  warn: (msg, a, b) => line('warn', msg, a, b),
  error: (msg, a, b) => line('error', msg, a, b),
};

/** 서버 상태 지표 (/stats) — 틱 처리 시간·송신량 */
export const metrics = {
  ticks: 0,
  tickMsTotal: 0,
  tickMsMax: 0,
  ticksOverBudget: 0,
  bytesOut: 0,
  msgsOut: 0,
  msgsIn: 0,
  lastWarnAt: 0,
  reset() {
    this.ticks = 0; this.tickMsTotal = 0; this.tickMsMax = 0; this.ticksOverBudget = 0;
    this.bytesOut = 0; this.msgsOut = 0; this.msgsIn = 0;
  },
};
