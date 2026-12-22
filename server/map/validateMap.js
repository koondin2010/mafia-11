// 맵 검증 — 부팅 시 + `npm run validate-map`.
// ① 허브에서 모든 방/미션 지점/스폰 도달 ② 스폰·오브젝트가 벽 위가 아님 ③ 허브 정중앙
// ④ 통로 폭 최소 3타일(에어록 해치는 서로 이어진 것으로 본다) ⑤ 장소 15곳 전부 존재 ⑥ 미션 단계 지점(단계마다 1개·방 안·도달·방마다 1개 이상) ⑦ 벤트 연결(양방향)·위치 ⑧ 사보타주 수리 지점·문
// ⑨ 대각선·곡선 벽(반쯤 막힌 칸) 위에 지점·스폰·문이 없음 (+ 이동 시간 통계)
import { WORLD } from '../../shared/constants.js';
import { makeGrid } from '../../shared/physics.js';
import { locationsOf, allSteps } from '../../shared/theme.js';
import { T } from './buildMap.js';

const MIN_PASSAGE = 3;
const passable = (t) => t === T.ROOM || t === T.HALL;

/** 4방향 BFS 도달 집합 */
function reachable(map, sx, sy, cellOk) {
  const { width: W, height: H } = map;
  const seen = new Uint8Array(W * H);
  if (!cellOk(sx, sy)) return seen;
  const q = [sx + sy * W];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const x = q[i] % W, y = (q[i] / W) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const k = nx + ny * W;
      if (!seen[k] && cellOk(nx, ny)) { seen[k] = 1; q.push(k); }
    }
  }
  return seen;
}

/** 에어록(사막)·케이블카(협곡): 한쪽에 닿으면 반대쪽도 닿는다 — 도달 집합을 다리 너머로 넓힌다 */
function throughAirlocks(map, seen, cellOk) {
  const W = map.width;
  for (let changed = true; changed;) {
    changed = false;
    for (const a of map.bridges ?? []) {
      const pts = [a.a, a.b].map((p) => [Math.floor(p.x), Math.floor(p.y)]);
      const k = pts.map(([x, y]) => x + y * W);
      for (const [from, to] of [[0, 1], [1, 0]]) {
        if (!seen[k[from]] || seen[k[to]]) continue;
        const more = reachable(map, pts[to][0], pts[to][1], cellOk);
        for (let i = 0; i < more.length; i++) if (more[i]) seen[i] = 1;
        changed = true;
      }
    }
  }
  return seen;
}

/** 8방향 최단거리(타일, 대각 √2) — 다이얼 알고리즘(정수 비용 10/14) */
export function distanceField(map, sx, sy) {
  const { width: W, height: H, tiles } = map;
  const INF = 1e9;
  const dist = new Float64Array(W * H).fill(INF);
  const buckets = [[sx + sy * W]];
  dist[sx + sy * W] = 0;
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && passable(tiles[x + y * W]);
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const k of b) {
      if (dist[k] !== d) continue;
      const x = k % W, y = (k / W) | 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const nx = x + ox, ny = y + oy;
          if (!ok(nx, ny)) continue;
          if (ox && oy && (!ok(x + ox, y) || !ok(x, y + oy))) continue; // 모서리 끼기 방지
          const nd = d + (ox && oy ? 14 : 10);
          const nk = nx + ny * W;
          if (nd < dist[nk]) { dist[nk] = nd; (buckets[nd] ??= []).push(nk); }
        }
      }
    }
  }
  return dist.map((v) => (v >= INF ? Infinity : v / 10));
}

/**
 * @returns {{ ok: boolean, errors: string[], stats: object }}
 */
export function validateMap(map) {
  const errors = [...(map.buildProblems ?? [])];
  const { width: W, height: H, tiles } = map;
  const tileAt = (x, y) => tiles[Math.floor(y) * W + Math.floor(x)];

  // ⑤ 장소: 테마의 장소 전부(우주선 15곳)
  const LOCATIONS = locationsOf(map.id);
  const ids = new Set(map.rooms.map((r) => r.id));
  for (const loc of LOCATIONS) if (!ids.has(loc.id)) errors.push(`⑤ 장소 누락: ${loc.name}(${loc.id})`);
  if (map.rooms.length !== LOCATIONS.length) errors.push(`⑤ 방 개수 ${map.rooms.length} ≠ 장소 ${LOCATIONS.length}`);
  // ⑥ 미션 단계 지점: 모든 단계에 정확히 하나, 지정한 방 안(②에서 확인), 도달 가능(①), 방마다 최소 1개
  for (const st of allSteps(map.id)) {
    const n = map.objects.filter((o) => o.stationId === st.stationId).length;
    if (n !== 1) errors.push(`⑥ 미션 단계 지점 ${st.stationId}: ${n}개 (정확히 1개여야 함)`);
  }
  for (const r of map.rooms) if (!map.objects.some((o) => o.type === 'mission' && o.roomId === r.id)) errors.push(`⑥ ${r.name}에 미션 지점이 없음`);
  // 같은 방의 지점끼리 너무 붙으면 상호작용이 헷갈린다
  const st = map.objects.filter((o) => o.type === 'mission');
  for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
    if (Math.hypot(st[i].x - st[j].x, st[i].y - st[j].y) < 2.5) errors.push(`⑥ 지점 ${st[i].stationId}·${st[j].stationId} 간격이 2.5타일 미만`);
  }

  // ⑦ 벤트: 연결 대상이 존재 · 양방향 · 자기 자신 아님 · 최소 1개 연결 · 미션 지점과 2타일 이상 떨어짐
  const vents = map.vents ?? [];
  const ventIds = new Set(vents.map((v) => v.id));
  for (const v of vents) {
    if (!v.links.length) errors.push(`⑦ 벤트 ${v.id}: 연결 없음`);
    for (const l of v.links) {
      if (l === v.id) errors.push(`⑦ 벤트 ${v.id}: 자기 자신과 연결`);
      else if (!ventIds.has(l)) errors.push(`⑦ 벤트 ${v.id}: 없는 벤트 ${l}에 연결`);
      else if (!vents.find((o) => o.id === l).links.includes(v.id)) errors.push(`⑦ 벤트 ${v.id}→${l} 연결이 한쪽 방향만 있음`);
    }
    for (const o of st) if (Math.hypot(o.x - v.x, o.y - v.y) < 2) errors.push(`⑦ 벤트 ${v.id}가 미션 지점 ${o.stationId}와 2타일 미만`);
  }

  // ⑧ 사보타주: 수리 지점은 미션 지점·벤트와 2.5타일 이상 · 문 타일 위에 미션 지점·벤트·수리 지점·스폰이 없음
  const fixes = map.objects.filter((o) => o.type === 'fix');
  for (const f of fixes) {
    for (const o of [...st, ...vents]) if (Math.hypot(o.x - f.x, o.y - f.y) < 2.5) errors.push(`⑧ 수리 지점 ${f.id}가 ${o.stationId ?? o.id}와 2.5타일 미만`);
  }
  for (const d of map.doors ?? []) {
    const cells = new Set(d.tiles.map(([x, y]) => `${x},${y}`));
    for (const o of [...st, ...vents, ...fixes, ...map.spawns]) if (cells.has(`${Math.floor(o.x)},${Math.floor(o.y)}`)) errors.push(`⑧ 문 ${d.id} 위에 ${o.stationId ?? o.id ?? '스폰'}`);
  }

  // ⑨ 반쯤 막힌 칸(shared/shapes.js) 위에는 상호작용 지점·스폰·문을 두지 않는다 — 벽에 반쯤 묻혀 닿기 어렵다
  const shapeGrid = makeGrid(map);
  // 지점 중심이 그 칸의 대각선·곡선 벽에서 0.3칸(캐릭터 반지름) 안이면 실패 — 칸 위쪽 얇은 조각 정도는 괜찮다
  const onShape = (x, y) => {
    const c = shapeGrid.shapes.cuts.get(Math.floor(y) * W + Math.floor(x));
    return !!c && c.d - (c.n[0] * x + c.n[1] * y) < 0.3;
  };
  for (const o of map.objects) if (o.type !== 'emergency' && onShape(o.x, o.y)) errors.push(`⑨ ${o.id}가 대각선·곡선 벽 칸 위 (${o.x},${o.y})`);
  for (const s of map.spawns) if (onShape(s.x, s.y)) errors.push(`⑨ 스폰이 대각선·곡선 벽 칸 위 (${s.x},${s.y})`);
  for (const d of map.doors ?? []) for (const [x, y] of d.tiles) if (onShape(x, y)) errors.push(`⑨ 문 ${d.id}가 대각선·곡선 벽 칸 위 (${x},${y})`);

  // ③ 허브 정중앙
  const hub = map.rooms.find((r) => r.id === map.hubRoomId);
  if (!hub) errors.push('③ 허브 없음');
  else {
    const cx = hub.x + hub.w / 2, cy = hub.y + hub.h / 2;
    if (Math.abs(cx - W / 2) > 1 || Math.abs(cy - H / 2) > 1) errors.push(`③ 허브 중심 (${cx},${cy})이 맵 중앙 (${W / 2},${H / 2})이 아님`);
    if (Math.abs(map.emergency.x - W / 2) > 1 || Math.abs(map.emergency.y - H / 2) > 1) errors.push('③ 긴급 버튼이 맵 중앙이 아님');
  }

  // ② 스폰·오브젝트가 벽/우주 위가 아님 (긴급 버튼은 테이블 위이므로 소품 타일 허용)
  for (const s of map.spawns) if (!passable(tileAt(s.x, s.y))) errors.push(`② 스폰이 막힌 곳 (${s.x},${s.y})`);
  for (const o of map.objects) {
    const t = tileAt(o.x, o.y);
    const ok = o.type === 'emergency' ? t !== T.WALL && t !== T.VOID : passable(t);
    if (!ok) errors.push(`② 오브젝트 ${o.id}가 벽/소품 위 (${o.x},${o.y})`);
    const room = map.rooms.find((r) => r.id === o.roomId);
    if (room && map.roomGrid[Math.floor(o.y) * W + Math.floor(o.x)] !== room.index) errors.push(`② 오브젝트 ${o.id}가 ${o.roomId} 밖에 있음`);
  }

  // ① 도달 가능성 (스폰 첫 지점 = 허브)
  const start = map.spawns[0];
  const sx = Math.floor(start.x), sy = Math.floor(start.y);
  const seen = throughAirlocks(map, reachable(map, sx, sy, (x, y) => passable(tiles[x + y * W])), (x, y) => passable(tiles[x + y * W]));
  for (const r of map.rooms) {
    let any = false;
    for (let i = 0; i < W * H && !any; i++) if (map.roomGrid[i] === r.index && seen[i]) any = true;
    if (!any) errors.push(`① 허브에서 ${r.name}에 갈 수 없음`);
  }
  for (const o of map.objects) {
    if (o.type === 'emergency') continue;
    if (!seen[Math.floor(o.x) + Math.floor(o.y) * W]) errors.push(`① ${o.type === 'vent' ? '벤트' : o.type === 'airlock' ? '에어록' : o.type === 'cable' ? '케이블' : '미션 지점'} ${o.id}에 갈 수 없음`);
  }
  for (const s of map.spawns) if (!seen[Math.floor(s.x) + Math.floor(s.y) * W]) errors.push(`① 스폰 (${s.x},${s.y})에 갈 수 없음`);

  // ④ 통로 폭: 복도 정의 폭 ≥ 3, 그리고 3×3 크기로 움직여도 모든 방에 도달
  for (const c of map.corridors) if (Math.min(c.w, c.h) < MIN_PASSAGE) errors.push(`④ 복도 ${c.id} 폭 ${Math.min(c.w, c.h)} < ${MIN_PASSAGE}`);
  const half = (MIN_PASSAGE - 1) / 2;
  const fat = (x, y) => {
    for (let oy = -half; oy <= half; oy++) for (let ox = -half; ox <= half; ox++) {
      const nx = x + ox, ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || !passable(tiles[nx + ny * W]) || (shapeGrid.cuts.get(nx + ny * W)?.area ?? 0) > 0.5) return false; // 벽이 칸의 반 넘게 차지한 대각선·곡선 칸은 좁힌 것으로 본다
    }
    return true;
  };
  let fx = sx, fy = sy;
  outer: for (let r = 0; r < 6; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) if (fat(sx + ox, sy + oy)) { fx = sx + ox; fy = sy + oy; break outer; }
  // 에어록 작업 지점·케이블 승강 지점은 가장자리라 3×3 칸이 안 나올 수 있다 — 그 둘레 칸에서 이어 본다
  const fatSeen = reachable(map, fx, fy, fat);
  for (let changed = true; changed;) {
    changed = false;
    for (const a of map.bridges ?? []) {
      const near = (p) => { for (let r = 0; r <= 3; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) { const x = Math.floor(p.x) + ox, y = Math.floor(p.y) + oy; if (fat(x, y)) return [x, y]; } return null; };
      const ends = [near(a.a), near(a.b)];
      if (!ends[0] || !ends[1]) { errors.push(`④ ${a.kind === 'cable' ? '케이블' : '에어록'} ${a.id}: 지점 앞이 너무 좁음`); continue; }
      for (const [from, to] of [[0, 1], [1, 0]]) {
        if (!fatSeen[ends[from][0] + ends[from][1] * W] || fatSeen[ends[to][0] + ends[to][1] * W]) continue;
        const more = reachable(map, ends[to][0], ends[to][1], fat);
        for (let i = 0; i < more.length; i++) if (more[i]) fatSeen[i] = 1;
        changed = true;
      }
    }
  }
  for (const r of map.rooms) {
    let any = false;
    for (let i = 0; i < W * H && !any; i++) if (map.roomGrid[i] === r.index && fatSeen[i]) any = true;
    if (!any) errors.push(`④ ${r.name}까지 폭 ${MIN_PASSAGE}타일 이상인 길이 없음`);
  }

  // 통계: 허브 → 각 방 중심 근처 최단 이동 시간 (기본 속도)
  const dist = distanceField(map, sx, sy);
  // 다리 너머(에어록: 미니게임 + 통과 ≈ 4초, 케이블: 타는 시간 ≈ 3초): 가까운 끝까지 거리 + 건너는 시간 + 반대 끝에서부터 거리
  for (let changed = true, guard = 0; changed && guard < 6; guard++) {
    changed = false;
    for (const a of map.bridges ?? []) {
      for (const [p, q] of [[a.a, a.b], [a.b, a.a]]) {
        const near = dist[Math.floor(p.x) + Math.floor(p.y) * W];
        if (!Number.isFinite(near) || near + a.extraTiles >= dist[Math.floor(q.x) + Math.floor(q.y) * W]) continue;
        const far = distanceField(map, Math.floor(q.x), Math.floor(q.y));
        const extra = near + a.extraTiles;
        for (let i = 0; i < dist.length; i++) if (far[i] + extra < dist[i]) { dist[i] = far[i] + extra; changed = true; }
      }
    }
  }
  const travel = map.rooms.map((r) => {
    let best = Infinity;
    for (let i = 0; i < W * H; i++) if (map.roomGrid[i] === r.index && dist[i] < best) best = dist[i];
    // 방 입구까지 + 방 안 중심까지 대략
    let center = Infinity;
    const cx = Math.floor(r.x + r.w / 2), cy = Math.floor(r.y + r.h / 2);
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) center = Math.min(center, dist[(cx + ox) + (cy + oy) * W]);
    return { id: r.id, name: r.name, tiles: +center.toFixed(1), seconds: +(center / WORLD.BASE_SPEED_TILES).toFixed(1), entry: best };
  });
  const farthest = travel.filter((t) => t.id !== map.hubRoomId).sort((a, b) => b.seconds - a.seconds)[0];

  return { ok: errors.length === 0, errors, stats: { travel, farthest } };
}
