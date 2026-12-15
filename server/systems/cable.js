// 케이블카 (협곡 기지). 승강 지점(오브젝트 type 'cable', id 'cable:<id>:a|b')에서 missionStart → 미니게임 없이 곧바로 곤돌라를 탄다.
//   - 지점까지 걸어가 올라탄 뒤(BOARD_MS) 반대쪽 지점까지 협곡 위를 건넌다(cableRideMs). 그동안 입력은 버리고 서버가 옮긴다.
//   - 타는 동안: 이동·능력·신고·미션·벤트 불가, 킬 대상도 아니다(곤돌라 안). 다른 사람에게는 곤돌라와 함께 보인다(others[].cable).
//   - 위기 stopsCables(지진) 중에는 새로 탈 수 없다. 이미 탄 사람은 끝까지 간다.
// 상태는 에어록과 같은 p.transit을 쓴다: { kind:'cable', cableId, side, at, from, start, end, dur }
import { WORLD, MISSION, SABOTAGE, PHASE, cableRideMs, CABLE } from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/physics.js';
import { roomIdAt } from '../map/buildMap.js';

const TS = WORLD.TILE;
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

/** 지진처럼 케이블을 멈추는 위기가 진행 중인가 */
export const cablesStopped = (game) => !!SABOTAGE.CRISES[game.sabotage?.crisis?.kind]?.stopsCables;

/** missionStart{missionId:'cable:<id>:a|b'} — 성공하면 { ok:true, cable:true } (퍼즐 없음) */
export function startCable(game, p, missionId, now = game.now()) {
  const obj = game.map.objects.find((o) => o.type === 'cable' && o.id === missionId);
  if (!obj) return { ok: false, reason: 'notAssigned' };
  if (!p.alive) return { ok: false, reason: 'dead' };
  if (game.phase !== PHASE.PLAYING) return { ok: false, reason: 'phase' };
  const sx = obj.x * TS, sy = obj.y * TS;
  if (Math.hypot(p.x - sx, p.y - sy) > MISSION.STATION_RANGE_TILES * TS) return { ok: false, reason: 'range' };
  if (!hasLineOfSight(game.grid, p.x, p.y, sx, sy)) return { ok: false, reason: 'blocked' };
  if (cablesStopped(game)) return { ok: false, reason: 'cableDown' };
  const cable = game.map.cables.find((c) => c.id === obj.cableId);
  const from = obj.side === 'a' ? cable.a : cable.b, to = obj.side === 'a' ? cable.b : cable.a;
  p.transit = {
    kind: 'cable', cableId: cable.id, side: obj.side, at: now,
    from: { x: p.x, y: p.y }, start: { x: from.x * TS, y: from.y * TS }, end: { x: to.x * TS, y: to.y * TS },
    dur: cableRideMs(cable),
  };
  p.inputQueue.length = 0;
  p.lastSeq = p.lastQueuedSeq;
  p.moveBudget = 0;
  return { ok: true, cable: true };
}

/** 매 틱: 곤돌라 위치(올라타기 → 건너기) */
export function stepCable(game, p, now) {
  const t = p.transit;
  const e = now - t.at;
  if (p.inputQueue.length) { p.lastSeq = p.inputQueue[p.inputQueue.length - 1].seq; p.inputQueue.length = 0; }
  p.moveBudget = 0;
  if (e >= t.dur) {
    p.x = t.end.x; p.y = t.end.y;
    p.transit = null;
    p.moving = false;
  } else if (e < CABLE.BOARD_MS) {
    const k = ease(e / CABLE.BOARD_MS);
    p.x = lerp(t.from.x, t.start.x, k); p.y = lerp(t.from.y, t.start.y, k);
    p.moving = true;
  } else {
    const k = ease((e - CABLE.BOARD_MS) / (t.dur - CABLE.BOARD_MS));
    p.x = lerp(t.start.x, t.end.x, k); p.y = lerp(t.start.y, t.end.y, k);
    p.moving = false; // 곤돌라 안에서는 서 있다
  }
  const dx = t.end.x - t.start.x;
  if (Math.abs(dx) > 2) p.facing = dx < 0 ? -1 : 1;
  p.roomId = roomIdAt(game.map, Math.floor(p.x / TS), Math.floor(p.y / TS));
}

/** 다른 사람 스냅샷용: 곤돌라에 타 있는가(올라타는 중 제외) */
export const onGondola = (game, p) => p.transit?.kind === 'cable' && game.now() - p.transit.at >= CABLE.BOARD_MS;
