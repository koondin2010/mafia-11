// 굴러오는 돌(고대 사원) — 서버 판정·클라 그림·봇이 같은 식을 쓴다.
//   돌 길(map.boulders[]: {id, name, path[{x,y}](타일 가운데), length}) 시작점의 돌문이 열리고(WARN_MS 동안 흔들림·먼지),
//   그다음 SPEED_TILES 타일/초로 길을 따라 굴러 끝점에서 부서진다(CRUMBLE_MS 연출).
export const BOULDER = Object.freeze({
  WARN_MS: 1800, // 돌문이 열리며 흔들리는 시간(아직 안 굴러옴)
  SPEED_TILES: 6.5, // 구르는 속도(타일/초) — 사람(3.7)보다 빠르다: 옆길로 비켜야 산다
  RADIUS_TILES: 1.2, // 돌 반지름 — 3칸 회랑은 어디에 서 있어도 치인다
  HIT_SLACK_PX: 4, // 판정 여유(몸 반지름에서 뺌 — 스치기만 한 건 봐준다)
  CRUMBLE_MS: 900, // 끝점에서 부서지는 연출
  COOLDOWN_MS: 40_000, // 다음 돌까지(마피아팀 공용, 돌이 부서진 뒤부터)
});

/** 돌 길 위 s타일 지점 {x, y, dx, dy}(타일) */
export function pointOnTrack(track, s) {
  const p = track.path;
  let left = Math.max(0, s);
  for (let i = 1; i < p.length; i++) {
    const seg = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    const dx = (p[i].x - p[i - 1].x) / (seg || 1), dy = (p[i].y - p[i - 1].y) / (seg || 1);
    if (left <= seg || i === p.length - 1) {
      const k = Math.min(left, seg);
      return { x: p[i - 1].x + dx * k, y: p[i - 1].y + dy * k, dx, dy };
    }
    left -= seg;
  }
  return { x: p[0].x, y: p[0].y, dx: 1, dy: 0 };
}

/**
 * 돌이 굴러간 지 ms(돌문 열림 기준) 뒤의 상태.
 * @returns {{ state: 'warn'|'roll'|'crumble'|'gone', s: number, x: number, y: number, dx: number, dy: number, k: number }}
 *   s = 길 위 거리(타일), k = 그 상태 안에서의 진행(0~1)
 */
export function boulderAt(track, ms) {
  const rollMs = (track.length / BOULDER.SPEED_TILES) * 1000;
  if (ms < BOULDER.WARN_MS) return { state: 'warn', s: 0, ...pointOnTrack(track, 0), k: Math.max(0, ms / BOULDER.WARN_MS) };
  const t = ms - BOULDER.WARN_MS;
  if (t < rollMs) { const s = (t / 1000) * BOULDER.SPEED_TILES; return { state: 'roll', s, ...pointOnTrack(track, s), k: t / rollMs }; }
  const c = t - rollMs;
  const end = pointOnTrack(track, track.length);
  if (c < BOULDER.CRUMBLE_MS) return { state: 'crumble', s: track.length, ...end, k: c / BOULDER.CRUMBLE_MS };
  return { state: 'gone', s: track.length, ...end, k: 1 };
}

/** 이 돌 하나가 끝날 때까지 걸리는 시간(ms) */
export const boulderTotalMs = (track) => BOULDER.WARN_MS + (track.length / BOULDER.SPEED_TILES) * 1000 + BOULDER.CRUMBLE_MS;
