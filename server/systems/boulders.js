// 돌 굴리기 사보타주(고대 사원) — 위기(재앙)가 아니라 맵의 정해진 돌 길(layout.boulders)로 큰 돌을 굴린다.
//   직업 속성 canSabotage(마피아팀)만 요청할 수 있다: sabotage{kind:'boulder', trackId}.
//   돌문이 열리고 BOULDER.WARN_MS 뒤부터 길을 따라 굴러간다(shared/boulder.js boulderAt — 클라도 같은 식으로 그림).
//   구르는 돌에 닿은 산 사람(벤트·케이블·배 속 제외, 팀 무관 — 마피아도)은 시체 없이 가루가 된다(cause 'boulder', 모래 더미 = 신고 불가).
//   한 번에 돌 하나, 마피아팀 공용 쿨타임 BOULDER.COOLDOWN_MS(돌이 끝난 뒤부터) · 첫 대기는 설정 sabotageInitialCooldown.
//   위기와는 따로 돌아간다(위기 중에도 굴릴 수 있다). 회의가 열리면 굴러가던 돌은 사라진다.
//   스냅샷: 모두에게 rolling[{id, track, ms}](큰 소리가 나는 돌이라 숨기지 않는다), canSabotage에게 boulderReadyMs.
import { PHASE, WORLD } from '../../shared/constants.js';
import { BOULDER, boulderAt, boulderTotalMs } from '../../shared/boulder.js';
import { killPlayer } from './kill.js';
import { callRoleHook } from '../roles/index.js';
import { checkGameEnd } from './gameEnd.js';

const trackOf = (game, id) => (game.map.boulders ?? []).find((b) => b.id === id) ?? null;

export function initBoulders(game, now = game.now()) {
  game.boulders = {
    readyAt: now + ((game.settings.sabotageInitialCooldown ?? 30) * 1000) / game.timeScale,
    active: null, // { id, track, startAt }
    seq: 0,
  };
}

/** 요청 검증은 sabotage.js requestSabotage가 공통(페이즈·직업·간격)을 본 뒤 여기로. reason: badRoom | active | cooldown */
export function requestBoulder(game, trackId, now = game.now()) {
  const b = game.boulders;
  const track = trackOf(game, trackId);
  if (!b || !track) return { ok: false, reason: 'badRoom' };
  if (b.active) return { ok: false, reason: 'active' };
  if (now < b.readyAt) return { ok: false, reason: 'cooldown', remainingMs: Math.ceil(b.readyAt - now) };
  b.active = { id: `r${++b.seq}`, track: track.id, startAt: now };
  return { ok: true };
}

/** 돌이 지금 (dt만큼) 지나간 선분에 사람 중심이 닿았나 */
function hitBy(p, a, c) {
  const TS = WORLD.TILE;
  const ax = a.x * TS, ay = a.y * TS, cx = c.x * TS, cy = c.y * TS;
  const vx = cx - ax, vy = cy - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.y - ay) * vy) / len2)) : 0;
  const d = Math.hypot(p.x - (ax + vx * t), p.y - (ay + vy * t));
  return d < BOULDER.RADIUS_TILES * TS + WORLD.PLAYER_RADIUS - BOULDER.HIT_SLACK_PX;
}

/** 가루가 된다: 시체 없이 사망 + 모래 더미(장식, 신고 불가) */
function crush(game, p, now) {
  game.sandPiles ??= [];
  game.sandPiles.push({ id: `s${++game.sandSeq || (game.sandSeq = 1)}`, x: p.x, y: p.y + 6, at: now, kind: 'dust' });
  killPlayer(game, p, { createBody: false, cause: 'boulder' });
  callRoleHook(p.roleId, 'onDeath', game.ctxFor(p, { killer: null, cause: 'boulder', body: null }));
}

/** 매 틱: 굴러가는 돌에 치인 사람 → 가루. 끝났으면 쿨타임 */
export function tickBoulders(game, now = game.now()) {
  const b = game.boulders;
  if (!b?.active || game.phase !== PHASE.PLAYING) return;
  const track = trackOf(game, b.active.track);
  const ms = (now - b.active.startAt) * game.timeScale;
  if (!track || ms >= boulderTotalMs(track)) {
    b.active = null;
    b.readyAt = now + BOULDER.COOLDOWN_MS / game.timeScale;
    return;
  }
  const cur = boulderAt(track, ms);
  if (cur.state !== 'roll') return;
  const prev = boulderAt(track, Math.max(BOULDER.WARN_MS, ms - 1000 / WORLD.TICK_HZ - 20)); // 틱 사이를 건너뛰지 않게 직전 지점부터
  let died = false;
  for (const p of game.players.values()) {
    if (!p.alive || p.vent || p.transit || p.eatenBy) continue;
    if (!hitBy(p, prev, cur)) continue;
    crush(game, p, now);
    died = true;
  }
  if (died) checkGameEnd(game);
}

/** 회의 시작: 굴러가던 돌은 사라진다 */
export function cancelBouldersForMeeting(game) {
  if (game.boulders) game.boulders.active = null;
}

/** 회의가 끝나 PLAYING으로: 다시 공용 쿨타임 */
export function afterMeetingBoulders(game, now = game.now()) {
  const b = game.boulders;
  if (b) b.readyAt = Math.max(b.readyAt, now + BOULDER.COOLDOWN_MS / game.timeScale);
}

export function boulderSnapshot(game, viewer, canSabotage, now = game.now()) {
  const b = game.boulders;
  if (!b || !(game.map.boulders ?? []).length) return {};
  const out = {};
  if (b.active) out.rolling = [{ id: b.active.id, track: b.active.track, ms: Math.round((now - b.active.startAt) * game.timeScale) }];
  if (canSabotage) out.boulderReadyMs = b.active ? -1 : Math.max(0, Math.ceil(b.readyAt - now));
  return out;
}
